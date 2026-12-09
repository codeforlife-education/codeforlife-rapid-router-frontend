import type { Level } from "../../api/level"

// Each script is bundled as its own chunk, fetched only when needed.
const SCRIPT_LOADERS = import.meta.glob<string>("./*/level*.*", {
  query: "?raw",
  import: "default",
})

export async function loadScript(editor: "python", levelId: Level["id"]) {
  const fileExtension = {
    python: "py",
  }[editor]

  const path = `./${editor}/level${levelId}.${fileExtension}`
  const load = SCRIPT_LOADERS[path]
  if (!load) throw new Error(`No solution script at ${path}.`)
  return load()
}
