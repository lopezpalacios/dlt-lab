// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @notice Answers live on chain, one transaction per question, signed by the
///         player's own key. The contract holds choices, not correctness. The
///         answer key stays off chain so the room cannot read it from state.
contract LabQuiz {
    mapping(address => mapping(uint8 => uint8)) public choice; // qid => pick + 1
    mapping(address => uint8) public answered;

    event Answered(address indexed player, uint8 indexed qid, uint8 pick);

    function submit(uint8 qid, uint8 pick) external {
        require(qid < 32, "qid");
        require(pick < 8, "pick");
        require(choice[msg.sender][qid] == 0, "already answered");
        choice[msg.sender][qid] = pick + 1;
        answered[msg.sender] += 1;
        emit Answered(msg.sender, qid, pick);
    }

    function answerFor(address who, uint8 qid) external view returns (uint8) {
        return choice[who][qid];
    }
}
