// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

interface IERC721Receiver {
    function onERC721Received(address, address, uint256, bytes calldata) external returns (bytes4);
}

/// @notice Minimal ERC-721. No dependencies, no surprises, readable on Etherscan.
abstract contract ERC721Lite {
    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Approval(address indexed owner, address indexed spender, uint256 indexed tokenId);
    event ApprovalForAll(address indexed owner, address indexed operator, bool approved);

    mapping(uint256 => address) internal _owners;
    mapping(address => uint256) internal _balances;
    mapping(uint256 => address) internal _tokenApprovals;
    mapping(address => mapping(address => bool)) internal _operatorApprovals;

    function balanceOf(address a) public view returns (uint256) {
        return _balances[a];
    }

    function ownerOf(uint256 id) public view returns (address) {
        address o = _owners[id];
        require(o != address(0), "no token");
        return o;
    }

    function getApproved(uint256 id) external view returns (address) {
        return _tokenApprovals[id];
    }

    function isApprovedForAll(address o, address op) external view returns (bool) {
        return _operatorApprovals[o][op];
    }

    function approve(address spender, uint256 id) external {
        address o = ownerOf(id);
        require(msg.sender == o || _operatorApprovals[o][msg.sender], "not authorized");
        _tokenApprovals[id] = spender;
        emit Approval(o, spender, id);
    }

    function setApprovalForAll(address op, bool ok) external {
        _operatorApprovals[msg.sender][op] = ok;
        emit ApprovalForAll(msg.sender, op, ok);
    }

    function transferFrom(address from, address to, uint256 id) public {
        require(from == _owners[id], "wrong owner");
        require(to != address(0), "zero recipient");
        require(
            msg.sender == from || _operatorApprovals[from][msg.sender] || msg.sender == _tokenApprovals[id],
            "not authorized"
        );
        delete _tokenApprovals[id];
        _balances[from] -= 1;
        _balances[to] += 1;
        _owners[id] = to;
        emit Transfer(from, to, id);
    }

    function safeTransferFrom(address from, address to, uint256 id) external {
        safeTransferFrom(from, to, id, "");
    }

    function safeTransferFrom(address from, address to, uint256 id, bytes memory data) public {
        transferFrom(from, to, id);
        if (to.code.length > 0) {
            require(
                IERC721Receiver(to).onERC721Received(msg.sender, from, id, data)
                    == IERC721Receiver.onERC721Received.selector,
                "unsafe recipient"
            );
        }
    }

    function supportsInterface(bytes4 id) external pure returns (bool) {
        return id == 0x01ffc9a7 || id == 0x80ac58cd || id == 0x5b5e139f;
    }

    function _mint(address to, uint256 id) internal {
        require(to != address(0), "zero recipient");
        require(_owners[id] == address(0), "already minted");
        _balances[to] += 1;
        _owners[id] = to;
        emit Transfer(address(0), to, id);
    }

    function _burn(uint256 id) internal {
        address o = ownerOf(id);
        delete _tokenApprovals[id];
        _balances[o] -= 1;
        delete _owners[id];
        emit Transfer(o, address(0), id);
    }
}
