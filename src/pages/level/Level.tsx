import * as yup from "yup"
import { Box, Button, CircularProgress, Typography } from "@mui/material"
import {
  type FC,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { navigateToLegacy } from "codeforlife/utils/legacy"
import { useParamsRequired } from "codeforlife/hooks"

import {
  BlocklyWorkspaceContext,
  type BlocklyWorkspaceRef,
  type GeneratedCode,
} from "../../blockly"
import { ConsoleLogContext, type Log } from "../../codeMirror"
import Controls, { type ControlsProps } from "./Controls"
import DescriptionModal, {
  type DescriptionModalProps,
} from "./DescriptionModal"
import type {
  ExportedOrthogonalTilemap,
  TilemapGroup,
} from "../../phaser/tilemaps"
import {
  type GamePhase,
  type LevelResult,
  PhaserGameContext,
  type PhaserGameRef,
  type SceneKey,
} from "../../phaser"
import {
  type Level as LevelModel,
  useRetrieveCustomLevelQuery,
} from "../../api/level"
import OutcomeModal, { type OutcomeModalProps } from "./OutcomeModal"
import Panels, { type PanelsProps } from "./Panels"
import {
  PythonEditorContext,
  type ReadOnlyPythonEditorProps,
  type WriteablePythonEditorProps,
} from "../../codeMirror/editors/python"
import {
  getLevelsPath,
  getLoginRequiredPath,
  isLoginRequired,
} from "./levelPaths"
import { getMaxInstances, getToolboxContents } from "../../blockly/workspaces"
import { CHARACTER_COMMANDS } from "../../app/character"
import type { LevelScoring } from "./scoring"
import type { WriteableEditorRef } from "../../codeMirror/editors"
import { paths } from "../../routes"
import { useLockedLevelIds } from "../../api/defaultLevels"
import { useRetrieveSessionQuery } from "../../api/session"

/** Identifies which tilemap to load - a predefined group+id pair (dynamically
 * imported), or an already-fetched custom level's exported tilemap. */
type TilemapProps =
  | { tilemapGroup: TilemapGroup; tilemap: undefined }
  | { tilemapGroup: undefined; tilemap: ExportedOrthogonalTilemap }

const Base: FC<
  ControlsProps["level"] &
    PanelsProps["level"] &
    DescriptionModalProps["level"] &
    OutcomeModalProps["level"] &
    Pick<DescriptionModalProps, "video"> &
    TilemapProps
> = ({ video, ...level }) => (
  <Box sx={{ display: "flex" }}>
    <Controls level={level} />
    {/* TODO: fix style*/}
    <Box component="main" sx={{ flex: 1, minWidth: 0, height: "100vh" }}>
      <Panels level={level} />
    </Box>
    <DescriptionModal level={level} video={video} />
    <OutcomeModal level={level} />
  </Box>
)

type BlocklyProps = Pick<LevelModel, "id" | "blockly_toolbox_block_types"> &
  TilemapProps

const BlocklyContext: FC<BlocklyProps & { children: ReactNode }> = ({
  id,
  blockly_toolbox_block_types,
  children,
  ...props
}) => {
  const blocklyWorkspaceRef = useRef<BlocklyWorkspaceRef>(null)
  const onStartBlockClickRef = useRef<() => void>(null)
  const [generatedCode, setGeneratedCode] = useState<GeneratedCode>({
    code: "",
    lineNos: [],
  })

  // Stable references across re-renders (e.g. from `setGeneratedCode` itself) -
  // otherwise `BlocklyWorkspace`'s init effect would see "new" values on
  // every edit and recreate the workspace, wiping out the player's blocks.
  const toolboxContents = useMemo(
    () => getToolboxContents(blockly_toolbox_block_types),
    [blockly_toolbox_block_types],
  )
  const maxInstances = useMemo(
    () => getMaxInstances(blockly_toolbox_block_types),
    [blockly_toolbox_block_types],
  )

  return (
    <BlocklyWorkspaceContext.Provider
      value={{
        ref: blocklyWorkspaceRef,
        onStartBlockClickRef,
        toolboxContents,
        maxInstances,
        generatedCode,
        setGeneratedCode,
        levelId: id,
        ...props,
      }}
    >
      {children}
    </BlocklyWorkspaceContext.Provider>
  )
}

type BasePythonProps = Pick<LevelModel, "id">
type ReadPythonProps = BasePythonProps & ReadOnlyPythonEditorProps
type WritePythonProps = BasePythonProps &
  Pick<WriteablePythonEditorProps, "commands"> &
  TilemapProps

const PythonContext: FC<
  { children: ReactNode } & (
    | ({ mode: "read" } & ReadPythonProps)
    | ({ mode: "write" } & WritePythonProps)
  )
> = ({ id, children, ...props }) => {
  const pythonEditorRef = useRef<WriteableEditorRef>(null)
  const [logs, setLogs] = useState<Log[]>([])

  return (
    <ConsoleLogContext.Provider value={{ logs, setLogs }}>
      <PythonEditorContext.Provider
        value={
          props.mode === "read"
            ? props
            : { ...props, ref: pythonEditorRef, levelId: id }
        }
      >
        {children}
      </PythonEditorContext.Provider>
    </ConsoleLogContext.Provider>
  )
}

/** Shown when a custom level doesn't exist, or the user may not open it. */
const CantOpen: FC = () => (
  <Box
    sx={{
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: 2,
      height: "100vh",
      p: 2,
      textAlign: "center",
    }}
  >
    <Typography variant="h5">We can&apos;t open this level</Typography>
    <Typography>
      It may have been deleted, or it hasn&apos;t been shared with you.
    </Typography>
    <Button onClick={() => navigateToLegacy(paths.rapidRouter.levels)}>
      Back to levels
    </Button>
  </Box>
)

const InnerCustom: FC<Pick<LevelModel, "id">> = ({ id }) => {
  const session = useRetrieveSessionQuery()
  // Treat the user as logged out if the session couldn't be fetched.
  const isLoggedOut = Boolean(
    (session.data && !session.data.user) || session.isError,
  )
  const level = useRetrieveCustomLevelQuery(id, {
    skip: !session.data?.user,
  })

  // Custom levels need a login. Django's page asks them to log in, so it needs
  // a full page load. Replace (rather than push) so "back" doesn't return here.
  useEffect(() => {
    if (isLoggedOut)
      window.location.replace(getLoginRequiredPath("rapidRouter"))
  }, [isLoggedOut])

  // 401, 403 and server errors are also shown in a dialog (see
  // `apiStatusMiddleware`).
  if (level.isError) return <CantOpen />
  if (!level.data) return <Loading />

  const {
    name,
    description,
    hint,
    mode,
    blockly_toolbox_block_types,
    tilemap,
    max_fuel,
  } = level.data
  return (
    <Resolved
      id={id}
      name={name}
      description={description}
      hint={hint}
      mode={mode}
      blockly_toolbox_block_types={blockly_toolbox_block_types}
      tilemap={tilemap}
      maxFuel={max_fuel}
      // Custom levels do not have a predefined tilemap group.
      tilemapGroup={undefined}
      // Provide the full set of character commands for custom levels.
      commands={CHARACTER_COMMANDS}
      // Custom levels have no model solution so are scored on their route only.
      disableAlgorithmScore
    />
  )
}

type CustomProps = {}

const Custom: FC<CustomProps> = () =>
  useParamsRequired({
    shape: { id: yup.number().required().min(1) },
    children: ({ id }) => <InnerCustom id={id} />,
    onValidationError: () => {
      // The level selection page is served by the legacy app, so this needs a
      // full page load. Replace (rather than push) so "back" skips the bad URL.
      window.location.replace(paths.rapidRouter.levels)
    },
  })

type ResolvedProps = Pick<LevelModel, "name" | "description" | "hint"> & {
  maxFuel?: number
  video?: string
} & LevelScoring &
  (
    | (BlocklyProps & { mode: "blockly" })
    | (WritePythonProps & { mode: "python" })
    | (BlocklyProps & ReadPythonProps & { mode: "blocklyAndPython" })
  )

const Resolved: FC<ResolvedProps> = ({ maxFuel, ...level }) => {
  const phaserGameRef = useRef<PhaserGameRef>(null)
  const [activeSceneKeys, setActiveSceneKeys] = useState<SceneKey[]>([])
  const [phase, setPhase] = useState<GamePhase>("idle")
  const [levelResult, setLevelResult] = useState<LevelResult>()

  return (
    <PhaserGameContext.Provider
      value={{
        ref: phaserGameRef,
        activeSceneKeys,
        setActiveSceneKeys,
        phase,
        setPhase,
        maxFuel,
        levelResult,
        setLevelResult,
      }}
    >
      {level.mode === "blockly" ? (
        <BlocklyContext {...level}>
          <Base {...level} />
        </BlocklyContext>
      ) : level.mode === "python" ? (
        <PythonContext {...level} mode="write">
          <Base {...level} />
        </PythonContext>
      ) : (
        // blocklyAndPython
        <BlocklyContext {...level}>
          <PythonContext {...level} mode="read">
            <Base {...level} />
          </PythonContext>
        </BlocklyContext>
      )}
    </PhaserGameContext.Provider>
  )
}

/** Shown while working out whether the user can play the level. */
const Loading: FC = () => (
  <Box
    sx={{
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      height: "100vh",
    }}
  >
    <CircularProgress />
  </Box>
)

/**
 * Enforces legacy's access rules before rendering a default level: logged-out
 * users can't play levels that need a login, and students can't play levels
 * locked for their class. Shows a loading state until it knows (including
 * when rendered on the server, which doesn't know the user), so the level
 * never flashes up before a redirect.
 *
 * Fails closed: if the session can't be fetched, the user is treated as
 * logged out, and if a student's locks can't be fetched, they're sent back to
 * level selection.
 */
const DefaultLevelGate: FC<{
  id: number
  tilemapGroup: TilemapGroup
  children: ReactNode
}> = ({ id, tilemapGroup, children }) => {
  const session = useRetrieveSessionQuery()
  const lockedIds = useLockedLevelIds(tilemapGroup)

  let redirectPath: string | undefined
  let canPlay = false
  if (session.data || session.isError) {
    // Treat the user as logged out if the session couldn't be fetched.
    const user = session.data?.user ?? null
    if (!user && isLoginRequired(id, tilemapGroup)) {
      redirectPath = getLoginRequiredPath(tilemapGroup)
    } else if (lockedIds === null || lockedIds?.includes(id)) {
      redirectPath = getLevelsPath(tilemapGroup)
    } else if (lockedIds) {
      canPlay = true
    }
  }

  useEffect(() => {
    if (session.error)
      console.error("Failed to get the session.", session.error)
  }, [session.error])

  // Both destinations are served by the legacy app, so this needs a full page
  // load. Replace (rather than push) so "back" doesn't return to this level.
  useEffect(() => {
    if (redirectPath) window.location.replace(redirectPath)
  }, [redirectPath])

  return canPlay ? <>{children}</> : <Loading />
}

export type PredefinedProps = { tilemapGroup: TilemapGroup } & ResolvedProps
export type LevelProps = PredefinedProps | CustomProps

const Level: FC<LevelProps> = level =>
  "id" in level ? (
    <DefaultLevelGate id={level.id} tilemapGroup={level.tilemapGroup}>
      <Resolved {...level} />
    </DefaultLevelGate>
  ) : (
    <Custom />
  )

export default Level
