// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {EtfVault, MockAggregator} from "../src/EtfVault.sol";
import {LabToken} from "../src/TokenFactory.sol";

contract EtfVaultTest {
    LabToken nvida;
    LabToken anthropik;
    MockAggregator feedA;
    MockAggregator feedB;
    EtfVault fund;

    address alice = address(0xA11CE);
    address bob = address(0xB0B);

    function setUp() public {
        nvida = new LabToken("NVIDA", "NVIDA", 1_000_000e18, address(this));
        anthropik = new LabToken("ANTHROPIK", "ANTHR", 1_000_000e18, address(this));
        feedA = new MockAggregator(8, 900e8);
        feedB = new MockAggregator(8, 150e8);
        fund = new EtfVault("Lab Tech ETF", "LABT");
        fund.addHolding(address(nvida), address(feedA));
        fund.addHolding(address(anthropik), address(feedB));
        nvida.transfer(alice, 100e18);
        anthropik.transfer(alice, 100e18);
    }

    function approveAll() internal {
        nvida.approve(address(fund), type(uint256).max);
        anthropik.approve(address(fund), type(uint256).max);
    }

    function test_nav_reads_feeds() public {
        require(fund.holdingCount() == 2, "two holdings");
        require(fund.priceOf(0) == 900e18, "nvida priced");
        require(fund.priceOf(1) == 150e18, "anthropik priced");
    }

    function test_subscribe_mints_shares_at_nav() public {
        vm.startPrank(alice);
        approveAll();
        uint256 shares = fund.subscribe(10e18);
        vm.stopPrank();
        require(shares == 10_500e18, "shares equal value");
        require(fund.nav() == 10_500e18, "nav");
        require(fund.sharePrice() == 1e18, "one dollar a share");
    }

    function test_redeem_returns_a_slice() public {
        vm.startPrank(alice);
        approveAll();
        uint256 shares = fund.subscribe(10e18);
        fund.redeem(shares / 2);
        vm.stopPrank();
        require(fund.balanceOf(alice) == shares / 2, "half left");
        require(nvida.balanceOf(alice) == 95e18, "half the stock back");
    }

    function test_stale_feed_blocks_pricing() public {
        feedA.setPrice(900e8);
        vm.warp(block.timestamp + 2 days);
        bool refused = false;
        try fund.priceOf(0) {
            refused = false;
        } catch {
            refused = true;
        }
        require(refused, "should refuse stale");
    }

    function test_share_price_rises_with_the_market() public {
        vm.startPrank(alice);
        approveAll();
        fund.subscribe(10e18);
        vm.stopPrank();
        feedA.setPrice(1_800e8);
        require(fund.sharePrice() > 1e18, "the fund is worth more per share");
        require(fund.nav() > 10_500e18, "nav rose");
    }

    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
}

interface Vm {
    function prank(address sender) external;
    function startPrank(address sender) external;
    function stopPrank() external;
    function warp(uint256 timestamp) external;
}
