// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @notice ERC-20 with internal mint/burn. Used for LP shares.
contract ERC20Lite {
    string public name;
    string public symbol;
    uint8 public constant decimals = 18;
    uint256 public totalSupply;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    constructor(string memory n, string memory s) {
        name = n;
        symbol = s;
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

    function _move(address from, address to, uint256 value) internal {
        require(to != address(0), "zero recipient");
        require(balanceOf[from] >= value, "balance");
        unchecked {
            balanceOf[from] -= value;
            balanceOf[to] += value;
        }
        emit Transfer(from, to, value);
    }

    function _mint(address to, uint256 value) internal {
        totalSupply += value;
        balanceOf[to] += value;
        emit Transfer(address(0), to, value);
    }

    function _burn(address from, uint256 value) internal {
        require(balanceOf[from] >= value, "balance");
        unchecked {
            totalSupply -= value;
            balanceOf[from] -= value;
        }
        emit Transfer(from, address(0), value);
    }
}

interface IERC20 {
    function transfer(address, uint256) external returns (bool);
    function transferFrom(address, address, uint256) external returns (bool);
    function balanceOf(address) external view returns (uint256);
    function decimals() external view returns (uint8);
}

/**
 * A pool. Two tokens, one constant product, one LP share token.
 *
 * x * y = k, with a 0.30% fee that stays in the reserves and accrues to LPs.
 * This is Uniswap V2's arithmetic, minus the flash swaps and the oracle.
 */
contract Pool is ERC20Lite {
    address public immutable token0;
    address public immutable token1;
    address public immutable factory;

    uint256 public reserve0;
    uint256 public reserve1;

    event Mint(address indexed provider, uint256 amount0, uint256 amount1, uint256 liquidity);
    event Burn(address indexed provider, uint256 amount0, uint256 amount1, uint256 liquidity);
    event Swap(address indexed trader, address indexed tokenIn, uint256 amountIn, uint256 amountOut);

    constructor(address a, address b) ERC20Lite("Lab LP", "LP") {
        require(a != address(0) && b != address(0) && a != b, "bad tokens");
        (token0, token1) = a < b ? (a, b) : (b, a);
        factory = msg.sender;
    }

    // ------------------------------------------------------------------ math

    /// @notice Output for a given input, after the 0.30% fee. Pure x*y=k.
    function getAmountOut(uint256 amountIn, uint256 reserveIn, uint256 reserveOut)
        public
        pure
        returns (uint256)
    {
        require(amountIn > 0 && reserveIn > 0 && reserveOut > 0, "empty");
        uint256 inWithFee = amountIn * 997;
        return (inWithFee * reserveOut) / (reserveIn * 1000 + inWithFee);
    }

    /// @notice How many token1 you need for a given amount of token0.
    function quote(uint256 amount0, uint256 r0, uint256 r1) public pure returns (uint256) {
        require(r0 > 0, "empty");
        return (amount0 * r1) / r0;
    }

    /// @notice The price of token0 in token1, scaled by 1e18.
    function price0() external view returns (uint256) {
        if (reserve0 == 0) return 0;
        return (reserve1 * 1e18) / reserve0;
    }

    function price1() external view returns (uint256) {
        if (reserve1 == 0) return 0;
        return (reserve0 * 1e18) / reserve1;
    }

    function sync() public {
        reserve0 = IERC20(token0).balanceOf(address(this));
        reserve1 = IERC20(token1).balanceOf(address(this));
    }

    // ------------------------------------------------------------- liquidity

    function addLiquidity(uint256 amount0Desired, uint256 amount1Desired)
        external
        returns (uint256 liquidity)
    {
        require(amount0Desired > 0 && amount1Desired > 0, "zero");

        if (totalSupply == 0) {
            liquidity = _sqrt(amount0Desired * amount1Desired);
            require(liquidity > 1000, "too small");
            liquidity -= 1000;
            _mint(address(0x000000000000000000000000000000000000dEaD), 1000); // locked forever
            _mint(msg.sender, liquidity);
            IERC20(token0).transferFrom(msg.sender, address(this), amount0Desired);
            IERC20(token1).transferFrom(msg.sender, address(this), amount1Desired);
            sync();
            emit Mint(msg.sender, amount0Desired, amount1Desired, liquidity);
            return liquidity;
        }

        uint256 amount1Optimal = (amount0Desired * reserve1) / reserve0;
        uint256 amount0Optimal = amount0Desired;

        if (amount1Optimal > amount1Desired) {
            amount1Optimal = amount1Desired;
            amount0Optimal = (amount1Desired * reserve0) / reserve1;
        }

        liquidity = _min((amount0Optimal * totalSupply) / reserve0, (amount1Optimal * totalSupply) / reserve1);
        require(liquidity > 0, "insufficient liquidity");

        IERC20(token0).transferFrom(msg.sender, address(this), amount0Optimal);
        IERC20(token1).transferFrom(msg.sender, address(this), amount1Optimal);
        _mint(msg.sender, liquidity);
        sync();
        emit Mint(msg.sender, amount0Optimal, amount1Optimal, liquidity);
    }

    function removeLiquidity(uint256 lpAmount) external returns (uint256 amount0, uint256 amount1) {
        require(lpAmount > 0, "zero");
        amount0 = (lpAmount * reserve0) / totalSupply;
        amount1 = (lpAmount * reserve1) / totalSupply;
        require(amount0 > 0 && amount1 > 0, "too small");
        _burn(msg.sender, lpAmount);
        IERC20(token0).transfer(msg.sender, amount0);
        IERC20(token1).transfer(msg.sender, amount1);
        sync();
        emit Burn(msg.sender, amount0, amount1, lpAmount);
    }

    // ------------------------------------------------------------------ swap

    /// @notice Trade tokenIn for the other token. minOut guards slippage.
    function swap(address tokenIn, uint256 amountIn, uint256 minOut) external returns (uint256 amountOut) {
        require(tokenIn == token0 || tokenIn == token1, "bad token");
        require(amountIn > 0, "zero");
        bool zeroForOne = tokenIn == token0;

        uint256 reserveIn = zeroForOne ? reserve0 : reserve1;
        uint256 reserveOut = zeroForOne ? reserve1 : reserve0;
        amountOut = getAmountOut(amountIn, reserveIn, reserveOut);
        require(amountOut >= minOut, "slippage");
        require(amountOut < reserveOut, "insufficient depth");

        address tokenOut = zeroForOne ? token1 : token0;
        IERC20(tokenIn).transferFrom(msg.sender, address(this), amountIn);
        IERC20(tokenOut).transfer(msg.sender, amountOut);
        sync();

        emit Swap(msg.sender, tokenIn, amountIn, amountOut);
    }

    // ------------------------------------------------------------------ util

    function _sqrt(uint256 y) internal pure returns (uint256 z) {
        if (y > 3) {
            z = y;
            uint256 x = y / 2 + 1;
            while (x < z) {
                z = x;
                x = (y / x + x) / 2;
            }
        } else if (y != 0) {
            z = 1;
        }
    }

    function _min(uint256 a, uint256 b) internal pure returns (uint256) {
        return a < b ? a : b;
    }
}

/**
 * Pool factory. One pool per (token0, token1, salt).
 *
 * The salt is not cosmetic: the lab needs two markets for the same pair at
 * different prices so the room can arbitrage them into agreement.
 */
contract PoolFactory {
    mapping(bytes32 => address) public getPool;
    address[] public allPools;

    event PoolCreated(address indexed pool, address indexed token0, address indexed token1, bytes32 salt);

    function createPool(address a, address b, bytes32 salt) external returns (address pool) {
        require(a != address(0) && b != address(0) && a != b, "bad tokens");
        (address t0, address t1) = a < b ? (a, b) : (b, a);
        bytes32 key = keccak256(abi.encode(t0, t1, salt));
        require(getPool[key] == address(0), "exists");

        pool = address(new Pool(t0, t1));
        getPool[key] = pool;
        allPools.push(pool);
        emit PoolCreated(pool, t0, t1, salt);
    }

    function count() external view returns (uint256) {
        return allPools.length;
    }
}
