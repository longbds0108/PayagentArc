// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {AgentPayWalletTestBase} from "./AgentPayWallet.Base.t.sol";
import {AgentPayWallet} from "../AgentPayWallet.sol";

contract AgentPayWalletFuzzTest is AgentPayWalletTestBase {
    function testFuzz_SingleRequestOutcomeMatchesRules(uint256 amount) public {
        amount = bound(amount, 1, 2_000e6);
        uint256 id = _req(bob, amount);
        AgentPayWallet.Status st = _status(id);
        AgentPayWallet.Reason rs = wallet.getRequest(id).reason;
        if (amount > FUNDED) {
            assertEq(uint8(st), uint8(AgentPayWallet.Status.Declined));
            assertEq(uint8(rs), uint8(AgentPayWallet.Reason.InsufficientBalance));
        } else if (amount > PER_TX) {
            assertEq(uint8(st), uint8(AgentPayWallet.Status.Pending));
            assertEq(uint8(rs), uint8(AgentPayWallet.Reason.OverPerTxLimit));
        } else {
            assertEq(uint8(st), uint8(AgentPayWallet.Status.PaidAuto));
            assertEq(usdc.balanceOf(bob), amount);
            assertEq(wallet.spentToday(), amount);
        }
    }

    function testFuzz_AutoSpendNeverExceedsDailyLimit(uint256[6] memory amounts) public {
        for (uint256 i; i < amounts.length; ++i) {
            _req(bob, bound(amounts[i], 1, PER_TX));
            assertLe(wallet.spentToday(), DAILY);
        }
        assertEq(usdc.balanceOf(bob), wallet.spentToday());
        assertEq(usdc.balanceOf(bob) + usdc.balanceOf(address(wallet)), FUNDED);
    }

    function testFuzz_ApproveAlwaysPaysExactAmount(uint256 amount, uint256 delay) public {
        amount = bound(amount, PER_TX + 1, FUNDED);
        delay = bound(delay, 0, 24 hours);
        uint256 id = _req(bob, amount);
        skip(delay);
        _approve(id);
        assertEq(usdc.balanceOf(bob), amount);
        assertEq(wallet.spentToday(), amount);
        assertEq(usdc.balanceOf(address(wallet)), FUNDED - amount);
    }

    function testFuzz_ExpiryBoundary(uint256 delay) public {
        delay = bound(delay, 0, 3 days);
        uint256 id = _req(bob, 150e6);
        skip(delay);
        if (delay > 24 hours) {
            assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.Expired));
        } else {
            assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.Pending));
        }
    }

    function testFuzz_DayBucketsAreUTCDays(uint256 ts) public {
        ts = bound(ts, 1 days, 365 days * 100);
        vm.warp(ts);
        uint256 id = _req(bob, 1e6);
        assertEq(uint8(_status(id)), uint8(AgentPayWallet.Status.PaidAuto));
        assertEq(wallet.spentByDay(ts / 1 days), 1e6);
        assertEq(wallet.spentToday(), 1e6);
    }
}
