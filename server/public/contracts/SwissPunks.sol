// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC721Lite} from "./ERC721Lite.sol";

/**
 * Swiss Punks — 200 landscape portraits, 24x24, drawn by the contract.
 *
 * Five trait layers: background, hat, face, item, coat. The whole image is
 * a handful of <rect>s scaled up with crisp edges, so it looks like 1997 and
 * costs nothing to render. One token is the Alphorn: gold, unique, legendary.
 */
contract SwissPunks is ERC721Lite {
    string public constant name = "Swiss Punks";
    string public constant symbol = "PUNK";

    address public owner;
    bytes32 public seed;
    uint256 public minted;
    uint256 public constant MAX = 200;
    uint256 public constant GOLDEN_ID = 1000;
    address public goldenOwner;

    struct Traits {
        uint8 bg;
        uint8 hat;
        uint8 face;
        uint8 item;
        uint8 coat;
    }

    mapping(uint256 => Traits) public traits;

    error NotOwner();
    error SoldOut();
    error AlreadyMinted();

    event Minted(address indexed to, uint256 indexed tokenId, string tier);

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(bytes32 seed_) {
        owner = msg.sender;
        seed = seed_;
    }

    // ------------------------------------------------------------------ mint

    function mint(address to) external onlyOwner returns (uint256 id) {
        if (minted >= MAX) revert SoldOut();
        id = ++minted;
        traits[id] = _roll(id);
        _mint(to, id);
        emit Minted(to, id, _tier(id));
    }

    function mintBatch(address[] calldata to) external onlyOwner {
        for (uint256 i; i < to.length; ++i) {
            if (minted >= MAX) revert SoldOut();
            uint256 id = ++minted;
            traits[id] = _roll(id);
            _mint(to[i], id);
            emit Minted(to[i], id, _tier(id));
        }
    }

    function mintGolden(address to) external onlyOwner returns (uint256) {
        if (goldenOwner != address(0)) revert AlreadyMinted();
        goldenOwner = to;
        _mint(to, GOLDEN_ID);
        emit Minted(to, GOLDEN_ID, "Alphorn");
        return GOLDEN_ID;
    }

    function _roll(uint256 id) internal view returns (Traits memory) {
        uint256 h = uint256(keccak256(abi.encode(seed, id)));
        return Traits({
            bg: uint8(h % 5),
            hat: uint8((h >> 8) % 5),
            face: uint8((h >> 16) % 4),
            item: uint8((h >> 24) % 5),
            coat: uint8((h >> 32) % 4)
        });
    }

    // ----------------------------------------------------------------- names

    function _tier(uint256 id) internal view returns (string memory) {
        uint256 h = uint256(keccak256(abi.encode(seed, id, "tier"))) % 100;
        if (h < 2) return "Legendary";
        if (h < 8) return "Epic";
        if (h < 22) return "Rare";
        if (h < 55) return "Uncommon";
        return "Common";
    }

    string[5] internal BG = ["#f4ede4", "#dfe9f3", "#f6d9c9", "#d8e3cf", "#2b3440"];
    string[5] internal HAT = ["none", "Alpine felt", "Wool beanie", "Braids", "Edelweiss"];
    string[4] internal FACE = ["plain", "Rosy", "Mustache", "Beard"];
    string[5] internal ITEM = ["none", "Pipe", "Cheese", "Pocket watch", "Cowbell"];
    string[4] internal COAT = ["Loden", "Forest", "Navy", "Taupe"];
    string[4] internal COATHEX = ["#8b2e2e", "#2f4a3a", "#3b4a6b", "#6b5b3e"];

    function _labels(Traits memory t) internal view returns (string memory, string memory, string memory) {
        return (HAT[t.hat], FACE[t.face], ITEM[t.item]);
    }

    // ------------------------------------------------------------------- svg

    function rect(uint256 x, uint256 y, uint256 w, uint256 h, string memory c) internal pure returns (string memory) {
        return string(
            abi.encodePacked(
                '<rect x="', _s(x), '" y="', _s(y), '" width="', _s(w), '" height="', _s(h), '" fill="', c, '"/>'
            )
        );
    }

    function _svg(uint256 id) internal view returns (string memory) {
        bool gold = id == GOLDEN_ID;
        Traits memory t = traits[id];
        string memory bg = gold ? "#3a2a05" : BG[t.bg];
        string memory skin = gold ? "#f5c542" : "#e8c39e";
        string memory coat = gold ? "#c9971f" : COATHEX[t.coat];
        string memory ink = "#1b1b1b";

        bytes memory out = abi.encodePacked('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">');
        out = abi.encodePacked(out, rect(0, 0, 24, 24, bg));

        // body
        out = abi.encodePacked(out, rect(4, 16, 16, 8, coat));
        out = abi.encodePacked(out, rect(3, 17, 18, 3, coat));
        out = abi.encodePacked(out, rect(10, 14, 4, 2, skin));

        // head
        out = abi.encodePacked(out, rect(6, 6, 12, 9, skin));
        out = abi.encodePacked(out, rect(5, 9, 1, 2, skin));
        out = abi.encodePacked(out, rect(18, 9, 1, 2, skin));

        // eyes + mouth
        out = abi.encodePacked(out, rect(9, 9, 1, 1, ink));
        out = abi.encodePacked(out, rect(14, 9, 1, 1, ink));

        if (t.face == 1) {
            out = abi.encodePacked(out, rect(7, 11, 1, 1, "#e08a8a"));
            out = abi.encodePacked(out, rect(16, 11, 1, 1, "#e08a8a"));
        } else if (t.face == 2) {
            out = abi.encodePacked(out, rect(9, 12, 6, 1, ink));
        } else if (t.face == 3) {
            out = abi.encodePacked(out, rect(8, 12, 8, 3, "#6b4a2f"));
        }
        out = abi.encodePacked(out, rect(11, 12, 2, 1, ink));

        // hat
        if (t.hat == 1) {
            out = abi.encodePacked(out, rect(5, 4, 14, 2, "#4a3a2a"));
            out = abi.encodePacked(out, rect(4, 6, 16, 1, "#3a2d20"));
        } else if (t.hat == 2) {
            out = abi.encodePacked(out, rect(6, 3, 12, 3, "#8a3b3b"));
            out = abi.encodePacked(out, rect(6, 6, 12, 1, "#6d2e2e"));
        } else if (t.hat == 3) {
            out = abi.encodePacked(out, rect(4, 7, 2, 6, "#c98b3a"));
            out = abi.encodePacked(out, rect(18, 7, 2, 6, "#c98b3a"));
        } else if (t.hat == 4) {
            out = abi.encodePacked(out, rect(8, 3, 2, 2, "#ffffff"));
            out = abi.encodePacked(out, rect(14, 3, 2, 2, "#ffffff"));
            out = abi.encodePacked(out, rect(11, 2, 2, 2, "#f2e9c9"));
        }

        // item
        if (t.item == 1) {
            out = abi.encodePacked(out, rect(15, 12, 4, 1, "#2b2b2b"));
            out = abi.encodePacked(out, rect(19, 11, 1, 1, "#2b2b2b"));
        } else if (t.item == 2) {
            out = abi.encodePacked(out, rect(15, 18, 6, 4, "#e9c46a"));
            out = abi.encodePacked(out, rect(17, 19, 1, 1, "#c99a3f"));
        } else if (t.item == 3) {
            out = abi.encodePacked(out, rect(3, 18, 2, 2, "#d4af37"));
        } else if (t.item == 4) {
            out = abi.encodePacked(out, rect(11, 18, 2, 2, "#d4af37"));
        }

        out = abi.encodePacked(out, "</svg>");
        return string(out);
    }

    function tokenURI(uint256 id) external view returns (string memory) {
        ownerOf(id);
        Traits memory t = id == GOLDEN_ID ? _goldenTraits() : traits[id];
        (string memory hat, string memory face, string memory item) = _labels(t);
        string memory tier = id == GOLDEN_ID ? "Alphorn" : _tier(id);

        string memory json = string(
            abi.encodePacked(
                '{"name":"Swiss Punk #',
                _s(id),
                '","description":"200 portraits from the Swiss countryside. Sepolia testnet only.","attributes":[',
                '{"trait_type":"tier","value":"',
                tier,
                '"},{"trait_type":"hat","value":"',
                hat,
                '"},{"trait_type":"face","value":"',
                face,
                '"},{"trait_type":"item","value":"',
                item,
                '"},{"trait_type":"coat","value":"',
                COAT[t.coat],
                '"}],"image":"data:image/svg+xml;base64,',
                _b64(bytes(_svg(id))),
                '"}'
            )
        );
        return string(abi.encodePacked("data:application/json;base64,", _b64(bytes(json))));
    }

    function _goldenTraits() internal pure returns (Traits memory) {
        return Traits({bg: 4, hat: 4, face: 0, item: 4, coat: 0});
    }

    // ------------------------------------------------------------------ util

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
