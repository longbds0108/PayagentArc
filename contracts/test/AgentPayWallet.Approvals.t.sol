// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {AgentPayWalletTestBase} from "./AgentPayWallet.Base.t.sol";
import {AgentPayWallet} from "../AgentPayWallet.sol";

contract AgentPayWalletApprovalsTest is AgentPayWalletTestBase {
    // ---------------------------------------------------------------- approve
    function test_Approve_PaysExactAmountAndEmits() public {
        uint256 id = _req(bob, 150e6); // over per-tx → pending
        vm.expectEmit(true, true, false, true, address(wallet));
        emit AgentPayWallet.RequestApproved(id, bob, 150e6);
        _approve(id);

        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.PaidApproved));
        assertEq(usdc.balanceOf(bob), 150e6);
        assertEq(usdc.balanceOf(address(wallet)), FUNDED - 150e6);
        assertEq(wallet.spentToday(), 150e6);
        // original reason retained
        assertEq(uint8(wallet.getRequest(id).reason), uint8(AgentPayWallet.Reason.OverPerTxLimit));
    }

    function test_Approve_CountsBeyondDailyLimit() public {
        _req(bob, 100e6);
        _req(bob, 100e6);
        uint256 id = _req(bob, 100e6); // pending (daily overflow)
        _approve(id);
        assertEq(wallet.spentToday(), 300e6);
        assertGt(wallet.spentToday(), wallet.dailyLimit());
        // further auto-pay is blocked (spent > daily limit branch)
        uint256 id2 = _req(bob, 1);
        assertEq(uint8(_status(id2)), uint8(AgentPayWallet.Status.Pending));
        assertEq(uint8(wallet.getRequest(id2).reason), uint8(AgentPayWallet.Reason.OverDailyLimit));
    }

    function test_Approve_CountsTowardApprovalDayNotRequestDay() public {
        uint256 reqDay = _day();
        uint256 id = _req(bob, 150e6);
        vm.warp(T0 + 23 hours); // next UTC day, still < 24h after creation
        assertEq(_day(), reqDay + 1);
        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.Pending));
        _approve(id);
        assertEq(wallet.spentByDay(reqDay), 0);
        assertEq(wallet.spentByDay(reqDay + 1), 150e6);
        assertEq(wallet.spentToday(), 150e6);
    }

    function test_RevertApprove_NonOwner() public {
        uint256 id = _req(bob, 150e6);
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, agent));
        wallet.approveRequest(id);
    }

    function test_RevertApprove_InvalidId() public {
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.InvalidRequestId.selector, 0));
        wallet.approveRequest(0);
    }

    function test_RevertApprove_AlreadyPaidTwice() public {
        uint256 id = _req(bob, 150e6);
        _approve(id);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.RequestNotPending.selector, id));
        wallet.approveRequest(id);
        assertEq(usdc.balanceOf(bob), 150e6);
    }

    function test_RevertApprove_AutoPaidRequest() public {
        uint256 id = _req(bob, 10e6);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.RequestNotPending.selector, id));
        wallet.approveRequest(id);
    }

    function test_RevertApprove_RecipientRemovedBeforeApproval() public {
        uint256 id = _req(bob, 150e6);
        vm.prank(owner);
        wallet.setRecipient(bob, false);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.RecipientNotAllowed.selector, bob));
        wallet.approveRequest(id);
        assertEq(usdc.balanceOf(bob), 0);
        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.Pending));

        // re-approving the recipient makes the request payable again
        vm.prank(owner);
        wallet.setRecipient(bob, true);
        _approve(id);
        assertEq(usdc.balanceOf(bob), 150e6);
    }

    function test_RevertApprove_InsufficientBalanceAtApproval() public {
        uint256 id = _req(bob, 150e6);
        vm.prank(owner);
        wallet.withdraw(FUNDED - 100e6);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.InsufficientBalance.selector, 100e6, 150e6));
        wallet.approveRequest(id);
        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.Pending));
    }

    // ---------------------------------------------------------------- reject
    function test_Reject_MarksRejectedNoFundsMove() public {
        uint256 id = _req(bob, 150e6);
        vm.expectEmit(true, false, false, true, address(wallet));
        emit AgentPayWallet.RequestRejected(id);
        vm.prank(owner);
        wallet.rejectRequest(id);

        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.Rejected));
        assertEq(usdc.balanceOf(bob), 0);
        assertEq(usdc.balanceOf(address(wallet)), FUNDED);
        assertEq(wallet.spentToday(), 0);

        vm.startPrank(owner);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.RequestNotPending.selector, id));
        wallet.approveRequest(id);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.RequestNotPending.selector, id));
        wallet.rejectRequest(id);
        vm.stopPrank();
    }

    function test_RevertReject_NonOwner() public {
        uint256 id = _req(bob, 150e6);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        wallet.rejectRequest(id);
    }

    function test_RevertReject_InvalidId() public {
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.InvalidRequestId.selector, 5));
        wallet.rejectRequest(5);
    }

    // ---------------------------------------------------------------- expiry
    function test_Expiry_StillPendingAtExactlyExpiresAt() public {
        uint256 id = _req(bob, 150e6);
        vm.warp(T0 + 24 hours);
        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.Pending));
        _approve(id);
        assertEq(usdc.balanceOf(bob), 150e6);
    }

    function test_Expiry_ExpiredAfter24h_ApproveReverts() public {
        uint256 id = _req(bob, 150e6);
        vm.warp(T0 + 24 hours + 1);
        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.Expired));
        assertEq(uint8(wallet.getRequest(id).status), uint8(AgentPayWallet.Status.Expired));

        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.RequestExpired.selector, id));
        wallet.approveRequest(id);
        assertEq(usdc.balanceOf(bob), 0);
        assertEq(wallet.spentToday(), 0);
    }

    function test_Expiry_RejectRevertsOnExpired() public {
        uint256 id = _req(bob, 150e6);
        skip(24 hours + 1);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.RequestExpired.selector, id));
        wallet.rejectRequest(id);
    }

    function test_Expiry_DoesNotAffectSettledRequests() public {
        uint256 auto_ = _req(bob, 10e6);
        uint256 declined = _req(carol, 10e6);
        uint256 rejected = _req(bob, 150e6);
        vm.prank(owner);
        wallet.rejectRequest(rejected);
        skip(10 days);
        assertEq(uint8(_status(auto_)), uint8(AgentPayWallet.Status.PaidAuto));
        assertEq(uint8(_status(declined)), uint8(AgentPayWallet.Status.Declined));
        assertEq(uint8(_status(rejected)), uint8(AgentPayWallet.Status.Rejected));
    }

    // ---------------------------------------------------------------- UTC day rollover
    function test_DayRollover_ResetsSpentToday() public {
        _req(bob, 100e6);
        _req(bob, 100e6);
        uint256 day0 = _day();
        assertEq(wallet.spentToday(), 200e6);

        // last second of the day: still the same bucket
        vm.warp((day0 + 1) * 1 days - 1);
        assertEq(wallet.spentToday(), 200e6);

        // exactly midnight UTC: fresh bucket
        vm.warp((day0 + 1) * 1 days);
        assertEq(wallet.spentToday(), 0);
        assertEq(wallet.spentByDay(day0), 200e6);

        uint256 id = _req(bob, 100e6);
        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.PaidAuto));
        assertEq(wallet.spentToday(), 100e6);
        assertEq(wallet.spentByDay(day0), 200e6);
    }

    function test_DayRollover_PendingDailyOverflowAutoPaysNextDay() public {
        _req(bob, 100e6);
        _req(bob, 100e6);
        uint256 blocked = _req(bob, 100e6);
        assertEq(uint8(_status(blocked)), uint8(AgentPayWallet.Status.Pending));
        vm.warp(((_day() + 1) * 1 days) + 1);
        uint256 again = _req(bob, 100e6);
        assertEq(uint8(_status(again)), uint8(AgentPayWallet.Status.PaidAuto));
    }

    // ---------------------------------------------------------------- pagination
    function _seed5() internal {
        _req(bob, 10e6); // 0 PaidAuto
        _req(carol, 10e6); // 1 Declined
        _req(bob, 150e6); // 2 Pending
        _req(bob, 160e6); // 3 Pending
        _req(bob, 20e6); // 4 PaidAuto
    }

    function test_GetRequests_Pages() public {
        _seed5();
        assertEq(wallet.requestCount(), 5);

        AgentPayWallet.Request[] memory p = wallet.getRequests(0, 2);
        assertEq(p.length, 2);
        assertEq(p[0].amount, 10e6);
        assertEq(p[1].to, carol);

        p = wallet.getRequests(2, 10); // limit exceeds remaining
        assertEq(p.length, 3);
        assertEq(p[0].amount, 150e6);
        assertEq(p[1].amount, 160e6);
        assertEq(p[2].amount, 20e6);

        p = wallet.getRequests(4, 1);
        assertEq(p.length, 1);
        assertEq(uint8(p[0].status), uint8(AgentPayWallet.Status.PaidAuto));
    }

    function test_GetRequests_EmptyEdges() public {
        assertEq(wallet.getRequests(0, 10).length, 0); // none recorded
        _seed5();
        assertEq(wallet.getRequests(5, 1).length, 0); // offset == count
        assertEq(wallet.getRequests(99, 1).length, 0); // offset > count
        assertEq(wallet.getRequests(0, 0).length, 0); // zero limit
    }

    function test_GetRequests_ReportsEffectiveStatus() public {
        _seed5();
        vm.prank(owner);
        wallet.rejectRequest(3);
        skip(24 hours + 1);
        AgentPayWallet.Request[] memory p = wallet.getRequests(0, 5);
        assertEq(uint8(p[0].status), uint8(AgentPayWallet.Status.PaidAuto));
        assertEq(uint8(p[1].status), uint8(AgentPayWallet.Status.Declined));
        assertEq(uint8(p[2].status), uint8(AgentPayWallet.Status.Expired));
        assertEq(uint8(p[3].status), uint8(AgentPayWallet.Status.Rejected));
        assertEq(uint8(p[4].status), uint8(AgentPayWallet.Status.PaidAuto));
    }

    function test_RevertGetRequest_InvalidId() public {
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.InvalidRequestId.selector, 0));
        wallet.getRequest(0);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.InvalidRequestId.selector, 0));
        wallet.statusOf(0);
    }
}
