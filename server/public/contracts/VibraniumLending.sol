// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

interface IERC20 {
    function transfer(address, uint256) external returns (bool);
    function transferFrom(address, address, uint256) external returns (bool);
    function balanceOf(address) external view returns (uint256);
}

interface IPool {
    function token0() external view returns (address);
    function price0() external view returns (uint256);
    function price1() external view returns (uint256);
}

/**
 * VibraniumLending — borrow against tokenised vibranium.
 *
 * One token is one gram, out of a bar that never leaves the vault. The price is not an oracle feed, it is
 * the AMM pool the vibranium trades in, so the loan book marks itself to market on
 * every block. Borrow up to 60% of value, get liquidated above 80%.
 *
 * This is the "financial automation" piece: nobody decides to liquidate, the
 * contract makes it profitable and anyone can execute it.
 */
contract VibraniumLending {
    IERC20 public immutable vib;
    IERC20 public immutable usdl;
    IPool public immutable pool;

    uint256 public constant BORROW_LTV = 60;
    uint256 public constant LIQUIDATE_LTV = 80;
    uint256 public constant BONUS = 5;

    mapping(address => uint256) public collateral; // grams, 18 decimals
    mapping(address => uint256) public debt; // USDL, 18 decimals

    event Deposited(address indexed who, uint256 grams);
    event Borrowed(address indexed who, uint256 amount, uint256 debtTotal);
    event Repaid(address indexed who, uint256 amount);
    event Withdrawn(address indexed who, uint256 grams);
    event Liquidated(address indexed user, address indexed by, uint256 repaid, uint256 seized);

    constructor(address vib_, address usdl_, address pool_) {
        vib = IERC20(vib_);
        usdl = IERC20(usdl_);
        pool = IPool(pool_);
    }

    /// @notice USDL per gram of vibranium, scaled 1e18, read straight off the pool.
    function pricePerGram() public view returns (uint256) {
        return pool.token0() == address(vib) ? pool.price0() : pool.price1();
    }

    /// @notice Value of a pile of grams in USDL wei.
    function valueOf(uint256 grams) public view returns (uint256) {
        return (grams * pricePerGram()) / 1e18;
    }

    function ltv(address who) public view returns (uint256) {
        uint256 v = valueOf(collateral[who]);
        if (v == 0) return debt[who] == 0 ? 0 : type(uint256).max;
        return (debt[who] * 100) / v;
    }

    function deposit(uint256 grams) external {
        require(grams > 0, "zero");
        vib.transferFrom(msg.sender, address(this), grams);
        collateral[msg.sender] += grams;
        emit Deposited(msg.sender, grams);
    }

    function withdraw(uint256 grams) external {
        require(grams > 0 && grams <= collateral[msg.sender], "collateral");
        collateral[msg.sender] -= grams;
        require(
            debt[msg.sender] * 100 <= valueOf(collateral[msg.sender]) * BORROW_LTV,
            "would be undercollateralised"
        );
        vib.transfer(msg.sender, grams);
        emit Withdrawn(msg.sender, grams);
    }

    function borrow(uint256 amount) external {
        require(amount > 0, "zero");
        debt[msg.sender] += amount;
        require(
            debt[msg.sender] * 100 <= valueOf(collateral[msg.sender]) * BORROW_LTV,
            "over the borrow limit"
        );
        usdl.transfer(msg.sender, amount);
        emit Borrowed(msg.sender, amount, debt[msg.sender]);
    }

    function repay(uint256 amount) external {
        require(amount > 0 && amount <= debt[msg.sender], "amount");
        usdl.transferFrom(msg.sender, address(this), amount);
        debt[msg.sender] -= amount;
        emit Repaid(msg.sender, amount);
    }

    /// @notice Anyone can liquidate a position above 80% LTV and keep the bonus.
    function liquidate(address user) external returns (uint256 seized) {
        uint256 d = debt[user];
        require(d > 0, "no debt");
        uint256 v = valueOf(collateral[user]);
        require(d * 100 > v * LIQUIDATE_LTV, "position is healthy");

        usdl.transferFrom(msg.sender, address(this), d);

        seized = (d * (100 + BONUS) * 1e18) / (100 * pricePerGram());
        if (seized > collateral[user]) seized = collateral[user];

        collateral[user] -= seized;
        debt[user] = 0;
        vib.transfer(msg.sender, seized);
        emit Liquidated(user, msg.sender, d, seized);
    }

    function position(address who) external view returns (uint256 grams, uint256 owed, uint256 value, uint256 ratio) {
        grams = collateral[who];
        owed = debt[who];
        value = valueOf(grams);
        ratio = ltv(who);
    }
}
