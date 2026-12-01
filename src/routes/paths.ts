/**
 * The SPA's URLs.
 *
 * These deliberately match the legacy Django app's URLs (with trailing
 * slashes) so that, from a user's point of view, no URL changes when the SPA
 * replaces the legacy game. The `codeforlife/utils/router` `path()` helper is
 * not used because it strips trailing slashes.
 *
 * Paths marked "legacy" are served by the legacy Django app, not the SPA, so
 * they must be navigated to with a full page load (see `navigateToLegacy`).
 */

import type { TilemapGroup } from "../phaser/tilemaps"

const RAPID_ROUTER = "/rapidrouter"
const PYTHON_DEN = "/pythonden"

/** The number of default levels in each tilemap group. */
export const LEVEL_COUNTS: Record<TilemapGroup, number> = {
  rapidRouter: 79,
  pythonDen: 49,
}

const paths = {
  rapidRouter: {
    /** Legacy: the Rapid Router level selection page. */
    levels: `${RAPID_ROUTER}/`,
    /** A default level, e.g. `/rapidrouter/5/`. */
    level: (id: number | string) => `${RAPID_ROUTER}/${id}/`,
    /** A custom (user-created) level, e.g. `/rapidrouter/custom/123/`. */
    custom: (id: number | string) => `${RAPID_ROUTER}/custom/${id}/`,
    /** The level editor, optionally with a custom level loaded into it. */
    levelEditor: (id?: number | string) =>
      `${RAPID_ROUTER}/level_editor/${id === undefined ? "" : `${id}/`}`,
  },
  pythonDen: {
    /** Legacy: the Python Den level selection page. */
    levels: `${PYTHON_DEN}/`,
    /** A default level, e.g. `/pythonden/5/`. */
    level: (id: number | string) => `${PYTHON_DEN}/${id}/`,
  },
} as const

/** React Router route patterns for the paths above. */
export const patterns = {
  rapidRouter: {
    custom: paths.rapidRouter.custom(":id"),
    levelEditor: paths.rapidRouter.levelEditor(),
    levelEditorWithId: paths.rapidRouter.levelEditor(":id"),
  },
} as const

/**
 * Navigate to a page served by the legacy Django app. A full page load is
 * required because the page isn't one of the SPA's routes.
 */
export function navigateToLegacy(path: string) {
  window.location.assign(path)
}

export default paths
