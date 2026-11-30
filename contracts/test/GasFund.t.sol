// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {GasFund} from "../src/GasFund.sol";

interface Vm {
    function prank(address sender) external;
    function deal(address who, uint256 amount) external;
}

contract GasFundTest {
    receive() external payable {}

    GasFund fund;
    address alice = address(0xA11CE);
    address bob = address(0xB0B);

    function setUp() public {
        fund = new GasFund(0.001 ether);
        vm.deal(alice, 1 ether);
        vm.deal(bob, 1 ether);
    }

    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    function test_contribute_mints_card() public {
        vm.prank(alice);
        fund.contribute{value: 0.0002 ether}();
        require(fund.backers() == 1, "backers");
        require(fund.balanceOf(alice) == 1, "card minted");
        require(fund.ownerOf(1) == alice, "owns 1");
    }

    function test_minimum_enforced() public {
        vm.prank(alice);
        try fund.contribute{value: 0.00001 ether}() {
            revert("should reject");
        } catch {}
    }

    function test_goal_and_cap() public {
        vm.deal(address(this), 1 ether);
        fund.contribute{value: 0.0006 ether}();
        fund.contribute{value: 0.0006 ether}();
        require(fund.funded(), "funded");
        vm.prank(alice);
        try fund.contribute{value: 0.0002 ether}() {
            revert("should reject once funded");
        } catch {}
    }

    function test_withdraw_only_owner_after_goal() public {
        vm.deal(address(this), 1 ether);
        try fund.withdraw() {
            revert("should reject before goal");
        } catch {}
        fund.contribute{value: 0.001 ether}();
        uint256 before = address(this).balance;
        fund.withdraw();
        require(address(this).balance > before, "got the pot");
        require(address(fund).balance == 0, "emptied");
    }

    function test_card_renders() public {
        fund.contribute{value: 0.0005 ether}();
        string memory uri = fund.tokenURI(1);
        require(bytes(uri).length > 300, "uri");
    }
}
