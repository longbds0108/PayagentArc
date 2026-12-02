// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IReceiveHook {
    function onTokenReceived() external;
}

/// @dev Minimal 6-decimal ERC-20. After a transfer to a contract it pings `onTokenReceived()`
///      (best effort) so tests can model a re-entering recipient.
contract MockUSDC {
    string public constant name = "Mock USDC";
    string public constant symbol = "mUSDC";
    uint8 public constant decimals = 6;
    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    function mint(address to, uint256 amount) external {
        totalSupply += amount;
        balanceOf[to] += amount;
        emit Transfer(address(0), to, amount);
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        _move(msg.sender, to, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        uint256 a = allowance[from][msg.sender];
        require(a >= amount, "allowance");
        allowance[from][msg.sender] = a - amount;
        _move(from, to, amount);
        return true;
    }

    function _move(address from, address to, uint256 amount) internal {
        require(balanceOf[from] >= amount, "balance");
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        emit Transfer(from, to, amount);
        if (to.code.length > 0) {
            try IReceiveHook(to).onTokenReceived() {} catch {}
        }
    }
}

/// @dev Contract that can act as agent / owner / recipient and re-enter the wallet from the
///      token receive hook with a preset payload.
contract ReentrantActor {
    address public target;
    bytes public payload;
    bool public hit;
    bool public reentrySucceeded;
    bytes public reentryError;
    uint256 public seenSpent;
    uint256 public seenCount;

    function configure(address target_, bytes calldata payload_) external {
        target = target_;
        payload = payload_;
        hit = false;
    }

    function exec(address to, bytes calldata data) external returns (bytes memory ret) {
        bool ok;
        (ok, ret) = to.call(data);
        require(ok, "exec failed");
    }

    function onTokenReceived() external {
        if (hit || target == address(0)) return;
        hit = true;
        (bool s, bytes memory r) = target.staticcall(abi.encodeWithSignature("spentToday()"));
        if (s) seenSpent = abi.decode(r, (uint256));
        (s, r) = target.staticcall(abi.encodeWithSignature("requestCount()"));
        if (s) seenCount = abi.decode(r, (uint256));
        (bool ok, bytes memory ret) = target.call(payload);
        reentrySucceeded = ok;
        reentryError = ret;
    }
}
