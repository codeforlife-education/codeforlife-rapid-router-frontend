import type * as Blockly from "blockly/core"

import { PROCEDURES_DEFINE_BLOCK_TYPE } from "./blocks/defaults"

/**
 * Counts the blocks in the student's program for the algorithm score: the
 * blocks under the start block, plus each procedure definition and its body.
 *
 * Ported warts and all, so scores match legacy's, except that blocks after a
 * "sound horn" block are counted (legacy forgot to follow its next
 * connection, which was a bug):
 * - a comparison only counts its first operand;
 * - a number or "get variable" block counts twice;
 * - a "set variable" or "change variable" block doesn't count its value.
 *
 * TODO: fix these three counting bugs. They are kept for now because the
 *  levels' `modelSolution` block counts were worked out with them, so every
 *  level whose solution uses comparisons, numbers or variables will need its
 *  `modelSolution` recalculated at the same time.
 */
export function countActiveBlocks(
  workspace: Blockly.Workspace,
  startBlock: Blockly.Block,
): number {
  let n = count(startBlock.getNextBlock())
  for (const block of workspace.getTopBlocks(false)) {
    // 1 includes the procedure definition block itself.
    if (block.type === PROCEDURES_DEFINE_BLOCK_TYPE)
      n += 1 + count(block.getInputTargetBlock("STACK"))
  }
  return n
}

function count(block: Blockly.Block | null): number {
  if (!block) return 0

  let n = 1
  switch (block.type) {
    case "controls_whileUntil":
    case "repeat_while":
    case "repeat_until":
      n += count(block.getInputTargetBlock("BOOL"))
      n += count(block.getInputTargetBlock("DO"))
      n += count(block.getNextBlock())
      break
    case "controls_repeat":
      n += count(block.getInputTargetBlock("DO"))
      n += count(block.getNextBlock())
      break
    case "controls_if":
      // Each condition and branch, including the "else" branch.
      for (const input of block.inputList) {
        if (
          input.name.startsWith("IF") ||
          input.name.startsWith("DO") ||
          input.name === "ELSE"
        )
          n += count(input.connection?.targetBlock() ?? null)
      }
      n += count(block.getNextBlock())
      break
    case "procedures_callnoreturn":
    case "move_forwards":
    case "turn_left":
    case "turn_right":
    case "turn_around":
    case "wait":
    case "deliver":
    case "sound_horn":
    case "variables_set":
    case "math_change":
      n += count(block.getNextBlock())
      break
    case "logic_negate":
      n += count(block.getInputTargetBlock("BOOL"))
      break
    case "logic_compare":
      n += count(block.getInputTargetBlock("A"))
      break
    case "variables_get":
    case "math_number":
      n++
      break
  }
  return n
}
