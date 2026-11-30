// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {VibraniumLending} from "../src/VibraniumLending.sol";
import {PoolFactory, Pool} from "../src/AMM.sol";
import {LabToken} from "../src/TokenFactory.sol";

contract VibraniumLendingTest {
    PoolFactory factory;
    Pool pool;
    LabToken vib;
    LabToken usdl;
    VibraniumLending lend;

    address alice = address(0xA11CE);
    address bob = address(0xB0B);

    function setUp() public {
        factory = new PoolFactory();
        vib = new LabToken("Vibranium", "VIB", 1_000_000e18, address(this));
        usdl = new LabToken("USDL", "USDL", 1_000_000e18, address(this));
        pool = Pool(factory.createPool(address(vib), address(usdl), "0x01"));
        vib.approve(address(pool), type(uint256).max);
        usdl.approve(address(pool), type(uint256).max);
        pool.addLiquidity(10_000e18, 20_000e18); // 1 gram of vibranium = 2 USDL
        lend = new VibraniumLending(address(vib), address(usdl), address(pool));
        usdl.transfer(address(lend), 100_000e18); // the loan book's liquidity
        vib.transfer(alice, 100e18);
        usdl.transfer(bob, 10_000e18);
    }

    function test_price_reads_from_pool() public {
        require(lend.pricePerGram() == 2e18, "2 USDL per gram");
    }

    function test_deposit_and_borrow_at_limit() public {
        vm.startPrank(alice);
        vib.approve(address(lend), type(uint256).max);
        lend.deposit(100e18);
        // 100 grams = 200 USDL, borrow limit 60% = 120
        lend.borrow(120e18);
        require(lend.debt(alice) == 120e18, "debt");
        try lend.borrow(1e18) {
            revert("should be over limit");
        } catch {}
        vm.stopPrank();
        require(lend.ltv(alice) == 60, "ltv at 60");
    }

    function test_withdraw_checks_health() public {
        vm.startPrank(alice);
        vib.approve(address(lend), type(uint256).max);
        lend.deposit(100e18);
        lend.borrow(100e18);
        try lend.withdraw(30e18) {
            revert("would break ltv");
        } catch {}
        lend.withdraw(10e18);
        vm.stopPrank();
    }

    function test_price_drop_then_liquidation() public {
        vm.startPrank(alice);
        vib.approve(address(lend), type(uint256).max);
        lend.deposit(100e18);
        lend.borrow(120e18);
        vm.stopPrank();

        // the market dumps gold through the pool, which is the only way the
        // reserves, and therefore the price, actually move
        vib.approve(address(pool), type(uint256).max);
        pool.swap(address(vib), 3_000e18, 0);
        uint256 p = lend.pricePerGram();
        require(p < 1.5e18, "price fell");

        uint256 before = vib.balanceOf(bob);
        vm.prank(bob);
        usdl.approve(address(lend), type(uint256).max);
        vm.prank(bob);
        uint256 seized = lend.liquidate(alice);

        require(lend.debt(alice) == 0, "debt cleared");
        require(vib.balanceOf(bob) - before == seized, "liquidator got gold");
        require(seized > 0, "seized something");
        require(lend.ltv(alice) == 0, "ltv zero");
    }

    function test_healthy_position_cannot_be_liquidated() public {
        vm.startPrank(alice);
        vib.approve(address(lend), type(uint256).max);
        lend.deposit(100e18);
        lend.borrow(50e18);
        vm.stopPrank();
        try lend.liquidate(alice) {
            revert("should be healthy");
        } catch {}
    }

    function test_repay_then_withdraw() public {
        vm.startPrank(alice);
        vib.approve(address(lend), type(uint256).max);
        lend.deposit(50e18);
        lend.borrow(40e18);
        usdl.approve(address(lend), type(uint256).max);
        lend.repay(40e18);
        lend.withdraw(50e18);
        require(vib.balanceOf(alice) == 100e18, "all gold back");
        vm.stopPrank();
    }

    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
}

interface Vm {
    function prank(address sender) external;
    function startPrank(address sender) external;
    function stopPrank() external;
    function deal(address who, uint256 amount) external;
}
