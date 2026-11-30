// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {SwissPunks} from "../src/SwissPunks.sol";
import {TokenFactory, LabToken} from "../src/TokenFactory.sol";

interface Vm {
    function prank(address sender) external;
}

contract FactoryTest {
    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    SwissPunks punks;
    TokenFactory factory;

    address alice = address(0xA11CE);
    address bob = address(0xB0B);

    function setUp() public {
        punks = new SwissPunks(keccak256("swiss-seed"));
        factory = new TokenFactory();
    }

    function test_mint_traits_in_range() public {
        uint256 id = punks.mint(alice);
        (uint8 bg, uint8 hat, uint8 face, uint8 item, uint8 coat) = punks.traits(id);
        require(bg < 5 && hat < 5 && face < 4 && item < 5 && coat < 4, "range");
        require(punks.ownerOf(id) == alice, "owner");
    }

    function test_batch_mint_200_and_sold_out() public {
        address[] memory to = new address[](200);
        for (uint256 i; i < 200; ++i) to[i] = alice;
        punks.mintBatch(to);
        require(punks.minted() == 200, "200");
        try punks.mint(alice) {
            revert("should be sold out");
        } catch {}
    }

    function test_transfer_punk() public {
        uint256 id = punks.mint(alice);
        vm.prank(alice);
        punks.transferFrom(alice, bob, id);
        require(punks.ownerOf(id) == bob, "moved");
        require(punks.balanceOf(alice) == 0, "zero");
    }

    function test_golden_unique() public {
        punks.mintGolden(alice);
        require(punks.ownerOf(1000) == alice, "golden");
        try punks.mintGolden(bob) {
            revert("already minted");
        } catch {}
    }

    function test_token_uri_has_svg() public {
        uint256 id = punks.mint(alice);
        string memory uri = punks.tokenURI(id);
        require(bytes(uri).length > 300, "uri");
    }

    function test_factory_creates_token() public {
        address token = factory.createToken("Alpine Coin", "ALP", 1_000_000e18);
        require(factory.count() == 1, "count");
        require(LabToken(token).balanceOf(address(this)) == 1_000_000e18, "supply");
        require(LabToken(token).creator() == address(this), "creator");
    }

    function test_airdrop() public {
        LabToken t = LabToken(factory.createToken("Alpine Coin", "ALP", 1000e18));
        address[] memory to = new address[](2);
        to[0] = alice;
        to[1] = bob;
        t.airdrop(to, 10e18);
        require(t.balanceOf(alice) == 10e18 && t.balanceOf(bob) == 10e18, "airdropped");
    }

    function test_allowance_flow() public {
        LabToken t = LabToken(factory.createToken("Alpine Coin", "ALP", 1000e18));
        t.approve(bob, 100e18);
        require(t.allowance(address(this), bob) == 100e18, "allowance");
    }
}
