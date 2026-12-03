import { API_DEFAULT_LEVEL_GROUPS } from "../../api/defaultLevels"
import { LEVEL_COUNTS } from "../../routes/paths"
import { SERVICE_API_URL } from "../../app/settings"
import type { TilemapGroup } from "../../phaser/tilemaps"
import { paths } from "../../routes"

/**
 * The path to the level with the given id in the given group, if there is
 * one. Custom levels (which have no group) have no neighbouring levels.
 */
export function getLevelPath(id: number, tilemapGroup?: TilemapGroup) {
  if (!tilemapGroup || id < 1 || id > LEVEL_COUNTS[tilemapGroup]) {
    return undefined
  }
  return paths[tilemapGroup].level(id)
}

/**
 * The path to the level after the given one, skipping levels locked for the
 * student's class, if there is one.
 */
export function getNextLevelPath(
  id: number,
  tilemapGroup?: TilemapGroup,
  lockedIds: number[] = [],
) {
  let nextId = id + 1
  while (lockedIds.includes(nextId)) nextId++
  return getLevelPath(nextId, tilemapGroup)
}

/**
 * The path to the legacy level selection page to exit to. Custom levels (which
 * have no group) exit to Rapid Router's level selection page.
 */
export function getLevelsPath(tilemapGroup?: TilemapGroup) {
  return paths[tilemapGroup ?? "rapidRouter"].levels
}

/**
 * The default levels that logged-out users can play: those up to `upTo`, plus
 * those in `also`. Every other default level needs a login.
 */
const LOGGED_OUT_LEVELS: Record<
  TilemapGroup,
  { upTo: number; also: number[] }
> = {
  rapidRouter: { upTo: 19, also: [29, 33, 44, 51, 61, 68] },
  pythonDen: { upTo: 26, also: [41] },
}

/** Whether the default level with the given id needs a login to play. */
export function isLoginRequired(id: number, tilemapGroup: TilemapGroup) {
  const { upTo, also } = LOGGED_OUT_LEVELS[tilemapGroup]
  return id > upTo && !also.includes(id)
}

/**
 * Where to send a logged-out user who opens a level that needs a login. The
 * API adds a message asking them to register (shown in the banner under the
 * site's header) and redirects to the group's level selection page. This must
 * be navigated to, not fetched.
 */
export function getLoginRequiredPath(tilemapGroup: TilemapGroup) {
  const group = API_DEFAULT_LEVEL_GROUPS[tilemapGroup]
  return `${SERVICE_API_URL}/login-required/?group=${group}`
}
