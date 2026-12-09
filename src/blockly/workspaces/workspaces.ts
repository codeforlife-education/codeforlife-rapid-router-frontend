import * as Blockly from "blockly/core"
import { debounce } from "@mui/material"

import {
  type BlockToolboxEntry,
  type BlockType,
  CUSTOM_BLOCKS,
  START_BLOCK_TYPES,
  type StartBlockType,
  defaults,
} from "../blocks"
import { type Language, getBlocklyMessages } from "../messages"
import type { Level } from "../../api/level"
import { STATIC_URL } from "../../app/static"
import type { TilemapGroup } from "../../phaser/tilemaps"
import { getSettingsCookie } from "../../app/utils"

/**
 * The start block's default distance (in screen pixels) from the top-left
 * corner of the workspace's visible area (i.e. excluding the flyout).
 */
const START_BLOCK_OFFSET = 100

/** Moves the start block to its default position (see START_BLOCK_OFFSET). */
function moveStartBlockToDefaultPosition(
  workspace: Blockly.WorkspaceSvg,
  startBlock: Blockly.BlockSvg,
) {
  // The view's top-left corner in workspace coordinates.
  const { left, top } = workspace.getMetricsManager().getViewMetrics(true)
  const offset = START_BLOCK_OFFSET / workspace.scale
  startBlock.moveTo(new Blockly.utils.Coordinate(left + offset, top + offset))
}

/**
 * Finds the workspace's start block. It must be looked up whenever it's
 * needed (rather than kept), since it's recreated whenever the workspace is
 * reloaded (e.g. by `setBlocklyLanguage()`).
 */
function findStartBlock(workspace: Blockly.WorkspaceSvg) {
  return workspace
    .getTopBlocks(false)
    .find(block => START_BLOCK_TYPES.includes(block.type as StartBlockType))
}

/**
 * Calls `onClick` whenever the player clicks (without dragging) the start
 * block. The listener is removed along with the workspace when it's disposed.
 */
export function addStartBlockClickListener(
  workspace: Blockly.WorkspaceSvg,
  onClick: () => void,
) {
  workspace.addChangeListener(event => {
    if (
      event instanceof Blockly.Events.Click &&
      event.targetType === Blockly.Events.ClickTarget.BLOCK &&
      event.blockId !== undefined &&
      event.blockId === findStartBlock(workspace)?.id
    )
      onClick()
  })
}

/**
 * Lets the player double-click a block in the toolbox to add it to their
 * program: a block that can be stacked is appended to the end of the start
 * block's stack, and any other block (e.g. a procedure definition) is placed on
 * its own beneath it. Nothing is added if it would exceed the block's max
 * instances.
 *
 * The listener is attached to the workspace's injection div (which contains
 * the flyout), so it's removed along with it when the workspace is disposed.
 */
function enableFlyoutDoubleClick(workspace: Blockly.WorkspaceSvg) {
  workspace.getInjectionDiv().addEventListener("dblclick", event => {
    const flyoutWorkspace = workspace.getFlyout()?.getWorkspace()
    if (!flyoutWorkspace || !(event.target instanceof Element)) return

    // Every block's SVG group is tagged with the block's id. Double-clicking a
    // nested block (e.g. a condition in an "if") adds the whole outer block.
    const id = event.target.closest("[data-id]")?.getAttribute("data-id")
    const flyoutBlock = id ? flyoutWorkspace.getBlockById(id) : null
    if (!flyoutBlock) return
    const rootFlyoutBlock = flyoutBlock.getRootBlock()

    if (
      !workspace.isCapacityAvailable(
        Blockly.common.getBlockTypeCounts(rootFlyoutBlock),
      )
    )
      return

    const startBlock = findStartBlock(workspace)
    if (!startBlock) return

    // Group the events so it can be undone in one step.
    Blockly.Events.setGroup(true)
    try {
      // Copy the block's state (e.g. its fields' values and, for a procedure
      // call, which procedure it calls) rather than just its type.
      const block = Blockly.serialization.blocks.append(
        Blockly.serialization.blocks.save(rootFlyoutBlock)!,
        workspace,
      ) as Blockly.BlockSvg

      const lastConnection = startBlock.lastConnectionInStack(false)
      if (block.previousConnection && lastConnection) {
        lastConnection.connect(block.previousConnection)
      } else {
        // Place it beneath the start block's stack, out of the way.
        Blockly.renderManagement.triggerQueuedRenders(workspace)
        const { x, y } = startBlock.getRelativeToSurfaceXY()
        block.moveTo(
          new Blockly.utils.Coordinate(
            x,
            y +
              startBlock.getHeightWidth().height +
              Blockly.config.snapRadius * 2,
          ),
        )
      }
    } finally {
      Blockly.Events.setGroup(false)
    }
  })
}

