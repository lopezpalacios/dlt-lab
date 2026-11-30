// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @notice A trading card as on-chain metadata: the same sections a printed
///         card carries, stored per token. No images on chain, the renderer
///         draws the card from these fields.
contract LabCards {
    struct Card {
        string name;
        string kind;          // Flame Pokemon, etc
        string stage;         // Basic, Stage 1, Stage 2
        string evolvesFrom;
        uint16 hp;
        string typeName;      // Fire, Water, ...
        string power;         // Pokemon Power name
        string powerText;
        string attack;        // attack name
        string attackText;
        uint16 damage;
        string weakness;
        string resistance;
        uint8 retreat;
        string flavour;
        string illustrator;
        uint16 number;
        uint16 total;
    }

    mapping(uint256 => Card) private cards;
    mapping(address => uint256[]) public ownedBy;
    uint256 public total;

    event Minted(address indexed owner, uint256 indexed id, string name);

    function mint(Card calldata c) external returns (uint256 id) {
        require(bytes(c.name).length > 0 && bytes(c.name).length < 40, "name");
        require(c.hp > 0 && c.hp <= 999, "hp");
        require(c.retreat <= 5, "retreat");
        total += 1;
        id = total;
        cards[id] = c;
        ownedBy[msg.sender].push(id);
        emit Minted(msg.sender, id, c.name);
    }

    function card(uint256 id) external view returns (Card memory) {
        require(id > 0 && id <= total, "no card");
        return cards[id];
    }
}
