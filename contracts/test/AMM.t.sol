// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {PoolFactory, Pool} from "../src/AMM.sol";
import {LabToken, TokenFactory} from "../src/TokenFactory.sol";

contract AmmTest {
    PoolFactory factory;
    LabToken lab;
    LabToken swiss;

    address alice = address(0xA11CE);
    address bob = address(0xB0B);

    function setUp() public {
        factory = new PoolFactory();
        lab = new LabToken("Lab", "LAB", 1_000_000e18, address(this));
        swiss = new LabToken("Swiss", "SWISS", 1_000_000e18, address(this));
        lab.transfer(alice, 10_000e18);
        swiss.transfer(alice, 10_000e18);
        lab.transfer(bob, 10_000e18);
        swiss.transfer(bob, 10_000e18);
    }

    function _pool(bytes32 salt) internal returns (Pool p) {
        p = Pool(factory.createPool(address(lab), address(swiss), salt));
        lab.approve(address(p), type(uint256).max);
        swiss.approve(address(p), type(uint256).max);
    }

    function test_create_pool_sets_price() public {
        Pool p = _pool("A");
        p.addLiquidity(10_000e18, 10_000e18);
        require(p.price0() == 1e18, "price 1:1");
        require(p.reserve0() == 10_000e18 && p.reserve1() == 10_000e18, "reserves");
        require(factory.count() == 1, "count");
    }

    function test_two_pools_same_pair_different_prices() public {
        Pool a = _pool("A");
        Pool b = _pool("B");
        a.addLiquidity(10_000e18, 10_000e18); // 1 token0 = 1 token1
        b.addLiquidity(10_000e18, 13_000e18); // 1 token0 = 1.3 token1
        require(a.price0() == 1e18, "a");
        require(b.price0() == 1.3e18, "b");
    }

    function test_swap_moves_price_and_takes_fee() public {
        Pool p = _pool("A");
        p.addLiquidity(10_000e18, 10_000e18);

        uint256 before = swiss.balanceOf(address(this));
        uint256 out = p.swap(address(lab), 100e18, 0);
        require(swiss.balanceOf(address(this)) - before == out, "received");
        require(out > 89e18 && out < 100e18, "fee priced in");
        // buying token1 pushes its price up (price0 = reserve1/reserve0 falls)
        require(p.price0() < 1e18, "price moved");
        require(p.reserve0() * p.reserve1() > 10_000e18 * 10_000e18, "k grew by fees");
    }

    function test_swap_respects_min_out() public {
        Pool p = _pool("A");
        p.addLiquidity(10_000e18, 10_000e18);
        try p.swap(address(lab), 100e18, 99e18) {
            revert("should slip");
        } catch {}
    }

    function test_remove_liquidity() public {
        Pool p = _pool("A");
        uint256 lp = p.addLiquidity(1_000e18, 1_000e18);
        (uint256 a0, uint256 a1) = p.removeLiquidity(lp);
        require(a0 > 0 && a1 > 0, "returned");
        require(p.totalSupply() == 1000, "locked liquidity only");
    }

    function test_add_liquidity_proportional() public {
        Pool p = _pool("A");
        p.addLiquidity(1_000e18, 1_000e18);
        // wrong ratio: 1000 lab + 2000 swiss -> only 1000 swiss should be pulled
        uint256 swissBefore = swiss.balanceOf(address(this));
        p.addLiquidity(1_000e18, 2_000e18);
        uint256 pulled = swissBefore - swiss.balanceOf(address(this));
        require(pulled == 1_000e18, "only proportional pulled");
    }

    /// The whole game: two markets disagree, a trader makes money until they don't.
    /// Pool B prices LAB at 1.3 SWISS, so SWISS is cheap there. Buy it in B,
    /// sell it in A, and both prices meet in the middle.
    function test_arbitrage_converges_and_pays() public {
        Pool a = _pool("A");
        Pool b = _pool("B");
        a.addLiquidity(10_000e18, 10_000e18); // 1 LAB = 1.00 SWISS
        b.addLiquidity(10_000e18, 13_000e18); // 1 LAB = 1.30 SWISS

        uint256 gapBefore = _gap(a, b);
        uint256 startLab = lab.balanceOf(address(this));

        // buy the cheap swiss in B, sell it dear in A
        uint256 swissOut = b.swap(address(lab), 1_000e18, 0);
        a.swap(address(swiss), swissOut, 0);

        uint256 profit = lab.balanceOf(address(this)) - startLab;
        require(profit > 0, "arb should pay");
        require(profit > 30e18, "arb should pay meaningfully");

        uint256 gapAfter = _gap(a, b);
        require(gapAfter < gapBefore, "prices should converge");
        require(gapAfter < (gapBefore * 3) / 4, "meaningfully closer");

        // the edge is gone: the same round trip again must not pay
        uint256 before2 = lab.balanceOf(address(this));
        uint256 s2 = b.swap(address(lab), 1_000e18, 0);
        a.swap(address(swiss), s2, 0);
        int256 profit2 = int256(lab.balanceOf(address(this))) - int256(before2);
        require(profit2 <= 0, "no free money left");
    }

    function _gap(Pool a, Pool b) internal view returns (uint256) {
        uint256 pa = a.price0();
        uint256 pb = b.price0();
        return pa > pb ? pa - pb : pb - pa;
    }
}