/**
 * Makes the zoom controls' reset (target) button reset the zoom and move the
 * start block back to its default position, instead of Blockly's default of
 * centering the workspace's content.
 *
 * Blockly binds the button's handler when it's created and doesn't expose a
 * way to override it, so its pointer/keyboard events are intercepted in the
 * capture phase on the workspace's SVG, before they ever reach the button.
 * The SVG is removed when the workspace is disposed, taking these listeners
 * with it (unlike the injection div, which is reused by the next workspace).
 */
function overrideZoomResetControl(workspace: Blockly.WorkspaceSvg) {
  const onEvent = (event: Event) => {
    if (
      !(event.target instanceof Element) ||
      !event.target.closest(".blocklyZoomReset")
    )
      return
    if (
      event instanceof KeyboardEvent &&
      event.key !== "Enter" &&
      event.key !== " "
    )
      return

    event.stopPropagation()
    event.preventDefault()

    const startBlock = findStartBlock(workspace)

    workspace.markFocused()
    workspace.setScale(workspace.options.zoomOptions.startScale)
    if (startBlock) moveStartBlockToDefaultPosition(workspace, startBlock)
  }

  const svg = workspace.getParentSvg()
  svg.addEventListener("pointerdown", onEvent, { capture: true })
  svg.addEventListener("keydown", onEvent, { capture: true })
}

function initializeStartBlock(
  workspace: Blockly.WorkspaceSvg,
  startBlockType: StartBlockType,
) {
  let startBlock: Blockly.BlockSvg | undefined
  for (const block of workspace.getAllBlocks()) {
    const blockType = block.type as StartBlockType
    if (START_BLOCK_TYPES.includes(blockType)) {
      if (blockType === startBlockType && !startBlock) startBlock = block
      else block.dispose(false, false)
    }
  }

  if (!startBlock) {
    startBlock = workspace.newBlock(startBlockType)
    startBlock.initSvg()
    startBlock.render()
    moveStartBlockToDefaultPosition(workspace, startBlock)
  }
  if (startBlock.isDeletable()) startBlock.setDeletable(false)

  return startBlock
}

/** Gap between a flyout block and its instance-count label. */
const INSTANCE_COUNT_LABEL_GAP = 4

/**
 * Get or create the label used to show a flyout block's remaining instance
 * count. It's rendered in a foreignObject, positioned via flexbox so it's
 * vertically centred against the block without manual offset math, and
 * appended directly to the block's own SVG group so it moves and scales
 * together with the block.
 */
function getOrCreateInstanceCountLabel(svgRoot: SVGGElement) {
  const existingForeignObject = svgRoot.querySelector<SVGForeignObjectElement>(
    "foreignObject.blockly-instance-count",
  )
  const existingLabel = existingForeignObject?.querySelector("div")
  if (existingForeignObject && existingLabel)
    return { foreignObject: existingForeignObject, label: existingLabel }

  const foreignObject = Blockly.utils.dom.createSvgElement(
    Blockly.utils.Svg.FOREIGNOBJECT,
    { class: "blockly-instance-count", width: 1 },
    svgRoot,
  )
  // The foreignObject's own width is just a layout anchor; let its content
  // overflow to whatever width the label actually needs.
  foreignObject.style.overflow = "visible"
  foreignObject.style.pointerEvents = "none"

  const label = document.createElementNS(
    "http://www.w3.org/1999/xhtml",
    "div",
  ) as HTMLDivElement
  Object.assign(label.style, {
    display: "flex",
    alignItems: "center",
    height: "100%",
    width: "max-content",
    fontSize: "16px",
    fontWeight: "bold",
    whiteSpace: "nowrap",
  })
  foreignObject.appendChild(label)

  return { foreignObject, label }
}

