import { useEffect, useRef, useState } from "react"

import {
  type ExportedOrthogonalTilemap,
  type TilemapGroup,
  importOrthogonal,
} from "../../phaser/tilemaps"
import { type LevelResult, LevelSimulator } from "../../phaser"
import { type LevelScoring, type Score, scoreRun } from "./scoring"
import { useBlocklyWorkspaceContext, useGameCommands } from "../../app/hooks"
import { API_DEFAULT_LEVEL_GROUPS } from "../../api/defaultLevels"
import { MOVING_COMMANDS } from "../../phaser/LevelSimulator"
import { getTilemap } from "../../phaser/tilemaps/load"
import { useCreateLevelMetricsMutation } from "../../api/levelMetrics"
import { useRetrieveSessionQuery } from "../../api/session"

export type ScoredLevel = { id: number; tilemapGroup?: TilemapGroup } & {
  tilemap?: ExportedOrthogonalTilemap
} & LevelScoring

/**
 * Whether a result counts as an attempt at the level: any run of the program,
 * except one that couldn't be run at all.
 */
function isAttempt(levelResult: LevelResult) {
  return levelResult.success || levelResult.reason !== "program_error"
}

/**
 * Scores each successful run (from the commands in the redux state and the
 * program's blocks) and, for students and independent learners, submits
 * every attempt - a failed run scores 0.
 *
 * @returns The score of the current result, once worked out (undefined for a
 * failed run).
 */
export function useRunScore(level: ScoredLevel, levelResult?: LevelResult) {
  const gameCommands = useGameCommands()
  const blocklyWorkspaceContext = useBlocklyWorkspaceContext()
  const { data: session } = useRetrieveSessionQuery()
  const [createLevelMetrics] = useCreateLevelMetricsMutation()
  // Wrapped, since the shortest route itself can be undefined (unreachable).
  const [shortestRoute, setShortestRoute] = useState<{ length?: number }>()
  const [scored, setScored] = useState<{ result: LevelResult; score: Score }>()
  // When the current attempt started: when the level was opened or the last
  // attempt was submitted.
  const attemptStartRef = useRef<number>(undefined)
  const handledResultRef = useRef<LevelResult>(undefined)

  useEffect(() => {
    attemptStartRef.current = Date.now()
  }, [])

  // Work out the shortest route through the level once.
  const { id, tilemapGroup, tilemap } = level
  useEffect(() => {
    let cancelled = false
    const resolvedTilemap = tilemap
      ? Promise.resolve(importOrthogonal(tilemap))
      : tilemapGroup
        ? getTilemap(id, tilemapGroup)
        : Promise.resolve(undefined)
    void resolvedTilemap.then(resolved => {
      if (cancelled || !resolved) return
      setShortestRoute({
        length: new LevelSimulator(resolved).shortestRouteLength(),
      })
    })
    return () => {
      cancelled = true
    }
  }, [id, tilemapGroup, tilemap])

  // Score and submit each new result once.
  useEffect(() => {
    if (!levelResult || handledResultRef.current === levelResult) return
    if (!shortestRoute) return // Still working it out.
    handledResultRef.current = levelResult

    let score: Score | undefined
    if (levelResult.success) {
      score = scoreRun({
        level,
        travelled: gameCommands.filter(command =>
          MOVING_COMMANDS.includes(command),
        ).length,
        shortestRouteLength: shortestRoute.length,
        blocksUsed:
          blocklyWorkspaceContext?.ref.current?.countActiveBlocks() ?? 0,
      })
      setScored({ result: levelResult, score })
    }

    // Only students' attempts are recorded (school students and independent
    // learners).
    const userType = session?.user?.type
    if (
      (userType === "student" || userType === "indy") &&
      isAttempt(levelResult)
    ) {
      const now = Date.now()
      const timeSpent = Math.floor(
        (now - (attemptStartRef.current ?? now)) / 1000,
      )
      attemptStartRef.current = now
      // Any error the user needs to know about is shown by
      // `apiStatusMiddleware`.
      void createLevelMetrics({
        ...(level.tilemapGroup
          ? {
              group: API_DEFAULT_LEVEL_GROUPS[level.tilemapGroup],
              number: level.id,
            }
          : { custom_level: level.id }),
        score: score?.total ?? 0,
        time_spent: timeSpent,
      })
    }
  }, [
    levelResult,
    shortestRoute,
    level,
    gameCommands,
    blocklyWorkspaceContext,
    session,
    createLevelMetrics,
  ])

  return scored?.result === levelResult ? scored?.score : undefined
}
