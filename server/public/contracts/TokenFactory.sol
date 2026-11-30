// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @notice A deliberately small ERC-20. Readable, auditable, yours.
contract LabToken {
    string public name;
    string public symbol;
    uint8 public constant decimals = 18;
    uint256 public totalSupply;
    address public immutable creator;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    constructor(string memory name_, string memory symbol_, uint256 supply_, address creator_) {
        name = name_;
        symbol = symbol_;
        creator = creator_;
        totalSupply = supply_;
        balanceOf[creator_] = supply_;
        emit Transfer(address(0), creator_, supply_);
    }

    function transfer(address to, uint256 value) external returns (bool) {
        _move(msg.sender, to, value);
        return true;
    }

    function approve(address spender, uint256 value) external returns (bool) {
        allowance[msg.sender][spender] = value;
        emit Approval(msg.sender, spender, value);
        return true;
    }

    function transferFrom(address from, address to, uint256 value) external returns (bool) {
        uint256 allowed = allowance[from][msg.sender];
        if (allowed != type(uint256).max) {
            require(allowed >= value, "allowance");
            allowance[from][msg.sender] = allowed - value;
        }
        _move(from, to, value);
        return true;
    }

    /// @notice Send the same amount to many wallets in one transaction.
    function airdrop(address[] calldata to, uint256 amountEach) external {
        require(to.length <= 200, "too many");
        for (uint256 i; i < to.length; ++i) {
            _move(msg.sender, to[i], amountEach);
        }
    }

    function _move(address from, address to, uint256 value) internal {
        require(to != address(0), "zero recipient");
        require(balanceOf[from] >= value, "balance");
        unchecked {
            balanceOf[from] -= value;
            balanceOf[to] += value;
        }
        emit Transfer(from, to, value);
    }
}

/**
 * Token Factory — one call, one token.
 *
 * Each student deploys a real ERC-20 from their own wallet, so the contract
 * they are looking at on Etherscan afterwards is one they made themselves.
 */
contract TokenFactory {
    address[] public tokens;
    mapping(address => address[]) public byCreator;

    event TokenCreated(address indexed creator, address indexed token, string name, string symbol);

    function createToken(string calldata name_, string calldata symbol_, uint256 supply)
        external
        returns (address token)
    {
        require(supply > 0, "supply");
        token = address(new LabToken(name_, symbol_, supply, msg.sender));
        tokens.push(token);
        byCreator[msg.sender].push(token);
        emit TokenCreated(msg.sender, token, name_, symbol_);
    }

    function count() external view returns (uint256) {
        return tokens.length;
    }

    function mine() external view returns (address[] memory) {
        return byCreator[msg.sender];
    }
}