/**
 * Measure the width a label would render at, unaffected by any scale
 * transform applied by an ancestor SVG (e.g. the flyout's workspace scale).
 */
function measureLabelWidth(label: HTMLDivElement) {
  const clone = label.cloneNode(true) as HTMLDivElement
  Object.assign(clone.style, { position: "absolute", visibility: "hidden" })
  document.body.appendChild(clone)
  const width = clone.getBoundingClientRect().width
  clone.remove()
  return width
}

/** Each flyout block's width before it's widened to fit its label. */
const naturalBlockWidths = new WeakMap<Blockly.BlockSvg, number>()

/**
 * Show a label on each flyout block that has a max instance limit,
 * showing how many more of that block can still be placed in the workspace.
 */
function updateFlyoutInstanceLabels(
  workspace: Blockly.WorkspaceSvg,
  maxInstances: Record<string, number>,
) {
  const flyout = workspace.getFlyout()
  const flyoutWorkspace = flyout?.getWorkspace()
  if (!flyout || !flyoutWorkspace) return

  let needsReflow = false

  for (const block of flyoutWorkspace.getTopBlocks(false)) {
    const max = maxInstances[block.type]
    if (max === undefined) continue

    const { foreignObject, label } = getOrCreateInstanceCountLabel(
      block.getSvgRoot(),
    )

    const remaining = Math.max(
      max - workspace.getBlocksByType(block.type, false).length,
      0,
    )
    label.textContent = `x${remaining}`
    label.style.color = block.getColour()

    let naturalWidth = naturalBlockWidths.get(block)
    if (naturalWidth === undefined) {
      naturalWidth = block.getHeightWidth().width
      naturalBlockWidths.set(block, naturalWidth)
    }

    const { height } = block.getHeightWidth()
    foreignObject.setAttribute(
      "x",
      String(naturalWidth + INSTANCE_COUNT_LABEL_GAP),
    )
    foreignObject.setAttribute("height", String(height))

    // Widen the block (used by the flyout to size itself) if the label
    // would otherwise overflow past the flyout's right edge.
    const requiredWidth =
      naturalWidth + INSTANCE_COUNT_LABEL_GAP + measureLabelWidth(label)
    if (requiredWidth > block.width) {
      block.width = requiredWidth
      needsReflow = true
    }
  }

  if (needsReflow) flyout.reflow()
}

/** Where Blockly's media is self-hosted (copied there by vite.config.ts). */
const BLOCKLY_MEDIA_PATH = `${STATIC_URL}blockly/media/`

/**
 * Blockly v13 changed the default renderer from geras to thrasos. Pin geras so
 * blocks keep their classic look, which most closely matches the legacy game.
 */
const BLOCKLY_RENDERER = "geras"

