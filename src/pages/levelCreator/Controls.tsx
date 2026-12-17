import { type FC, useEffect, useRef, useState } from "react"
import { Divider } from "@mui/material"
import type Phaser from "phaser"

import * as items from "./items"
import {
  DEFAULT_SETTINGS,
  type EditorSettings,
  fromCustomLevel,
} from "./levelData"
import CharacterModal from "./CharacterModal"
import CodeModal from "./CodeModal"
import type { CustomLevel } from "../../api/level"
import DescriptionModal from "./DescriptionModal"
import { MiniDrawer } from "../../components/miniDrawers"
import { ZoomControls } from "../../phaser"
import { usePhaserGameContext } from "../../app/hooks"
import { useRetrieveSessionQuery } from "../../api/session"

export interface ControlsProps {
  /** The level to edit, if one was loaded. Remount to load another. */
  level?: CustomLevel
  /** Tells the user the level was saved. */
  onSaved: (message: string) => void
}

const Controls: FC<ControlsProps> = ({ level, onSaved }) => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const {
    ref: { current: phaserGame },
    activeSceneKeys,
  } = usePhaserGameContext()
  // Independent learners can't share levels, so they don't get the button.
  const { data: session } = useRetrieveSessionQuery()
  const canShare = session?.user?.type !== "indy"

  // States for the modals and their content.
  const [initialSettings] = useState<EditorSettings>(() =>
    level ? fromCustomLevel(level) : DEFAULT_SETTINGS,
  )
  const [code, setCode] = useState(initialSettings.code)
  const [description, setDescription] = useState(initialSettings.description)
  const [character, setCharacter] = useState(initialSettings.character)

  // Draw the loaded level's map, once the editor's scene is running. Setting
  // it restarts the scene with it. Only once: the level is fetched again after
  // each save, but the map on screen is already the latest.
  const isLevelSceneActive = activeSceneKeys.includes("Create.LEVEL")
  const drawnLevelIdRef = useRef<CustomLevel["id"]>(undefined)
  useEffect(() => {
    if (!level || !phaserGame || !isLevelSceneActive) return
    if (drawnLevelIdRef.current === level.id) return
    drawnLevelIdRef.current = level.id
    phaserGame.setVariable("exportedLevel", level.tilemap)
  }, [level, phaserGame, isLevelSceneActive])
  // The currently active modal, if any.
  const [activeModal, setActiveModal] = useState<
    "code" | "description" | "character"
  >()

  // A helper function to close any active modal.
  const closeModal = () => setActiveModal(undefined)

  // The currently selected box and tool.
  const [toolbox, setToolbox] =
    useState<Phaser.Types.Scenes.Create.Toolbox.Any>({
      box: "road",
      tool: "add",
    })

  // If react changes the toolbox, mirror that change into Phaser so that the
  // Phaser scene can react to it.
  useEffect(() => {
    if (phaserGame) phaserGame.setVariable("toolbox", toolbox)
  }, [phaserGame, toolbox])

  // If Phaser changes the toolbox, mirror that change into React so that the
  // React component can react to it.
  useEffect(() => {
    if (phaserGame)
      return phaserGame.getVariable<typeof toolbox>("toolbox", setToolbox, {
        box: "road",
        tool: "add",
      })
  }, [phaserGame])

  return (
    <>
      {isLevelSceneActive && <ZoomControls />}
      <MiniDrawer
        open={isDrawerOpen}
        onToggle={() => {
          setIsDrawerOpen(!isDrawerOpen)
        }}
      >
        <items.RoadButton
          isDrawerOpen={isDrawerOpen}
          tool={toolbox.box === "road" ? toolbox.tool : undefined}
          setTool={tool => setToolbox({ box: "road", tool })}
        />
        <items.EndpointsButton
          isDrawerOpen={isDrawerOpen}
          tool={toolbox.box === "endpoints" ? toolbox.tool : undefined}
          setTool={tool => setToolbox({ box: "endpoints", tool })}
        />
        <items.ObstaclesButton
          isDrawerOpen={isDrawerOpen}
          tool={toolbox.box === "obstacles" ? toolbox.tool : undefined}
          setTool={tool => setToolbox({ box: "obstacles", tool })}
        />
        <items.SceneryButton
          isDrawerOpen={isDrawerOpen}
          tool={toolbox.box === "scenery" ? toolbox.tool : undefined}
          setTool={tool => setToolbox({ box: "scenery", tool })}
        />
        <items.BackgroundButton
          isDrawerOpen={isDrawerOpen}
          tool={toolbox.box === "background" ? toolbox.tool : undefined}
          setTool={tool => setToolbox({ box: "background", tool })}
        />
        <Divider />
        <items.CharacterButton
          isDrawerOpen={isDrawerOpen}
          onClick={() => setActiveModal("character")}
        />
        <items.CodeButton
          isDrawerOpen={isDrawerOpen}
          onClick={() => setActiveModal("code")}
        />
        <items.DescriptionButton
          isDrawerOpen={isDrawerOpen}
          onClick={() => setActiveModal("description")}
        />
        <Divider />
        <items.LoadButton isDrawerOpen={isDrawerOpen} levelId={level?.id} />
        <items.SaveButton
          isDrawerOpen={isDrawerOpen}
          settings={{ code, description, character }}
          level={level}
          onSaved={onSaved}
        />
        {canShare && (
          <items.ShareButton isDrawerOpen={isDrawerOpen} levelId={level?.id} />
        )}
        <Divider />
        <items.HelpButton isDrawerOpen={isDrawerOpen} />
        <items.ExitButton isDrawerOpen={isDrawerOpen} />
      </MiniDrawer>
      <CodeModal
        open={activeModal === "code"}
        value={code}
        onClose={closeModal}
        onSubmit={setCode}
      />
      <DescriptionModal
        open={activeModal === "description"}
        value={description}
        onClose={closeModal}
        onSubmit={setDescription}
      />
      <CharacterModal
        open={activeModal === "character"}
        value={character}
        onClose={closeModal}
        onSubmit={setCharacter}
      />
    </>
  )
}

export default Controls
