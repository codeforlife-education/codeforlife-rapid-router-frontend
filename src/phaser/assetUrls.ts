/**
 * The URLs of a folder's asset files, keyed by their path relative to the
 * module that listed them (e.g. `"./tree/oak.svg"`). Make with:
 *
 * ```ts
 * import.meta.glob<string>("./**\/*.svg", {
 *   eager: true,
 *   query: "?url",
 *   import: "default",
 * })
 * ```
 *
 * Vite only bundles the assets it can find while building: URLs worked out at
 * runtime (e.g. `new URL(path, import.meta.url)` with a variable `path`) point
 * at files missing from the production build. Globbing makes Vite bundle every
 * matching file and gives each one's URL in the build.
 */
export type AssetUrls = Record<string, string>

/** The URL of an asset, by its path relative to the module that listed it. */
export function getAssetUrl(urls: AssetUrls, path: string) {
  const url = urls[path]
  if (url === undefined) {
    throw new Error(`Asset not found: ${path} (is it in the glob's folder?)`)
  }
  return url
}