function initializeWorkspace(
  div: HTMLDivElement,
  toolboxContents: Blockly.utils.toolbox.ToolboxItemInfo[],
  maxInstances: Record<string, number>,
) {
  const workspace = Blockly.inject(div, {
    toolbox: { kind: "flyoutToolbox", contents: toolboxContents },
    media: BLOCKLY_MEDIA_PATH,
    renderer: BLOCKLY_RENDERER,
    trashcan: true,
    zoom: {
      controls: true,
      wheel: false,
      pinch: true,
      startScale: 1.0,
      maxScale: 2,
      minScale: 0.5,
      scaleSpeed: 1.5,
    },
    maxInstances,
  })

  const hasMaxInstances = Object.keys(maxInstances).length > 0
  const updateInstanceLabels = () =>
    updateFlyoutInstanceLabels(workspace, maxInstances)

  // Only levels that let the player define a procedure need the toolbox's
  // call blocks kept in sync with it; other levels never show either block.
  const hasProceduresDefineBlock = toolboxContents.some(
    item =>
      "type" in item && item.type === defaults.PROCEDURES_DEFINE_BLOCK_TYPE,
  )

  if (hasProceduresDefineBlock) {
    const update = () => {
      updateProcedureCallBlocks(workspace, toolboxContents)

      // `updateToolbox()` above recreates the flyout's blocks (rendered
      // asynchronously), wiping any instance-count labels, so they must be
      // reapplied afterwards rather than left to the separate listener
      // below, or they'd flicker: shown, then wiped once this update fires.
      if (hasMaxInstances) setTimeout(updateInstanceLabels, 0)
    }

    setTimeout(update, 0)

    const debouncedUpdate = debounce(update, 100)
    workspace.addChangeListener(event => {
      if (
        event instanceof Blockly.Events.BlockCreate ||
        event instanceof Blockly.Events.BlockDelete ||
        event instanceof Blockly.Events.BlockChange
      )
        debouncedUpdate()
    })
  } else if (hasMaxInstances) {
    // Flyout blocks are rendered asynchronously after injection.
    setTimeout(updateInstanceLabels, 0)

    workspace.addChangeListener(event => {
      if (
        event instanceof Blockly.Events.BlockCreate ||
        event instanceof Blockly.Events.BlockDelete
      )
        updateInstanceLabels()
    })
  }

  return workspace
}

/**
 * Blockly's own default name for a procedure-definition block ("do
 * something" in English). Needed explicitly in a few places because,
 * unlike other block text (which uses live `%{BKY_...}` references), it's
 * written in as plain, editable field data - so it has to be read/re-applied
 * by hand wherever it's used, instead of resolving itself automatically.
 * Falls back to the English default if the locale isn't set up yet (e.g.
 * during SSR).
 */
function getDefaultProcedureName() {
  return Blockly.Msg?.["PROCEDURES_DEFNORETURN_PROCEDURE"] ?? "do something"
}

/**
 * The toolbox's procedure-definition entry bakes its default name in (see
 * `getToolboxContents()`), so it never re-resolves itself against a newly
 * switched locale. Re-applied every time the toolbox is rebuilt (not just
 * right after a language switch), since `updateProcedureCallBlocks()` below
 * also rebuilds it independently, on its own schedule, from its own
 * (otherwise stale) closure.
 */
function withCurrentProcedureDefaultName(
  toolboxContents: Blockly.utils.toolbox.ToolboxItemInfo[],
): Blockly.utils.toolbox.ToolboxItemInfo[] {
  return toolboxContents.map(item =>
    "type" in item && item.type === defaults.PROCEDURES_DEFINE_BLOCK_TYPE
      ? {
          ...item,
          fields: { ...item.fields, NAME: getDefaultProcedureName() },
        }
      : item,
  )
}

/**
 * Refresh the toolbox's procedure call blocks to match the procedures
 * currently defined on the workspace: one correctly-named call block per
 * defined procedure, instead of Blockly's default of a single, permanently
 * blank call block. This replicates `Blockly.Procedures.flyoutCategory()`
 * (Blockly's own recommended mechanism, normally used for a dynamic toolbox
 * category) for our flat, non-categorised toolbox.
 */
function updateProcedureCallBlocks(
  workspace: Blockly.WorkspaceSvg,
  staticToolboxContents: Blockly.utils.toolbox.ToolboxItemInfo[],
) {
  const [proceduresNoReturn] = Blockly.Procedures.allProcedures(workspace)

  const callBlocks = proceduresNoReturn.map(([name, params]) => ({
    kind: "block",
    type: defaults.PROCEDURES_CALL_BLOCK_TYPE,
    extraState: { name, params },
  }))

  workspace.updateToolbox({
    kind: "flyoutToolbox",
    contents: [
      ...withCurrentProcedureDefaultName(staticToolboxContents),
      ...callBlocks,
    ],
  })
}

let DEFINED_CUSTOM_BLOCKS = false

/**
 * Set up locale and custom block definitions, and disable block selection
 * visuals. Safe to call multiple times. No-ops during SSR, since Blockly
 * only works in a browser environment.
 */
