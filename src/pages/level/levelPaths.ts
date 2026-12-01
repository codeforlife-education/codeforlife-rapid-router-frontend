import { LEVEL_COUNTS } from "../../routes/paths"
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
 * The path to the legacy level selection page to exit to. Custom levels (which
 * have no group) exit to Rapid Router's level selection page, like legacy.
 */
export function getLevelsPath(tilemapGroup?: TilemapGroup) {
  return paths[tilemapGroup ?? "rapidRouter"].levels
}
