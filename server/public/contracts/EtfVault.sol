// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

interface AggregatorV3Interface {
    function decimals() external view returns (uint8);
    function latestRoundData()
        external
        view
        returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound);
}

interface IERC20 {
    function transfer(address, uint256) external returns (bool);
    function transferFrom(address, address, uint256) external returns (bool);
    function balanceOf(address) external view returns (uint256);
}

/// @notice A Chainlink-shaped feed with a price we control, so the lab can
///         price mock equities the way a real fund prices real ones.
contract MockAggregator is AggregatorV3Interface {
    uint8 public immutable decimals;
    int256 private answer;
    uint256 private updatedAt;
    address public owner;

    constructor(uint8 decimals_, int256 initial) {
        decimals = decimals_;
        answer = initial;
        updatedAt = block.timestamp;
        owner = msg.sender;
    }

    function setPrice(int256 next) external {
        require(msg.sender == owner, "owner");
        require(next > 0, "price");
        answer = next;
        updatedAt = block.timestamp;
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        return (1, answer, updatedAt, updatedAt, 1);
    }
}

/// @notice A fund whose shares are priced from oracle feeds.
///         Deposit the underlying tokens, receive shares worth one dollar each.
contract EtfVault {
    struct Holding {
        address token;
        address feed;
        uint8 feedDecimals;
    }

    string public name;
    string public symbol;
    uint8 public constant decimals = 18;
    address public immutable manager;

    Holding[] public holdings;
    mapping(address => uint256) public balanceOf;
    uint256 public totalSupply;

    uint256 public constant STALE_AFTER = 1 days;

    event Funded(address indexed who, uint256 shares, uint256 value);
    event Redeemed(address indexed who, uint256 shares, uint256 value);
    event HoldingAdded(address token, address feed);

    constructor(string memory n, string memory s) {
        name = n;
        symbol = s;
        manager = msg.sender;
    }

    function holdingCount() external view returns (uint256) {
        return holdings.length;
    }

    function addHolding(address token, address feed) external {
        require(msg.sender == manager, "manager");
        require(token != address(0) && feed != address(0), "zero");
        uint8 d = AggregatorV3Interface(feed).decimals();
        holdings.push(Holding(token, feed, d));
        emit HoldingAdded(token, feed);
    }

    /// @notice Price of one unit of a holding, scaled to 1e18 USD.
    function priceOf(uint256 i) public view returns (uint256) {
        address feed = holdings[i].feed;
        uint8 d = holdings[i].feedDecimals;
        (, int256 answer, , uint256 updated, ) = AggregatorV3Interface(feed).latestRoundData();
        require(answer > 0, "bad price");
        require(block.timestamp - updated <= STALE_AFTER, "stale price");
        return (uint256(answer) * 1e18) / (10 ** d);
    }

    /// @notice Net asset value in USD, scaled to 1e18.
    function nav() public view returns (uint256 total) {
        uint256 n = holdings.length;
        for (uint256 i = 0; i < n; i++) {
            total += _valueAt(i);
        }
    }

    function _valueAt(uint256 i) internal view returns (uint256) {
        uint256 bal = IERC20(holdings[i].token).balanceOf(address(this));
        return (bal * priceOf(i)) / 1e18;
    }

    /// @notice Share price in USD, scaled to 1e18. One dollar at launch.
    function sharePrice() external view returns (uint256) {
        uint256 supply = totalSupply;
        if (supply == 0) return 1e18;
        return (nav() * 1e18) / supply;
    }

    /// @notice Deposit the same amount of every holding, receive shares.
    function subscribe(uint256 amountEach) external returns (uint256 shares) {
        require(holdings.length > 0, "no holdings");
        uint256 before = nav();
        _pullAll(msg.sender, amountEach);
        uint256 added = nav() - before;
        require(added > 0, "nothing added");
        shares = _mintShares(msg.sender, added, before);
    }

    function _pullAll(address who, uint256 amountEach) internal {
        uint256 n = holdings.length;
        for (uint256 i = 0; i < n; i++) {
            require(IERC20(holdings[i].token).transferFrom(who, address(this), amountEach), "transfer");
        }
    }

    function _mintShares(address who, uint256 added, uint256 before) internal returns (uint256 shares) {
        uint256 supply = totalSupply;
        shares = supply == 0 ? added : (added * supply) / before;
        totalSupply += shares;
        balanceOf[who] += shares;
        emit Funded(who, shares, added);
    }

    /// @notice Burn shares and take a proportional slice of every holding.
    function redeem(uint256 shares) external returns (uint256 value) {
        require(shares > 0 && shares <= balanceOf[msg.sender], "shares");
        uint256 supply = totalSupply;
        uint256 n = holdings.length;
        for (uint256 i = 0; i < n; i++) {
            value += _payOut(i, shares, supply);
        }
        balanceOf[msg.sender] -= shares;
        totalSupply -= shares;
        emit Redeemed(msg.sender, shares, value);
    }

    function _payOut(uint256 i, uint256 shares, uint256 supply) internal returns (uint256) {
        address token = holdings[i].token;
        uint256 bal = IERC20(token).balanceOf(address(this));
        uint256 out = (bal * shares) / supply;
        require(IERC20(token).transfer(msg.sender, out), "transfer");
        return (out * priceOf(i)) / 1e18;
    }
}