function ensureBlocklyInitialized() {
  if (typeof window === "undefined") return

  Blockly.setLocale(getBlocklyMessages(getSettingsCookie()?.language))

  // Define custom blocks.
  if (!DEFINED_CUSTOM_BLOCKS) {
    Blockly.common.defineBlocks(
      Blockly.common.createBlockDefinitionsFromJsonArray(CUSTOM_BLOCKS),
    )
    DEFINED_CUSTOM_BLOCKS = true
  }

  // Override block selection visuals to disable them.
  Blockly.BlockSvg.prototype.addSelect = () => {}
  Blockly.BlockSvg.prototype.removeSelect = () => {}
}

export function initializeBlockly(
  div: HTMLDivElement,
  startBlockType: StartBlockType,
  toolboxContents: Blockly.utils.toolbox.ToolboxItemInfo[],
  maxInstances: Record<string, number>,
) {
  ensureBlocklyInitialized()

  const workspace = initializeWorkspace(div, toolboxContents, maxInstances)
  overrideZoomResetControl(workspace)
  enableFlyoutDoubleClick(workspace)

  const startBlock = initializeStartBlock(workspace, startBlockType)

  return { workspace, startBlock }
}

/**
 * Switch Blockly's active locale and reload the given workspace (and its
 * toolbox) so every already-placed block picks up the new language's text.
 */
export function setBlocklyLanguage(
  language: Language,
  workspace: Blockly.WorkspaceSvg,
  startBlockType: StartBlockType,
  toolboxContents: Blockly.utils.toolbox.ToolboxItemInfo[],
) {
  // Both the old and new locale's default procedure names are needed to
  // migrate any already-placed block still using the old one (see below).
  const oldDefaultProcedureName = getDefaultProcedureName()

  Blockly.setLocale(getBlocklyMessages(language))

  const newDefaultProcedureName = getDefaultProcedureName()

  // Re-creates every block from its serialized state, so each one re-runs
  // its JSON `message0`/tooltip `%{BKY_...}` resolution against the new
  // locale's `Blockly.Msg` (plain field text is otherwise baked in once at
  // creation time and won't update on its own).
  const state = Blockly.serialization.workspaces.save(workspace)
  workspace.clear()
  Blockly.serialization.workspaces.load(state, workspace)

  // Any procedure-definition block still showing the old locale's default
  // name (i.e. the player hasn't renamed it) should pick up the new one too.
  for (const block of workspace.getBlocksByType(
    defaults.PROCEDURES_DEFINE_BLOCK_TYPE,
    false,
  ))
    if (block.getFieldValue("NAME") === oldDefaultProcedureName)
      block.setFieldValue(newDefaultProcedureName, "NAME")

  workspace.updateToolbox({
    kind: "flyoutToolbox",
    contents: withCurrentProcedureDefaultName(toolboxContents),
  })

  return initializeStartBlock(workspace, startBlockType)
}

function isBlockToolboxTuple(
  entry: BlockToolboxEntry,
): entry is readonly [BlockType, number] {
  return Array.isArray(entry)
}

export function getToolboxContents(
  entries: BlockToolboxEntry[],
): Blockly.utils.toolbox.ToolboxItemInfo[] {
  // Ensures the locale is set (so `Blockly.Msg` below is populated) even if
  // this runs before `initializeBlockly()`, e.g. while building context that
  // will later be passed down to a `BlocklyWorkspace`.
  ensureBlocklyInitialized()

  return entries
    .map(entry => (isBlockToolboxTuple(entry) ? entry[0] : entry))
    .filter(
      // The call block is never shown statically: it's dynamically
      // populated with one correctly-named entry per defined procedure by
      // `updateProcedureCallBlocks()`, since Blockly otherwise renders it
      // with a permanently blank name field.
      type => type !== defaults.PROCEDURES_CALL_BLOCK_TYPE,
    )
    .map(type =>
      type === defaults.PROCEDURES_DEFINE_BLOCK_TYPE
        ? {
            kind: "block",
            type,
            // Blockly renders this block with a blank name field unless a
            // default is supplied explicitly, matching what Blockly's own
            // dynamic procedure category does (see
            // `Blockly.Procedures.flyoutCategory()`). Falls back to
            // Blockly's own English default during SSR, where the locale
            // isn't set up (see `ensureBlocklyInitialized()`).
            fields: { NAME: getDefaultProcedureName() },
          }
        : { kind: "block", type },
    )
}

