import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from "@mui/material"
import { type FC, useEffect, useRef, useState } from "react"
import { Save as SaveIcon } from "@mui/icons-material"
import { useNavigate } from "react-router"

import {
  ButtonItem,
  type ButtonItemProps,
} from "../../../components/miniDrawers"
import {
  type CustomLevel,
  useCreateCustomLevelMutation,
  useUpdateCustomLevelMutation,
} from "../../../api/level"
import { type EditorSettings, getTextError, toSaveData } from "../levelData"
import type { ExportedOrthogonalTilemap } from "../../../phaser/tilemaps"
import paths from "../../../routes/paths"
import { usePhaserGameContext } from "../../../app/hooks"
import { useRetrieveSessionQuery } from "../../../api/session"

/** How the API's fields are labelled in the editor. */
const FIELD_LABELS: Record<string, string> = {
  name: "Name",
  subtitle: "Subtitle",
  description: "Description",
  hint: "Hint",
  mode: "Language",
  blockly_toolbox_block_types: "Blocks",
  max_fuel: "Max steps",
  tilemap: "Map",
}

/** The messages in a 400 response from the API (a DRF validation error). */
function getValidationMessages(data: unknown): string[] {
  if (typeof data === "string") return [data]
  if (Array.isArray(data)) return data.flatMap(getValidationMessages)
  if (data && typeof data === "object") {
    return Object.entries(data).flatMap(([field, value]) => {
      const label = FIELD_LABELS[field]
      return getValidationMessages(value).map(message =>
        label ? `${label}: ${message}` : message,
      )
    })
  }
  return []
}

export interface SaveButtonProps extends Pick<ButtonItemProps, "isDrawerOpen"> {
  /** The settings from the editor's modals. */
  settings: EditorSettings
  /** The level being edited, if it was loaded from the API. */
  level?: CustomLevel
  /** Tells the user the level was saved. */
  onSaved: (message: string) => void
}

/**
 * Saves the level: changes it, if the user owns it, or else creates a new
 * level of their own (e.g. a copy of a level shared with them). A new level
 * then opens at its own URL.
 */
const SaveButton: FC<SaveButtonProps> = ({
  isDrawerOpen,
  settings,
  level,
  onSaved,
}) => {
  const navigate = useNavigate()
  const {
    ref: { current: phaserGame },
  } = usePhaserGameContext()
  const { data: session } = useRetrieveSessionQuery()
  const [createLevel, { isLoading: isCreating }] =
    useCreateCustomLevelMutation()
  const [updateLevel, { isLoading: isUpdating }] =
    useUpdateCustomLevelMutation()
  // Why the level couldn't be saved, if it couldn't.
  const [problems, setProblems] = useState<string[]>()

  // Whether the user clicked Save and Phaser is exporting the level.
  const isExportingRef = useRef(false)

  // Saves the exported tilemap. Kept in a ref so the Phaser listener below
  // always uses the latest settings.
  const saveRef = useRef<(tilemap: ExportedOrthogonalTilemap) => void>(() => {})
  saveRef.current = tilemap => {
    const data = toSaveData(settings, tilemap)
    const saved =
      session?.user?.type === "student"
        ? "Level saved. Your teacher needs to approve it before others can play it."
        : "Level saved."

    const request =
      level && level.owned
        ? updateLevel({ id: level.id, ...data }).unwrap()
        : createLevel(data)
            .unwrap()
            .then(({ id }) => {
              // Open the new level at its own URL, so saving again changes it.
              void navigate(paths.rapidRouter.levelEditor(id), {
                replace: true,
              })
              return { id }
            })

    request
      .then(() =>
        onSaved(
          level && !level.owned
            ? `${saved} It's a new level of your own: the one you loaded is unchanged.`
            : saved,
        ),
      )
      .catch((error: { status?: unknown; data?: unknown }) => {
        if (error.status === 400) {
          const messages = getValidationMessages(error.data)
          setProblems(messages.length ? messages : ["The level isn't valid."])
        } else if (error.status === 404) {
          setProblems([
            "This level no longer exists, or you can no longer change it.",
          ])
        }
        // Anything else is shown in a dialog by `apiStatusMiddleware`.
      })
  }

  // Phaser sets "exportedLevel" when asked to export the level.
  useEffect(() => {
    if (!phaserGame) return
    return phaserGame.getVariable<ExportedOrthogonalTilemap>(
      "exportedLevel",
      tilemap => {
        if (!isExportingRef.current || !tilemap) return
        isExportingRef.current = false
        saveRef.current(tilemap as ExportedOrthogonalTilemap)
      },
    )
  }, [phaserGame])

  const save = () => {
    if (!session?.user) {
      setProblems(["Log in to save your level."])
      return
    }
    const nameError = getTextError("name", settings.description.name)
    if (nameError) {
      setProblems([`${nameError} You can do this in Description.`])
      return
    }

    isExportingRef.current = true
    phaserGame?.exportLevel()
  }

  return (
    <>
      <ButtonItem
        isDrawerOpen={isDrawerOpen}
        text="Save"
        icon={<SaveIcon />}
        onClick={save}
        disabled={isCreating || isUpdating}
      />
      <Dialog open={Boolean(problems)} onClose={() => setProblems(undefined)}>
        <DialogTitle>We couldn&apos;t save your level</DialogTitle>
        <DialogContent>
          {problems?.map(problem => (
            <DialogContentText key={problem}>{problem}</DialogContentText>
          ))}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setProblems(undefined)}>OK</Button>
        </DialogActions>
      </Dialog>
    </>
  )
}

export default SaveButton
