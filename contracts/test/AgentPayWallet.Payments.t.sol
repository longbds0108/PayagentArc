// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {AgentPayWalletTestBase} from "./AgentPayWallet.Base.t.sol";
import {AgentPayWallet} from "../AgentPayWallet.sol";

contract AgentPayWalletPaymentsTest is AgentPayWalletTestBase {
    // ---------------------------------------------------------------- constructor
    function test_Constructor_SetsState() public view {
        assertEq(wallet.owner(), owner);
        assertEq(wallet.agent(), agent);
        assertEq(address(wallet.usdc()), address(usdc));
        assertEq(wallet.perTxLimit(), PER_TX);
        assertEq(wallet.dailyLimit(), DAILY);
        assertEq(wallet.createdAtBlock(), block.number);
        assertFalse(wallet.frozen());
        assertEq(wallet.requestCount(), 0);
    }

    function test_Constructor_EmitsEvents() public {
        vm.expectEmit(true, true, false, true);
        emit AgentPayWallet.AgentUpdated(address(0), agent);
        vm.expectEmit(false, false, false, true);
        emit AgentPayWallet.LimitsUpdated(1, 2);
        new AgentPayWallet(owner, agent, address(usdc), 1, 2);
    }

    function test_RevertConstructor_ZeroOwner() public {
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableInvalidOwner.selector, address(0)));
        new AgentPayWallet(address(0), agent, address(usdc), PER_TX, DAILY);
    }

    function test_RevertConstructor_ZeroAgent() public {
        vm.expectRevert(AgentPayWallet.ZeroAddress.selector);
        new AgentPayWallet(owner, address(0), address(usdc), PER_TX, DAILY);
    }

    function test_RevertConstructor_ZeroUsdc() public {
        vm.expectRevert(AgentPayWallet.ZeroAddress.selector);
        new AgentPayWallet(owner, agent, address(0), PER_TX, DAILY);
    }

    // ---------------------------------------------------------------- funding
    function test_Funding_PlainTransferIncreasesBalance() public {
        assertEq(usdc.balanceOf(address(wallet)), FUNDED);
        usdc.mint(address(this), 5e6);
        usdc.transfer(address(wallet), 5e6);
        assertEq(usdc.balanceOf(address(wallet)), FUNDED + 5e6);
    }

    function test_Funding_NativeCurrencyRejected() public {
        vm.deal(address(this), 1 ether);
        (bool ok,) = address(wallet).call{value: 1}("");
        assertFalse(ok);
    }

    // ---------------------------------------------------------------- setters
    function test_SetLimits_UpdatesAndEmits() public {
        vm.expectEmit(false, false, false, true, address(wallet));
        emit AgentPayWallet.LimitsUpdated(7, 9);
        vm.prank(owner);
        wallet.setLimits(7, 9);
        assertEq(wallet.perTxLimit(), 7);
        assertEq(wallet.dailyLimit(), 9);
    }

    function test_SetRecipient_AddRemoveAndEvents() public {
        vm.expectEmit(true, false, false, true, address(wallet));
        emit AgentPayWallet.RecipientUpdated(carol, true);
        vm.prank(owner);
        wallet.setRecipient(carol, true);
        assertTrue(wallet.isRecipient(carol));
        assertEq(wallet.recipients().length, 2);

        vm.expectEmit(true, false, false, true, address(wallet));
        emit AgentPayWallet.RecipientUpdated(carol, false);
        vm.prank(owner);
        wallet.setRecipient(carol, false);
        assertFalse(wallet.isRecipient(carol));
        assertEq(wallet.recipients().length, 1);
        assertEq(wallet.recipients()[0], bob);
    }

    function test_RevertSetRecipient_Zero() public {
        vm.prank(owner);
        vm.expectRevert(AgentPayWallet.ZeroAddress.selector);
        wallet.setRecipient(address(0), true);
    }

    // ---------------------------------------------------------------- auto-pay
    function test_AutoPay_WithinLimits() public {
        vm.expectEmit(true, true, false, true, address(wallet));
        emit AgentPayWallet.PaymentRequested(
            0, bob, 40e6, AgentPayWallet.Status.PaidAuto, AgentPayWallet.Reason.None
        );
        uint256 id = _req(bob, 40e6);

        assertEq(id, 0);
        assertEq(usdc.balanceOf(bob), 40e6);
        assertEq(usdc.balanceOf(address(wallet)), FUNDED - 40e6);
        assertEq(wallet.spentToday(), 40e6);
        assertEq(wallet.spentByDay(_day()), 40e6);
        AgentPayWallet.Request memory r = wallet.getRequest(0);
        assertEq(r.to, bob);
        assertEq(r.amount, 40e6);
        assertEq(r.createdAt, block.timestamp);
        assertEq(r.expiresAt, block.timestamp + 24 hours);
        assertEq(uint8(r.status), uint8(AgentPayWallet.Status.PaidAuto));
        assertEq(uint8(r.reason), uint8(AgentPayWallet.Reason.None));
    }

    function test_AutoPay_ExactlyPerTxLimitPaid() public {
        _req(bob, PER_TX);
        assertEq(uint8(_status(0)), uint8(AgentPayWallet.Status.PaidAuto));
        assertEq(usdc.balanceOf(bob), PER_TX);
    }

    function test_AutoPay_AccumulatesUpToExactDailyLimit() public {
        _req(bob, 100e6);
        _req(bob, 100e6);
        _req(bob, 50e6);
        assertEq(wallet.spentToday(), DAILY);
        assertEq(usdc.balanceOf(bob), DAILY);
        assertEq(uint8(_status(2)), uint8(AgentPayWallet.Status.PaidAuto));
        // one more unit exceeds the daily limit
        _req(bob, 1);
        assertEq(uint8(_status(3)), uint8(AgentPayWallet.Status.Pending));
        assertEq(uint8(wallet.getRequest(3).reason), uint8(AgentPayWallet.Reason.OverDailyLimit));
    }

    function test_RevertRequest_ZeroAmount() public {
        vm.prank(agent);
        vm.expectRevert(AgentPayWallet.ZeroAmount.selector);
        wallet.requestPayment(bob, 0);
    }

    // ---------------------------------------------------------------- pending
    function test_OverPerTx_PendingNoBalanceChange() public {
        vm.expectEmit(true, true, false, true, address(wallet));
        emit AgentPayWallet.PaymentRequested(
            0, bob, PER_TX + 1, AgentPayWallet.Status.Pending, AgentPayWallet.Reason.OverPerTxLimit
        );
        uint256 id = _req(bob, PER_TX + 1);

        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.Pending));
        assertEq(uint8(wallet.getRequest(id).reason), uint8(AgentPayWallet.Reason.OverPerTxLimit));
        assertEq(usdc.balanceOf(bob), 0);
        assertEq(usdc.balanceOf(address(wallet)), FUNDED);
        assertEq(wallet.spentToday(), 0);
    }

    function test_DailyOverflow_Pending() public {
        _req(bob, 100e6);
        _req(bob, 100e6);
        uint256 id = _req(bob, 100e6); // 200 + 100 > 250
        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.Pending));
        assertEq(uint8(wallet.getRequest(id).reason), uint8(AgentPayWallet.Reason.OverDailyLimit));
        assertEq(usdc.balanceOf(bob), 200e6);
        assertEq(wallet.spentToday(), 200e6);
    }

    function test_LimitLoweredBelowSpend_PendingNoUnderflow() public {
        _req(bob, 100e6);
        vm.prank(owner);
        wallet.setLimits(PER_TX, 50e6);
        uint256 id = _req(bob, 1);
        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.Pending));
        assertEq(uint8(wallet.getRequest(id).reason), uint8(AgentPayWallet.Reason.OverDailyLimit));
    }

    function test_ZeroLimitsDisableAutoPay() public {
        vm.prank(owner);
        wallet.setLimits(0, 0);
        uint256 id = _req(bob, 1);
        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.Pending));
        assertEq(usdc.balanceOf(bob), 0);
    }

    // ---------------------------------------------------------------- declined
    function test_UnapprovedRecipient_DeclinedNoRevertNoPending() public {
        vm.expectEmit(true, true, false, true, address(wallet));
        emit AgentPayWallet.PaymentRequested(
            0, carol, 10e6, AgentPayWallet.Status.Declined, AgentPayWallet.Reason.RecipientNotAllowed
        );
        uint256 id = _req(carol, 10e6);
        assertEq(wallet.requestCount(), 1);
        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.Declined));
        assertEq(uint8(wallet.getRequest(id).reason), uint8(AgentPayWallet.Reason.RecipientNotAllowed));
        assertEq(usdc.balanceOf(carol), 0);
        assertEq(usdc.balanceOf(address(wallet)), FUNDED);
        assertEq(wallet.spentToday(), 0);

        // a declined request can neither be approved nor rejected
        vm.startPrank(owner);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.RequestNotPending.selector, id));
        wallet.approveRequest(id);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.RequestNotPending.selector, id));
        wallet.rejectRequest(id);
        vm.stopPrank();
    }

    function test_ZeroAddressRecipient_Declined() public {
        uint256 id = _req(address(0), 1e6);
        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.Declined));
    }

    function test_InsufficientBalance_Declined() public {
        vm.prank(owner);
        wallet.withdraw(FUNDED - 50e6);
        vm.expectEmit(true, true, false, true, address(wallet));
        emit AgentPayWallet.PaymentRequested(
            0, bob, 60e6, AgentPayWallet.Status.Declined, AgentPayWallet.Reason.InsufficientBalance
        );
        uint256 id = _req(bob, 60e6);
        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.Declined));
        assertEq(uint8(wallet.getRequest(id).reason), uint8(AgentPayWallet.Reason.InsufficientBalance));
        assertEq(usdc.balanceOf(address(wallet)), 50e6);
        assertEq(usdc.balanceOf(bob), 0);
        assertEq(wallet.spentToday(), 0);
    }

    function test_InsufficientBalance_TakesPrecedenceOverPerTxLimit() public {
        vm.prank(owner);
        wallet.withdraw(FUNDED - 50e6);
        uint256 id = _req(bob, 500e6); // > perTx and > balance
        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.Declined));
        assertEq(uint8(wallet.getRequest(id).reason), uint8(AgentPayWallet.Reason.InsufficientBalance));
    }

    function test_RecipientCheckTakesPrecedenceOverBalance() public {
        vm.prank(owner);
        wallet.withdraw(FUNDED);
        uint256 id = _req(carol, 1e6);
        assertEq(uint8(wallet.getRequest(id).reason), uint8(AgentPayWallet.Reason.RecipientNotAllowed));
    }

    // ---------------------------------------------------------------- withdraw
    function test_Withdraw_SendsToOwnerAndEmits() public {
        vm.expectEmit(false, false, false, true, address(wallet));
        emit AgentPayWallet.Withdrawn(300e6);
        vm.prank(owner);
        wallet.withdraw(300e6);
        assertEq(usdc.balanceOf(owner), 300e6);
        assertEq(usdc.balanceOf(address(wallet)), FUNDED - 300e6);
        assertEq(wallet.spentToday(), 0);
    }

    function test_RevertWithdraw_ZeroAndInsufficient() public {
        vm.startPrank(owner);
        vm.expectRevert(AgentPayWallet.ZeroAmount.selector);
        wallet.withdraw(0);
        vm.expectRevert(abi.encodeWithSelector(AgentPayWallet.InsufficientBalance.selector, FUNDED, FUNDED + 1));
        wallet.withdraw(FUNDED + 1);
        vm.stopPrank();
    }

    // ---------------------------------------------------------------- ownership
    function test_RevertRenounceOwnership_Owner() public {
        vm.prank(owner);
        vm.expectRevert(AgentPayWallet.OwnershipRenunciationDisabled.selector);
        wallet.renounceOwnership();
        assertEq(wallet.owner(), owner);
    }

    function test_RevertRenounceOwnership_NonOwner() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        wallet.renounceOwnership();
    }

    function test_TwoStepOwnershipTransfer_WithdrawGoesToNewOwner() public {
        vm.prank(owner);
        wallet.transferOwnership(stranger);
        assertEq(wallet.owner(), owner);
        vm.prank(stranger);
        wallet.acceptOwnership();
        assertEq(wallet.owner(), stranger);
        vm.prank(stranger);
        wallet.withdraw(10e6);
        assertEq(usdc.balanceOf(stranger), 10e6);
        assertEq(usdc.balanceOf(owner), 0);
    }
}