export function getMaxInstances(
  entries: BlockToolboxEntry[],
): Record<string, number> {
  return Object.fromEntries(entries.filter(isBlockToolboxTuple))
}

/**
 * Render a single, static (non-draggable) block for use as a preview, e.g.
 * in a list of selectable blocks. The div is resized to exactly fit the
 * rendered block, so nothing is cropped or surrounded by excess empty space.
 * @param div The div to render the block's workspace into.
 * @param blockType The type of block to render.
 * @returns The read-only workspace containing the rendered block, plus the
 * block's rendered size, so callers can lay out differently sized previews
 * consistently, e.g. to align other elements that follow them in a list.
 */
export function initializeBlockPreview(
  div: HTMLDivElement,
  blockType: BlockType,
) {
  ensureBlocklyInitialized()

  const workspace = Blockly.inject(div, {
    readOnly: true,
    media: BLOCKLY_MEDIA_PATH,
    renderer: BLOCKLY_RENDERER,
    trashcan: false,
    sounds: false,
    scrollbars: false,
    zoom: { controls: false, wheel: false },
  })

  // Remove the default grey workspace background/border so only the block
  // shows. The class's CSS sets both `fill` and `stroke`, so both must be
  // overridden via inline style to take precedence.
  const background = div.querySelector<SVGRectElement>(".blocklyMainBackground")
  if (background) {
    background.style.fill = "transparent"
    background.style.stroke = "transparent"
  }

  const block = workspace.newBlock(blockType)

  // Blockly defaults a freshly created procedure block's name to
  // `Blockly.Msg["UNNAMED_KEY"]` ("unnamed"), rather than the friendlier
  // default it uses for its own toolbox entries (see `getToolboxContents()`).
  if (blockType === defaults.PROCEDURES_DEFINE_BLOCK_TYPE)
    block.setFieldValue(getDefaultProcedureName(), "NAME")

  block.initSvg()
  block.render()

  // Resize the div to exactly fit the rendered block, instead of relying on a
  // fixed size that may crop taller blocks (e.g. ones with dropdown fields) or
  // leave excess space around shorter ones.
  const { height, width } = block.getHeightWidth()
  const size = { width: width, height: height }
  div.style.width = `${size.width}px`
  div.style.height = `${size.height}px`

  Blockly.svgResize(workspace)

  return { workspace, size }
}

export function resizeWorkspace(
  workspace: Blockly.WorkspaceSvg,
  debounceMs = 10,
) {
  return debounce(() => {
    Blockly.svgResize(workspace)
  }, debounceMs)
}

export function clearWorkspace(
  workspace: Blockly.WorkspaceSvg,
  startBlock: Blockly.BlockSvg,
) {
  const disposeBlock = (block: Blockly.BlockSvg) => block.dispose(false, false)

  // Dispose all blocks connected to the start block first.
  let block = startBlock.getNextBlock()
  if (block) disposeBlock(block)

  // Dispose any remaining blocks (e.g., unconnected blocks).
  for (block of workspace.getAllBlocks()) {
    if (block.id !== startBlock.id) disposeBlock(block)
  }
}

/**
 * Serializes everything connected to `startBlock` plus every defined
 * procedure, as a plain string, so callers can diff it against a previous
 * snapshot to detect whether the program has actually changed (added/
 * removed/reconnected/edited a block) rather than e.g. just being dragged
 * around - positions are excluded, and procedure definitions are sorted by
 * id, so neither affects the result.
 */
export function getProgramSnapshot(
  workspace: Blockly.Workspace,
  startBlock: Blockly.Block,
) {
  const procedureDefs = workspace
    .getTopBlocks(false)
    .filter(block => block.type === defaults.PROCEDURES_DEFINE_BLOCK_TYPE)
    .sort((a, b) => a.id.localeCompare(b.id))

  return JSON.stringify(
    [startBlock, ...procedureDefs].map(block =>
      Blockly.serialization.blocks.save(block, { addCoordinates: false }),
    ),
  )
}

