// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {AgentPayWalletTestBase} from "./AgentPayWallet.Base.t.sol";
import {AgentPayWallet} from "../AgentPayWallet.sol";
import {MockUSDC} from "../test-helpers/AgentPayMocks.sol";

contract AgentPayWalletHandler is Test {
    AgentPayWallet public wallet;
    MockUSDC public usdc;
    address public owner;
    address public agent;
    address public bob;
    address public dave;
    address public carol;

    mapping(uint256 => uint256) public ghostAuto; // auto-paid per day
    uint256[] internal _days;
    mapping(uint256 => bool) internal _seen;

    constructor(AgentPayWallet w, MockUSDC t, address owner_, address agent_, address bob_, address dave_, address carol_) {
        wallet = w;
        usdc = t;
        owner = owner_;
        agent = agent_;
        bob = bob_;
        dave = dave_;
        carol = carol_;
    }

    function daysUsed() external view returns (uint256[] memory) {
        return _days;
    }

    function _touch() internal {
        uint256 d = block.timestamp / 1 days;
        if (!_seen[d]) {
            _seen[d] = true;
            _days.push(d);
        }
    }

    function request(uint256 who, uint256 amount) external {
        _touch();
        address[3] memory tos = [bob, dave, carol];
        address to = tos[who % 3];
        amount = bound(amount, 1, 400e6);
        vm.prank(agent);
        try wallet.requestPayment(to, amount) returns (uint256 id) {
            if (wallet.statusOf(id) == AgentPayWallet.Status.PaidAuto) {
                ghostAuto[block.timestamp / 1 days] += amount;
            }
        } catch {}
    }

    function approve(uint256 id) external {
        _touch();
        uint256 n = wallet.requestCount();
        if (n == 0) return;
        vm.prank(owner);
        try wallet.approveRequest(id % n) {} catch {}
    }

    function reject(uint256 id) external {
        uint256 n = wallet.requestCount();
        if (n == 0) return;
        vm.prank(owner);
        try wallet.rejectRequest(id % n) {} catch {}
    }

    function withdraw(uint256 amount) external {
        amount = bound(amount, 1, 200e6);
        vm.prank(owner);
        try wallet.withdraw(amount) {} catch {}
    }

    function setLimits(uint256 perTx, uint256 daily) external {
        vm.prank(owner);
        wallet.setLimits(bound(perTx, 0, 300e6), bound(daily, 0, 600e6));
    }

    function freezeToggle() external {
        vm.startPrank(owner);
        if (wallet.frozen()) wallet.unfreeze();
        else wallet.freeze();
        vm.stopPrank();
    }

    function warp(uint256 secs) external {
        skip(bound(secs, 0, 30 hours));
    }
}

contract AgentPayWalletInvariantTest is AgentPayWalletTestBase {
    AgentPayWalletHandler internal handler;
    address internal dave = makeAddr("dave");

    function setUp() public override {
        super.setUp();
        vm.prank(owner);
        wallet.setRecipient(dave, true);
        handler = new AgentPayWalletHandler(wallet, usdc, owner, agent, bob, dave, carol);
        targetContract(address(handler));
    }

    /// Conservation: tokens are never created/destroyed or leaked outside known holders.
    function invariant_TokenConservation() public view {
        uint256 total = usdc.balanceOf(address(wallet)) + usdc.balanceOf(bob) + usdc.balanceOf(dave)
            + usdc.balanceOf(owner) + usdc.balanceOf(carol);
        assertEq(total, FUNDED);
        assertEq(usdc.balanceOf(carol), 0, "unapproved recipient was paid");
    }

    /// Recorded spend equals what recipients actually received (withdrawals excluded).
    function invariant_SpendMatchesRecipientBalances() public view {
        uint256[] memory ds = handler.daysUsed();
        uint256 sum;
        for (uint256 i; i < ds.length; ++i) sum += wallet.spentByDay(ds[i]);
        assertEq(sum, usdc.balanceOf(bob) + usdc.balanceOf(dave));
    }

    /// Auto-pay alone can never push a day's spend past the limit in force... checked against
    /// the max limit the handler can set (600e6), and against the current day's recorded spend.
    function invariant_AutoSpendBoundedPerDay() public view {
        uint256[] memory ds = handler.daysUsed();
        for (uint256 i; i < ds.length; ++i) {
            assertLe(handler.ghostAuto(ds[i]), 600e6);
            assertLe(handler.ghostAuto(ds[i]), wallet.spentByDay(ds[i]));
        }
    }

    function invariant_RequestIdsSequential() public view {
        uint256 n = wallet.requestCount();
        if (n > 0) wallet.getRequest(n - 1); // must not revert
        assertEq(wallet.getRequests(0, n + 5).length, n);
    }
}
