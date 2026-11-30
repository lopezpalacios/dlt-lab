// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {LabQuiz} from "../src/LabQuiz.sol";

contract LabQuizTest {
    LabQuiz quiz;
    address alice = address(0xA11CE);

    function setUp() public {
        quiz = new LabQuiz();
    }

    function test_answer_is_recorded_for_the_sender() public {
        vm.prank(alice);
        quiz.submit(0, 2);
        require(quiz.answerFor(alice, 0) == 3, "pick stored with offset");
        require(quiz.answered(alice) == 1, "counted");
    }

    function test_cannot_answer_the_same_question_twice() public {
        vm.startPrank(alice);
        quiz.submit(3, 1);
        bool refused = false;
        try quiz.submit(3, 4) {
            refused = false;
        } catch {
            refused = true;
        }
        vm.stopPrank();
        require(refused, "second answer must revert");
    }

    function test_answers_are_per_wallet() public {
        vm.prank(alice);
        quiz.submit(0, 1);
        require(quiz.answerFor(address(0xB0B), 0) == 0, "bob has no answer");
    }

    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
}

interface Vm {
    function prank(address sender) external;
    function startPrank(address sender) external;
    function stopPrank() external;
}
