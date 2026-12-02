// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {AgentPayWalletTestBase} from "./AgentPayWallet.Base.t.sol";
import {AgentPayWallet} from "../AgentPayWallet.sol";
import {ReentrantActor} from "../test-helpers/AgentPayMocks.sol";

contract AgentPayWalletSecurityTest is AgentPayWalletTestBase {
    address internal newAgent = makeAddr("newAgent");

    // ---------------------------------------------------------------- freeze
    function test_Freeze_CancelsPendingBlocksAgentOwnerCanWithdraw() public {
        uint256 pendingId = _req(bob, 150e6);
        uint256 autoId = _req(bob, 10e6);

        vm.expectEmit(true, false, false, false, address(wallet));
        emit AgentPayWallet.Frozen(owner);
        vm.prank(owner);
        wallet.freeze();

        assertTrue(wallet.frozen());
        assertEq(uint8(_status(pendingId)), uint8(AgentPayWallet.Status.Cancelled));
        assertEq(uint8(wallet.getRequest(pendingId).status), uint8(AgentPayWallet.Status.Cancelled));
        // settled requests are untouched
        assertEq(uint8(_status(autoId)), uint8(AgentPayWallet.Status.PaidAuto));

        vm.prank(agent);
        vm.expectRevert(AgentPayWallet.WalletFrozen.selector);
        wallet.requestPayment(bob, 1e6);

        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.RequestCancelled.selector, pendingId));
        wallet.approveRequest(pendingId);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.RequestCancelled.selector, pendingId));
        wallet.rejectRequest(pendingId);

        uint256 bal = usdc.balanceOf(address(wallet));
        vm.prank(owner);
        wallet.withdraw(bal);
        assertEq(usdc.balanceOf(owner), bal);
        assertEq(usdc.balanceOf(address(wallet)), 0);
    }

    function test_Freeze_CancellationBeatsExpiry() public {
        uint256 id = _req(bob, 150e6);
        vm.prank(owner);
        wallet.freeze();
        skip(48 hours);
        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.Cancelled));
        vm.prank(owner);
        wallet.unfreeze();
        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.Cancelled));
    }

    function test_RevertFreeze_Twice() public {
        vm.startPrank(owner);
        wallet.freeze();
        vm.expectRevert(AgentPayWallet.AlreadyFrozen.selector);
        wallet.freeze();
        vm.stopPrank();
    }

    function test_Unfreeze_DoesNotReviveOldRequests() public {
        uint256 oldId = _req(bob, 150e6);
        vm.startPrank(owner);
        wallet.freeze();
        vm.expectEmit(true, false, false, false, address(wallet));
        emit AgentPayWallet.Unfrozen(owner);
        wallet.unfreeze();
        vm.stopPrank();

        assertFalse(wallet.frozen());
        assertEq(uint8(_status(oldId)), uint8(AgentPayWallet.Status.Cancelled));
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.RequestCancelled.selector, oldId));
        wallet.approveRequest(oldId);
        assertEq(usdc.balanceOf(bob), 0);

        // new requests after unfreeze are live and approvable
        uint256 newId = _req(bob, 150e6);
        assertEq(uint8(_status(newId)), uint8(AgentPayWallet.Status.Pending));
        _approve(newId);
        assertEq(usdc.balanceOf(bob), 150e6);
        // the old one stays cancelled
        assertEq(uint8(_status(oldId)), uint8(AgentPayWallet.Status.Cancelled));
    }

    function test_RevertUnfreeze_WhenNotFrozen() public {
        vm.prank(owner);
        vm.expectRevert(AgentPayWallet.NotFrozen.selector);
        wallet.unfreeze();
    }

    // ---------------------------------------------------------------- setAgent
    function test_SetAgent_CancelsPendingAndSwitchesAgent() public {
        uint256 oldId = _req(bob, 150e6);
        vm.expectEmit(true, true, false, false, address(wallet));
        emit AgentPayWallet.AgentUpdated(agent, newAgent);
        vm.prank(owner);
        wallet.setAgent(newAgent);

        assertEq(wallet.agent(), newAgent);
        assertEq(uint8(_status(oldId)), uint8(AgentPayWallet.Status.Cancelled));
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.RequestCancelled.selector, oldId));
        wallet.approveRequest(oldId);

        // old agent locked out, new agent works
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.UnauthorizedAgent.selector, agent));
        wallet.requestPayment(bob, 1e6);
        vm.prank(newAgent);
        uint256 id = wallet.requestPayment(bob, 5e6);
        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.PaidAuto));
        assertEq(uint8(_status(oldId)), uint8(AgentPayWallet.Status.Cancelled));
    }

    function test_SetAgent_SameAddressStillCancels() public {
        uint256 id = _req(bob, 150e6);
        vm.prank(owner);
        wallet.setAgent(agent);
        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.Cancelled));
    }

    function test_SetAgent_PreservesBalanceAndHistory() public {
        _req(bob, 10e6);
        vm.prank(owner);
        wallet.setAgent(newAgent);
        assertEq(wallet.requestCount(), 1);
        assertEq(usdc.balanceOf(address(wallet)), FUNDED - 10e6);
        assertEq(uint8(_status(0)), uint8(AgentPayWallet.Status.PaidAuto));
    }

    function test_RevertSetAgent_Zero() public {
        vm.prank(owner);
        vm.expectRevert(AgentPayWallet.ZeroAddress.selector);
        wallet.setAgent(address(0));
    }

    // ---------------------------------------------------------------- access control
    function test_RevertRequestPayment_NonAgentIncludingOwner() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.UnauthorizedAgent.selector, stranger));
        wallet.requestPayment(bob, 1e6);

        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.UnauthorizedAgent.selector, owner));
        wallet.requestPayment(bob, 1e6);
    }

    function test_RevertOwnerOnly_FromAgentAndStranger() public {
        address[2] memory callers = [agent, stranger];
        for (uint256 i; i < 2; ++i) {
            address c = callers[i];
            bytes memory err = abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, c);
            vm.startPrank(c);
            vm.expectRevert(err);
            wallet.setLimits(1, 1);
            vm.expectRevert(err);
            wallet.setRecipient(carol, true);
            vm.expectRevert(err);
            wallet.setAgent(c);
            vm.expectRevert(err);
            wallet.freeze();
            vm.expectRevert(err);
            wallet.unfreeze();
            vm.expectRevert(err);
            wallet.withdraw(1);
            vm.expectRevert(err);
            wallet.transferOwnership(c);
            vm.stopPrank();
        }
        assertEq(wallet.perTxLimit(), PER_TX);
        assertFalse(wallet.isRecipient(carol));
        assertEq(wallet.agent(), agent);
    }

    // ---------------------------------------------------------------- reentrancy
    function _expectGuard(ReentrantActor a) internal view {
        assertTrue(a.hit(), "hook not reached");
        assertFalse(a.reentrySucceeded(), "reentry succeeded");
        assertEq(bytes4(a.reentryError()), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
    }

    function test_Reentrancy_RequestPayment_BlockedAndStateWrittenBeforeTransfer() public {
        ReentrantActor actor = new ReentrantActor();
        AgentPayWallet w = new AgentPayWallet(owner, address(actor), address(usdc), PER_TX, DAILY);
        usdc.mint(address(w), FUNDED);
        vm.prank(owner);
        w.setRecipient(address(actor), true);
        actor.configure(address(w), abi.encodeCall(AgentPayWallet.requestPayment, (address(actor), 10e6)));

        actor.exec(address(w), abi.encodeCall(AgentPayWallet.requestPayment, (address(actor), 10e6)));

        _expectGuard(actor);
        assertEq(w.requestCount(), 1);
        assertEq(w.spentToday(), 10e6);
        assertEq(usdc.balanceOf(address(actor)), 10e6);
        // checks-effects-interactions: state already final when the token hook ran
        assertEq(actor.seenSpent(), 10e6);
        assertEq(actor.seenCount(), 1);
        assertEq(uint8(w.statusOf(0)), uint8(AgentPayWallet.Status.PaidAuto));
    }

    function test_Reentrancy_ApproveRequest_BlockedAndPaidOnce() public {
        ReentrantActor actor = new ReentrantActor();
        AgentPayWallet w = new AgentPayWallet(address(actor), agent, address(usdc), PER_TX, DAILY);
        usdc.mint(address(w), FUNDED);
        actor.exec(address(w), abi.encodeCall(AgentPayWallet.setRecipient, (address(actor), true)));
        vm.prank(agent);
        w.requestPayment(address(actor), 150e6); // pending
        actor.configure(address(w), abi.encodeCall(AgentPayWallet.approveRequest, (0)));

        actor.exec(address(w), abi.encodeCall(AgentPayWallet.approveRequest, (0)));

        _expectGuard(actor);
        assertEq(usdc.balanceOf(address(actor)), 150e6);
        assertEq(w.spentToday(), 150e6);
        assertEq(actor.seenSpent(), 150e6); // effects before interaction
        assertEq(uint8(w.statusOf(0)), uint8(AgentPayWallet.Status.PaidApproved));
    }

    function test_Reentrancy_Withdraw_Blocked() public {
        ReentrantActor actor = new ReentrantActor();
        AgentPayWallet w = new AgentPayWallet(address(actor), agent, address(usdc), PER_TX, DAILY);
        usdc.mint(address(w), FUNDED);
        actor.configure(address(w), abi.encodeCall(AgentPayWallet.withdraw, (1e6)));

        actor.exec(address(w), abi.encodeCall(AgentPayWallet.withdraw, (100e6)));

        _expectGuard(actor);
        assertEq(usdc.balanceOf(address(actor)), 100e6);
        assertEq(usdc.balanceOf(address(w)), FUNDED - 100e6);
    }
}
