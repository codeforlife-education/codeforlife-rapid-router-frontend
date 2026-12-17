/**
 * Converts between the level editor's state (its modals' values and the
 * tilemap Phaser exports) and a custom level as the API stores it.
 */

import {
  ALL_DELETABLE_BLOCKS,
  type BlockToolboxEntry,
  type DeletableBlockType,
} from "../../blockly/blocks"
import { CHARACTER_OPTIONS, type Character } from "./characters"
import type { CustomLevel, SaveCustomLevelData } from "../../api/level"
import type { BlockCount } from "./BlockListItem"
import type { Code } from "./CodeModal"
import type { Description } from "./DescriptionModal"
import type { ExportedOrthogonalTilemap } from "../../phaser/tilemaps"

/** Everything the editor's modals set, as opposed to the map itself. */
export type EditorSettings = {
  code: Code
  description: Description
  character: Character
}

const LANGUAGE_TO_MODE = {
  Blockly: "blockly",
  "Blockly with Python view": "blocklyAndPython",
  Python: "python",
} as const satisfies Record<Code["language"], CustomLevel["mode"]>

const MODE_TO_LANGUAGE = Object.fromEntries(
  Object.entries(LANGUAGE_TO_MODE).map(([language, mode]) => [mode, language]),
) as Record<CustomLevel["mode"], Code["language"]>

/** The editor's range for the maximum number of steps. */
export const MIN_MAX_MOVES = 1
export const MAX_MAX_MOVES = 100

/** A new level's settings: every block allowed, with no limit. */
export const DEFAULT_SETTINGS: EditorSettings = {
  code: {
    language: "Blockly",
    maxMoves: 50,
    blocks: ALL_DELETABLE_BLOCKS.reduce(
      (blocks, { type }) => ({
        ...blocks,
        [type]: { count: "infinite", enabled: true },
      }),
      {} as Code["blocks"],
    ),
  },
  description: { name: "", subtitle: "", description: "", hint: "" },
  character: "van",
}

/**
 * The legacy editor's rules for which characters a level's texts may contain,
 * as the API checks them (see the API's `api_spa_custom_levels.py`). The
 * description and hint may also have line breaks.
 */
export const TEXT_RULES = {
  name: {
    pattern: /^[\p{L}\p{M}\p{N}_ ]*$/u,
    allowed: "letters, numbers and spaces",
    maxLength: 100,
  },
  subtitle: {
    pattern: /^[\p{L}\p{M}\p{N}_.?!', ]*$/u,
    allowed: "letters, numbers, spaces and . ? ! ' ,",
    maxLength: 100,
  },
  description: {
    pattern: /^[\p{L}\p{M}\p{N}_.?!', \n]*$/u,
    allowed: "letters, numbers, spaces, line breaks and . ? ! ' ,",
    maxLength: 10000,
  },
  hint: {
    pattern: /^[\p{L}\p{M}\p{N}_.?!', \n]*$/u,
    allowed: "letters, numbers, spaces, line breaks and . ? ! ' ,",
    maxLength: 10000,
  },
} as const satisfies Record<
  keyof Description,
  { pattern: RegExp; allowed: string; maxLength: number }
>

/** What's wrong with one of the description's texts, if anything. */
export function getTextError(field: keyof Description, value: string) {
  const { pattern, allowed, maxLength } = TEXT_RULES[field]
  if (field === "name" && !value.trim()) return "Give your level a name."
  if (value.length > maxLength)
    return `Can be at most ${maxLength} characters long.`
  if (!pattern.test(value)) return `Can only contain ${allowed}.`
  return undefined
}

/** The level to save, from the editor's settings and Phaser's tilemap. */
export function toSaveData(
  { code, description, character }: EditorSettings,
  tilemap: ExportedOrthogonalTilemap,
): SaveCustomLevelData {
  const blocks = Object.entries(code.blocks) as Array<
    [DeletableBlockType, Code["blocks"][DeletableBlockType]]
  >

  return {
    name: description.name.trim(),
    subtitle: description.subtitle.trim(),
    description: description.description.trim(),
    hint: description.hint.trim(),
    mode: LANGUAGE_TO_MODE[code.language],
    blockly_toolbox_block_types: blocks
      .filter(([, { enabled }]) => enabled)
      .map(
        ([type, { count }]): BlockToolboxEntry =>
          count === "infinite" ? type : [type, count],
      ),
    max_fuel: code.maxMoves,
    tilemap: {
      ...tilemap,
      // The character chosen in the character modal. Phaser's editor scene
      // doesn't know about it.
      properties: [
        tilemap.properties[0],
        {
          ...tilemap.properties[1],
          value:
            character.toUpperCase() as (typeof tilemap.properties)[1]["value"],
        },
      ],
    } as ExportedOrthogonalTilemap,
  }
}

/** The editor's settings for a level loaded from the API. */
export function fromCustomLevel(level: CustomLevel): EditorSettings {
  // Every block the editor offers starts off disallowed. Legacy levels can
  // also allow blocks the editor doesn't list (e.g. "if"), which are kept.
  const blocks = ALL_DELETABLE_BLOCKS.reduce(
    (blocks, { type }) => ({
      ...blocks,
      [type]: { count: "infinite", enabled: false },
    }),
    {} as Code["blocks"],
  )
  for (const entry of level.blockly_toolbox_block_types) {
    // (`Array.isArray` can't narrow a readonly tuple.)
    const [type, count]: [string, BlockCount] =
      typeof entry === "string" ? [entry, "infinite"] : [entry[0], entry[1]]
    blocks[type as DeletableBlockType] = { count, enabled: true }
  }

  const character = String(
    level.tilemap.properties[1]?.value ?? "",
  ).toLowerCase()

  return {
    code: {
      language: MODE_TO_LANGUAGE[level.mode],
      // Legacy levels can have any maximum: keep it within the editor's range,
      // so the level can be saved again.
      maxMoves: Math.min(
        MAX_MAX_MOVES,
        Math.max(MIN_MAX_MOVES, level.max_fuel),
      ),
      blocks,
    },
    description: {
      name: level.name,
      subtitle: level.subtitle,
      description: level.description,
      hint: level.hint,
    },
    character: CHARACTER_OPTIONS.some(({ value }) => value === character)
      ? (character as Character)
      : DEFAULT_SETTINGS.character,
  }
}
