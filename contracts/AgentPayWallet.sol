// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {EnumerableSet} from "@openzeppelin/contracts/utils/structs/EnumerableSet.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title Agent Pay Wallet
/// @notice One-owner, one-agent wallet with recipient controls and daily auto-pay limits.
/// @dev Amounts use the supplied USDC token's raw units (six decimals for USDC).
///      Fund with plain ERC-20 transfers. Native currency is not accepted by an entry point.
///      The supplied token is assumed to be standard, non-rebasing, non-fee-on-transfer USDC.
contract AgentPayWallet is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;
    using EnumerableSet for EnumerableSet.AddressSet;

    enum Status {
        Pending,
        PaidAuto,
        PaidApproved,
        Rejected,
        Declined,
        Expired,
        Cancelled
    }

    enum Reason {
        None,
        OverPerTxLimit,
        OverDailyLimit,
        RecipientNotAllowed,
        InsufficientBalance
    }

    /// @dev Expired and Cancelled are derived in views, never written to storage.
    struct Request {
        address to;
        uint256 amount;
        uint256 createdAt;
        uint256 expiresAt;
        uint256 epoch;
        Status status;
        Reason reason;
    }

    error ZeroAddress();
    error UnauthorizedAgent(address caller);
    error WalletFrozen();
    error AlreadyFrozen();
    error NotFrozen();
    error ZeroAmount();
    error InvalidRequestId(uint256 id);
    error RequestExpired(uint256 id);
    error RequestCancelled(uint256 id);
    error RequestNotPending(uint256 id);
    error RecipientNotAllowed(address recipient);
    error InsufficientBalance(uint256 available, uint256 required);
    error OwnershipRenunciationDisabled();

    event PaymentRequested(
        uint256 indexed id,
        address indexed to,
        uint256 amount,
        Status status,
        Reason reason
    );
    event RequestApproved(uint256 indexed id, address indexed to, uint256 amount);
    event RequestRejected(uint256 indexed id);
    event LimitsUpdated(uint256 perTxLimit, uint256 dailyLimit);
    event RecipientUpdated(address indexed addr, bool allowed);
    event AgentUpdated(address indexed oldAgent, address indexed newAgent);
    event Frozen(address indexed by);
    event Unfrozen(address indexed by);
    event Withdrawn(uint256 amount);

    /// @notice Token held and paid by this wallet; supplied at construction, never hardcoded.
    IERC20 public immutable usdc;
    /// @notice Deployment block, suitable as the first block for frontend event scans.
    uint256 public immutable createdAtBlock;
    address public agent;
    uint256 public perTxLimit;
    uint256 public dailyLimit;
    bool public frozen;
    /// @notice Total successfully paid per UTC day, including owner-approved payments.
    mapping(uint256 day => uint256 spent) public spentByDay;

    EnumerableSet.AddressSet private _recipients;
    Request[] private _requests;
    uint256 internal _epoch;

    modifier onlyAgent() {
        if (msg.sender != agent) revert UnauthorizedAgent(msg.sender);
        _;
    }

    /// @notice Creates a wallet with no approved recipients and no initial balance.
    /// @dev Zero thresholds are allowed and disable positive auto-payments.
    constructor(
        address owner_,
        address agent_,
        address usdc_,
        uint256 perTxLimit_,
        uint256 dailyLimit_
    ) Ownable(owner_) {
        // Ownable also rejects a zero owner before this constructor body runs.
        if (owner_ == address(0) || agent_ == address(0) || usdc_ == address(0)) {
            revert ZeroAddress();
        }
        usdc = IERC20(usdc_);
        createdAtBlock = block.number;
        agent = agent_;
        perTxLimit = perTxLimit_;
        dailyLimit = dailyLimit_;
        emit AgentUpdated(address(0), agent_);
        emit LimitsUpdated(perTxLimit_, dailyLimit_);
    }

    /// @notice Updates only automatic-payment thresholds; approvals may exceed them.
    function setLimits(uint256 perTxLimit_, uint256 dailyLimit_) external onlyOwner {
        perTxLimit = perTxLimit_;
        dailyLimit = dailyLimit_;
        emit LimitsUpdated(perTxLimit_, dailyLimit_);
    }

    /// @notice Adds or removes an approved recipient in constant time.
    /// @dev Removing a recipient prevents payment of its pending requests until reapproved.
    function setRecipient(address recipient, bool allowed) external onlyOwner {
        if (recipient == address(0)) revert ZeroAddress();
        if (allowed) {
            _recipients.add(recipient);
        } else {
            _recipients.remove(recipient);
        }
        emit RecipientUpdated(recipient, allowed);
    }

    /// @notice Replaces the agent and permanently cancels all currently pending requests.
    /// @dev Even setting the same address starts a new epoch. Balance and history are preserved.
    function setAgent(address newAgent) external onlyOwner {
        if (newAgent == address(0)) revert ZeroAddress();
        address oldAgent = agent;
        agent = newAgent;
        ++_epoch;
        emit AgentUpdated(oldAgent, newAgent);
    }

    /// @notice Stops agent activity and permanently cancels all pending requests in O(1).
    function freeze() external onlyOwner {
        if (frozen) revert AlreadyFrozen();
        frozen = true;
        ++_epoch;
        emit Frozen(msg.sender);
    }

    /// @notice Resumes agent activity without reviving cancelled requests.
    function unfreeze() external onlyOwner {
        if (!frozen) revert NotFrozen();
        frozen = false;
        emit Unfrozen(msg.sender);
    }

    /// @notice Records a declined, automatic, or pending payment and returns its sequential ID.
    /// @dev Declines do not revert. Pending requests reserve no funds and expire after 24 hours.
    ///      Token transfer failures revert the entire transaction, including its request record.
    function requestPayment(address to, uint256 amount)
        external
        onlyAgent
        nonReentrant
        returns (uint256 id)
    {
        if (frozen) revert WalletFrozen();
        if (amount == 0) revert ZeroAmount();

        uint256 day = block.timestamp / 1 days;
        uint256 spent = spentByDay[day];
        Request memory request = Request({
            to: to,
            amount: amount,
            createdAt: block.timestamp,
            expiresAt: block.timestamp + 24 hours,
            epoch: _epoch,
            status: Status.Pending,
            reason: Reason.None
        });

        if (!_recipients.contains(to)) {
            request.status = Status.Declined;
            request.reason = Reason.RecipientNotAllowed;
        } else if (usdc.balanceOf(address(this)) < amount) {
            request.status = Status.Declined;
            request.reason = Reason.InsufficientBalance;
        } else if (amount > perTxLimit) {
            request.reason = Reason.OverPerTxLimit;
        } else if (spent > dailyLimit || amount > dailyLimit - spent) {
            // Subtraction avoids overflow and handles limits lowered below today's spend.
            request.reason = Reason.OverDailyLimit;
        } else {
            request.status = Status.PaidAuto;
            spentByDay[day] = spent + amount;
        }

        id = _requests.length;
        _requests.push(request);
        emit PaymentRequested(id, to, amount, request.status, request.reason);

        if (request.status == Status.PaidAuto) {
            usdc.safeTransfer(to, amount);
        }
    }

    /// @notice Pays a live pending request for its exact recorded amount and recipient.
    /// @dev Uses the approval day's spend, even when this exceeds automatic-payment limits.
    function approveRequest(uint256 id) external onlyOwner nonReentrant {
        Request storage request = _requirePending(id);
        if (frozen) revert WalletFrozen();
        if (!_recipients.contains(request.to)) revert RecipientNotAllowed(request.to);
        uint256 available = usdc.balanceOf(address(this));
        if (available < request.amount) revert InsufficientBalance(available, request.amount);

        request.status = Status.PaidApproved;
        spentByDay[block.timestamp / 1 days] += request.amount;
        emit RequestApproved(id, request.to, request.amount);
        usdc.safeTransfer(request.to, request.amount);
    }

    /// @notice Rejects only an effectively pending request; expired/cancelled history is immutable.
    function rejectRequest(uint256 id) external onlyOwner {
        Request storage request = _requirePending(id);
        request.status = Status.Rejected;
        emit RequestRejected(id);
    }

    /// @notice Withdraws tokens to the current owner, including while frozen.
    /// @dev Withdrawals are not payments and do not count toward daily spend.
    function withdraw(uint256 amount) external onlyOwner nonReentrant {
        if (amount == 0) revert ZeroAmount();
        uint256 available = usdc.balanceOf(address(this));
        if (available < amount) revert InsufficientBalance(available, amount);
        emit Withdrawn(amount);
        usdc.safeTransfer(owner(), amount);
    }

    /// @notice Ownership cannot be renounced; two-step ownership transfers remain available.
    function renounceOwnership() public override onlyOwner {
        revert OwnershipRenunciationDisabled();
    }

    /// @notice Returns all approved recipients; ordering may change on removal.
    function recipients() external view returns (address[] memory) {
        return _recipients.values();
    }

    /// @notice Returns whether a recipient is currently approved.
    function isRecipient(address recipient) external view returns (bool) {
        return _recipients.contains(recipient);
    }

    /// @notice Returns successful payment spend for the current UTC day.
    function spentToday() public view returns (uint256) {
        return spentByDay[block.timestamp / 1 days];
    }

    /// @notice Returns the number of recorded requests; IDs range from zero to count minus one.
    function requestCount() external view returns (uint256) {
        return _requests.length;
    }

    /// @notice Returns effective status; cancellation takes precedence over expiry.
    /// @dev Requests remain approvable at exactly expiresAt and expire strictly after it.
    function statusOf(uint256 id) public view returns (Status) {
        if (id >= _requests.length) revert InvalidRequestId(id);
        Request storage request = _requests[id];
        if (request.status == Status.Pending) {
            if (request.epoch != _epoch) return Status.Cancelled;
            if (block.timestamp > request.expiresAt) return Status.Expired;
        }
        return request.status;
    }

    /// @notice Returns a request with its effective, rather than raw stored, status.
    /// @dev Reason is the original request outcome reason, retained after approval or rejection.
    function getRequest(uint256 id) public view returns (Request memory request) {
        Status effectiveStatus = statusOf(id);
        request = _requests[id];
        request.status = effectiveStatus;
    }

    /// @notice Returns an ascending page of requests with effective statuses.
    /// @dev Entry i has ID offset + i. Out-of-range offsets or zero limits return an empty array.
    function getRequests(uint256 offset, uint256 limit) external view returns (Request[] memory page) {
        uint256 count = _requests.length;
        if (offset >= count || limit == 0) return new Request[](0);
        uint256 size = count - offset;
        if (limit < size) size = limit;
        page = new Request[](size);
        for (uint256 i; i < size; ++i) {
            page[i] = getRequest(offset + i);
        }
    }

    /// @dev Checks effective status without materializing derived statuses in storage.
    function _requirePending(uint256 id) internal view returns (Request storage request) {
        Status status = statusOf(id);
        if (status == Status.Cancelled) revert RequestCancelled(id);
        if (status == Status.Expired) revert RequestExpired(id);
        if (status != Status.Pending) revert RequestNotPending(id);
        return _requests[id];
    }
}
