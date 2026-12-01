/**
 * Where the SPA's own static files (bundled assets, Pyodide, Blockly media)
 * are served from.
 *
 * In production, App Engine's dispatch rules only route `/rapidrouter/*` and
 * `/pythonden/*` to the SPA's service - everything else goes to the legacy
 * Django app. So the SPA's files must live under one of those prefixes, and
 * `_spa` keeps them clear of the legacy app's own `/rapidrouter/...` URLs.
 *
 * This file is also imported by vite.config.ts, so it must not import anything.
 */

/** The directory (relative to the build's output root). */
export const STATIC_DIR = "rapidrouter/_spa"

/** The URL path prefix, with leading and trailing slashes. */
export const STATIC_URL = `/${STATIC_DIR}/`
