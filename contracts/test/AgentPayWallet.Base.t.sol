// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {AgentPayWallet} from "../AgentPayWallet.sol";
import {MockUSDC} from "../test-helpers/AgentPayMocks.sol";

abstract contract AgentPayWalletTestBase is Test {
    AgentPayWallet internal wallet;
    MockUSDC internal usdc;

    address internal owner = makeAddr("owner");
    address internal agent = makeAddr("agent");
    address internal bob = makeAddr("bob"); // approved recipient
    address internal carol = makeAddr("carol"); // NOT approved
    address internal stranger = makeAddr("stranger");

    uint256 internal constant PER_TX = 100e6;
    uint256 internal constant DAILY = 250e6;
    uint256 internal constant FUNDED = 1_000e6;
    // 01:00 UTC on day 100
    uint256 internal constant T0 = 100 days + 1 hours;

    function setUp() public virtual {
        vm.warp(T0);
        usdc = new MockUSDC();
        wallet = new AgentPayWallet(owner, agent, address(usdc), PER_TX, DAILY);
        vm.prank(owner);
        wallet.setRecipient(bob, true);

        // plain-transfer funding
        usdc.mint(address(this), FUNDED);
        usdc.transfer(address(wallet), FUNDED);
    }

    function _req(address to, uint256 amount) internal returns (uint256 id) {
        vm.prank(agent);
        id = wallet.requestPayment(to, amount);
    }

    function _approve(uint256 id) internal {
        vm.prank(owner);
        wallet.approveRequest(id);
    }

    function _status(uint256 id) internal view returns (AgentPayWallet.Status) {
        return wallet.statusOf(id);
    }

    function _day() internal view returns (uint256) {
        return block.timestamp / 1 days;
    }
}
