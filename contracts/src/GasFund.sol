// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC721Lite} from "./ERC721Lite.sol";

/**
 * GasFund — the room pays for the lab's gas.
 *
 * Every contribution mints a numbered Backer card, so the receipt for funding
 * the pot is an NFT. When the goal is met the owner withdraws the pot, which is
 * what actually pays for the 200 wallets downstream.
 */
contract GasFund is ERC721Lite {
    string public constant name = "Gas Backers";
    string public constant symbol = "GAS";

    address public owner;
    uint256 public goal;
    uint256 public raised;
    uint256 public backers;

    uint256 public constant MIN = 0.0001 ether;

    event Funded(address indexed who, uint256 amount, uint256 total, uint256 cardId);
    event Withdrawn(address indexed to, uint256 amount);

    error NotOwner();
    error TooSmall();
    error AlreadyFunded();
    error NotFunded();

    constructor(uint256 goal_) {
        owner = msg.sender;
        goal = goal_;
    }

    function funded() public view returns (bool) {
        return raised >= goal;
    }

    function contribute() external payable {
        if (msg.value < MIN) revert TooSmall();
        if (funded()) revert AlreadyFunded();
        raised += msg.value;
        backers += 1;
        _mint(msg.sender, backers);
        emit Funded(msg.sender, msg.value, raised, backers);
    }

    function withdraw() external {
        if (msg.sender != owner) revert NotOwner();
        if (!funded()) revert NotFunded();
        uint256 bal = address(this).balance;
        (bool ok,) = owner.call{value: bal}("");
        require(ok, "send failed");
        emit Withdrawn(owner, bal);
    }

    // ------------------------------------------------------------- the card

    function rect(uint256 x, uint256 y, uint256 w, uint256 h, string memory c) internal pure returns (string memory) {
        return string(
            abi.encodePacked(
                '<rect x="', _s(x), '" y="', _s(y), '" width="', _s(w), '" height="', _s(h), '" fill="', c, '"/>'
            )
        );
    }

    function _svg(uint256 id) internal pure returns (string memory) {
        bytes memory o = abi.encodePacked(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">',
            rect(0, 0, 400, 400, "#0b1220"),
            rect(0, 0, 400, 6, "#f59e0b")
        );
        // a pixel flame
        o = abi.encodePacked(
            o,
            rect(190, 70, 20, 20, "#f59e0b"),
            rect(180, 90, 40, 20, "#f59e0b"),
            rect(170, 110, 60, 30, "#f97316"),
            rect(180, 140, 40, 20, "#fb923c"),
            rect(190, 160, 20, 14, "#fde68a")
        );
        o = abi.encodePacked(
            o,
            '<text x="200" y="250" fill="#e6edf7" font-family="monospace" font-size="46" text-anchor="middle" letter-spacing="2">GASLESS</text>',
            '<text x="200" y="290" fill="#7d8ba6" font-family="monospace" font-size="15" text-anchor="middle" letter-spacing="3">THE ROOM PAID</text>',
            '<text x="200" y="350" fill="#f59e0b" font-family="monospace" font-size="26" text-anchor="middle">BACKER #',
            _s(id),
            "</text>",
            "</svg>"
        );
        return string(o);
    }

    function tokenURI(uint256 id) external view returns (string memory) {
        ownerOf(id);
        string memory json = string(
            abi.encodePacked(
                '{"name":"Gas Backer #',
                _s(id),
                '","description":"Funded the Alpine Lab gas pot. Sepolia testnet.","attributes":[{"trait_type":"role","value":"backer"}],"image":"data:image/svg+xml;base64,',
                _b64(bytes(_svg(id))),
                '"}'
            )
        );
        return string(abi.encodePacked("data:application/json;base64,", _b64(bytes(json))));
    }

    function _s(uint256 v) internal pure returns (string memory) {
        if (v == 0) return "0";
        uint256 d;
        uint256 t = v;
        while (t != 0) {
            d++;
            t /= 10;
        }
        bytes memory b = new bytes(d);
        while (v != 0) {
            b[--d] = bytes1(uint8(48 + (v % 10)));
            v /= 10;
        }
        return string(b);
    }

    bytes internal constant B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

    function _b64(bytes memory data) internal pure returns (string memory) {
        if (data.length == 0) return "";
        uint256 len = 4 * ((data.length + 2) / 3);
        bytes memory out = new bytes(len);
        uint256 i;
        uint256 j;
        for (; i + 3 <= data.length; i += 3) {
            uint256 n = (uint256(uint8(data[i])) << 16) | (uint256(uint8(data[i + 1])) << 8) | uint256(uint8(data[i + 2]));
            out[j++] = B64[(n >> 18) & 63];
            out[j++] = B64[(n >> 12) & 63];
            out[j++] = B64[(n >> 6) & 63];
            out[j++] = B64[n & 63];
        }
        if (i + 1 == data.length) {
            uint256 n = uint256(uint8(data[i])) << 16;
            out[j++] = B64[(n >> 18) & 63];
            out[j++] = B64[(n >> 12) & 63];
            out[j++] = 0x3d;
            out[j++] = 0x3d;
        } else if (i + 2 == data.length) {
            uint256 n = (uint256(uint8(data[i])) << 16) | (uint256(uint8(data[i + 1])) << 8);
            out[j++] = B64[(n >> 18) & 63];
            out[j++] = B64[(n >> 12) & 63];
            out[j++] = B64[(n >> 6) & 63];
            out[j++] = 0x3d;
        }
        return string(out);
    }
}