// Each solution is bundled as its own chunk, fetched only when needed.
const SOLUTION_XML_LOADERS = import.meta.glob<string>("./*/level*.xml", {
  query: "?raw",
  import: "default",
})

const SOLUTION_XML_CACHE = new Map<string, Promise<string>>()

/** Lazily loads (and caches) a level's model solution, stored as Blockly XML
 * next to this module (see `blockly/workspaces/<group>`). */
function getSolutionXml(tilemapGroup: TilemapGroup, levelId: Level["id"]) {
  const path = `./${tilemapGroup}/level${levelId}.xml`
  let xml = SOLUTION_XML_CACHE.get(path)
  if (!xml) {
    const load = SOLUTION_XML_LOADERS[path]
    if (!load) return Promise.reject(new Error(`No solution XML at ${path}.`))
    xml = load()
    SOLUTION_XML_CACHE.set(path, xml)
  }
  return xml
}

/**
 * Replace the current program with the level's model solution.
 * Only the chain connected to the XML's own "start" block is reattached
 * beneath this workspace's persistent start block; any other top-level
 * block (e.g. a legacy procedure definition) is loaded as-is, best effort,
 * since the solution may use block types this workspace doesn't define.
 */
export async function loadWorkspace(
  workspace: Blockly.WorkspaceSvg,
  startBlock: Blockly.BlockSvg,
  levelId: Level["id"],
  tilemapGroup: TilemapGroup,
) {
  let xml: string
  try {
    xml = await getSolutionXml(tilemapGroup, levelId)
  } catch (error) {
    console.error("Failed to load solution XML.", error)
    return
  }

  clearWorkspace(workspace, startBlock)

  let dom: Element
  try {
    dom = Blockly.utils.xml.textToDom(xml)
  } catch (error) {
    console.error("Failed to parse solution XML.", error)
    return
  }

  for (const node of Array.from(dom.children)) {
    if (node.tagName.toLowerCase() !== "block") continue

    // The legacy "start" wrapper isn't a block type this workspace defines -
    // reattach its own chain beneath the persistent start block instead.
    if (node.getAttribute("type") === "start") {
      const nextEl = Array.from(node.children).find(
        child => child.tagName.toLowerCase() === "next",
      )
      const firstBlockEl = nextEl
        ? Array.from(nextEl.children).find(
            child => child.tagName.toLowerCase() === "block",
          )
        : undefined
      if (!firstBlockEl) continue

      try {
        const block = Blockly.Xml.domToBlock(firstBlockEl, workspace)
        if (startBlock.nextConnection && block.previousConnection)
          startBlock.nextConnection.connect(block.previousConnection)
      } catch (error) {
        console.error("Failed to load solution's block chain.", error)
      }
      continue
    }

    // Any other top-level block (e.g. a legacy procedure definition).
    try {
      Blockly.Xml.domToBlock(node, workspace)
    } catch (error) {
      console.error("Failed to load solution block.", error)
    }
  }

  arrangeTopBlocks(workspace, startBlock)
}

/**
 * Moves the start block (and its attached chain) to its default position and
 * stacks every other top block (e.g. procedure definitions) in a column
 * beneath it. Used instead of `workspace.cleanUp()`, which would stack the
 * start block from the workspace's origin instead.
 */
function arrangeTopBlocks(
  workspace: Blockly.WorkspaceSvg,
  startBlock: Blockly.BlockSvg,
) {
  // Blocks are rendered asynchronously, so render them now to measure them.
  Blockly.renderManagement.triggerQueuedRenders(workspace)

  moveStartBlockToDefaultPosition(workspace, startBlock)

  const gap = Blockly.config.snapRadius * 2
  const { x } = startBlock.getRelativeToSurfaceXY()
  let y =
    startBlock.getRelativeToSurfaceXY().y +
    startBlock.getHeightWidth().height +
    gap

  for (const block of workspace.getTopBlocks(true)) {
    if (block.id === startBlock.id) continue
    block.moveTo(new Blockly.utils.Coordinate(x, y))
    y += block.getHeightWidth().height + gap
  }
}
