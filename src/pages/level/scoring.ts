/**
 * The scoring algorithm, ported warts and all so that scores, and so teachers'
 * dashboards and the scoreboard, stay the same.
 */

import type { TilemapGroup } from "../../phaser/tilemaps"

/** A level's scoring settings. */
export type LevelScoring = {
  /** How many blocks each model solution uses. The closest one counts. */
  modelSolution?: number[]
  disableRouteScore?: boolean
  disableAlgorithmScore?: boolean
}

/** How the run went, for the message shown with the score. */
export type Performance =
  | "pathLonger"
  | "algorithmLonger"
  | "algorithmShorter"
  | "scorePerfect"

export type Score = {
  route: { score: number; maxScore: number }
  algorithm: { score: number; maxScore: number }
  total: number
  maxScore: number
  performance?: Performance
}

export const PERFORMANCE_MESSAGES: Record<Performance, string> = {
  pathLonger: "Try finding a shorter route to the destination.",
  algorithmLonger: "Try creating a simpler program.",
  algorithmShorter:
    "That solution isn't quite right. Read the level instructions or click Help.",
  scorePerfect: "Congratulations! You've aced it.",
}

/**
 * The most each part of the score can be. The route score is out of 20 for
 * Rapid Router's first 12 levels, which are too simple for an algorithm score,
 * and out of 10 otherwise.
 */
export function getMaxScores(
  level: { id: number; tilemapGroup?: TilemapGroup } & LevelScoring,
) {
  const tooSimpleForAlgorithmScore =
    level.tilemapGroup === "rapidRouter" && level.id < 13
  return {
    route: level.disableRouteScore ? 0 : tooSimpleForAlgorithmScore ? 20 : 10,
    algorithm: level.disableAlgorithmScore ? 0 : 10,
  }
}

/**
 * Scores a successful run.
 * @param travelled How many tiles the character moved.
 * @param shortestRouteLength The number of tiles (including the start) on
 * the shortest route through every destination (see
 * `LevelSimulator.shortestRouteLength`).
 * @param blocksUsed How many blocks the program uses (see
 * `countActiveBlocks`).
 */
export function scoreRun({
  level,
  travelled,
  shortestRouteLength,
  blocksUsed,
}: {
  level: { id: number; tilemapGroup?: TilemapGroup } & LevelScoring
  travelled: number
  shortestRouteLength?: number
  blocksUsed: number
}): Score {
  const maxScores = getMaxScores(level)

  // One point off for each tile driven beyond the shortest route. The 2 are
  // the start tile and the tile the character starts facing (it's already
  // there).
  let routeScore = 0
  if (!level.disableRouteScore && shortestRouteLength !== undefined) {
    routeScore = Math.max(
      0,
      maxScores.route - (travelled + 2 - shortestRouteLength),
    )
  }

  // Compared with the closest model solution's block count. Using more blocks
  // loses points; using fewer than the model solution scores "too short".
  let algorithmScore = 0
  let rawAlgorithmScore: number | undefined
  if (!level.disableAlgorithmScore) {
    rawAlgorithmScore = 0
    let difference = maxScores.algorithm
    for (const solution of level.modelSolution ?? []) {
      const currentDifference = blocksUsed - solution
      if (Math.abs(currentDifference) < difference) {
        difference = Math.abs(currentDifference)
        rawAlgorithmScore = maxScores.algorithm - currentDifference
      }
    }

    algorithmScore = Math.max(0, rawAlgorithmScore)
    if (rawAlgorithmScore >= 2 * maxScores.algorithm) algorithmScore = 0
    else if (rawAlgorithmScore > maxScores.algorithm)
      algorithmScore =
        maxScores.algorithm - (rawAlgorithmScore % maxScores.algorithm)
    algorithmScore = Math.max(0, algorithmScore)
  }

  const total = routeScore + algorithmScore
  const maxScore = maxScores.route + maxScores.algorithm

  let performance: Performance | undefined
  if (routeScore < maxScores.route) performance = "pathLonger"
  else if (
    rawAlgorithmScore !== undefined &&
    rawAlgorithmScore > maxScores.algorithm
  )
    performance = "algorithmShorter"
  else if (
    rawAlgorithmScore !== undefined &&
    rawAlgorithmScore < maxScores.algorithm
  )
    performance = "algorithmLonger"
  else if (total === maxScore) performance = "scorePerfect"

  return {
    route: { score: routeScore, maxScore: maxScores.route },
    algorithm: { score: algorithmScore, maxScore: maxScores.algorithm },
    total,
    maxScore,
    performance,
  }
}
