import type { TilemapGroup } from "../phaser/tilemaps"
import api from "."
import { useRetrieveSessionQuery } from "./session"

export const API_DEFAULT_LEVEL_GROUPS: Record<TilemapGroup, string> = {
  rapidRouter: "rapid_router",
  pythonDen: "python_den",
}

export type RetrieveDefaultLevelLocksResult = { locked: number[] }
export type RetrieveDefaultLevelLocksArg = TilemapGroup

const defaultLevelsApi = api.injectEndpoints({
  endpoints: build => ({
    retrieveDefaultLevelLocks: build.query<
      RetrieveDefaultLevelLocksResult,
      RetrieveDefaultLevelLocksArg
    >({
      query: tilemapGroup => ({
        url: "default-levels/locks/",
        method: "GET",
        params: { group: API_DEFAULT_LEVEL_GROUPS[tilemapGroup] },
      }),
    }),
  }),
})

export default defaultLevelsApi
export const { useRetrieveDefaultLevelLocksQuery } = defaultLevelsApi

/**
 * The ids of the default levels in the group that the logged-in student's
 * teacher has locked for their class, or undefined while still loading.
 *
 * Empty for anyone but a student, and for custom levels (which have no
 * group). If the session can't be fetched, the user is treated as logged out,
 * so it's empty too. Null if a student's locks can't be fetched: any level
 * could be locked, so callers must not let them play one.
 */
export function useLockedLevelIds(
  tilemapGroup?: TilemapGroup,
): number[] | null | undefined {
  const session = useRetrieveSessionQuery()
  const isStudent = session.data?.user?.type === "student"
  const locks = useRetrieveDefaultLevelLocksQuery(
    tilemapGroup ?? "rapidRouter",
    { skip: !tilemapGroup || !isStudent },
  )

  if (!tilemapGroup) return []
  if (!session.data) return session.isError ? [] : undefined
  if (!isStudent) return []
  if (locks.data) return locks.data.locked
  return locks.isError ? null : undefined
}
