import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Snackbar,
} from "@mui/material"
import { type FC, useEffect, useRef, useState } from "react"
import { useNavigate, useParams } from "react-router"

import {
  type GamePhase,
  PhaserGame,
  PhaserGameContext,
  type PhaserGameRef,
  type SceneKey,
} from "../../phaser"
import Controls from "./Controls"
import { getLoginRequiredPath } from "../level/levelPaths"
import paths from "../../routes/paths"
import { useRetrieveCustomLevelQuery } from "../../api/level"
import { useRetrieveSessionQuery } from "../../api/session"

/** The id in the URL (`/rapidrouter/level_editor/<id>/`), if any. */
function useLevelId() {
  const { id } = useParams()
  if (id === undefined) return { id: undefined, isValid: true }
  const number = Number(id)
  return Number.isInteger(number) && number > 0
    ? { id: number, isValid: true }
    : { id: undefined, isValid: false }
}

/** The editor's controls, for a new level. */
const NewLevelControls: FC<{ onSaved: (message: string) => void }> = ({
  onSaved,
}) => <Controls key="new" onSaved={onSaved} />

/**
 * The editor's controls, for a saved level: loads it first. Opening a saved
 * level needs a login, as in legacy.
 */
const SavedLevelControls: FC<{
  id: number
  onSaved: (message: string) => void
}> = ({ id, onSaved }) => {
  const navigate = useNavigate()
  const session = useRetrieveSessionQuery()
  // Treat the user as logged out if the session couldn't be fetched.
  const isLoggedOut = Boolean(
    (session.data && !session.data.user) || session.isError,
  )
  const level = useRetrieveCustomLevelQuery(id, { skip: !session.data?.user })

  // Django's page asks them to log in, so it needs a full page load. Replace
  // (rather than push) so "back" doesn't return here.
  useEffect(() => {
    if (isLoggedOut)
      window.location.replace(getLoginRequiredPath("rapidRouter"))
  }, [isLoggedOut])

  if (level.isError)
    // 401, 403 and server errors are also shown in a dialog (see
    // `apiStatusMiddleware`).
    return (
      <Dialog open>
        <DialogTitle>We can&apos;t open this level</DialogTitle>
        <DialogContent>
          <DialogContentText>
            It may have been deleted, or it hasn&apos;t been shared with you.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() =>
              void navigate(paths.rapidRouter.levelEditor(), { replace: true })
            }
          >
            Make a new level
          </Button>
        </DialogActions>
      </Dialog>
    )

  if (!level.data)
    return (
      <Box sx={{ display: "flex", alignItems: "center", p: 2 }}>
        <CircularProgress />
      </Box>
    )

  // Remount for each level, so no settings carry over from the last one.
  return <Controls key={id} level={level.data} onSaved={onSaved} />
}

export interface LevelCreatorProps {}

const LevelCreator: FC<LevelCreatorProps> = () => {
  const navigate = useNavigate()
  const { id, isValid } = useLevelId()
  const phaserGameRef = useRef<PhaserGameRef>(null)
  const [activeSceneKeys, setActiveSceneKeys] = useState<SceneKey[]>([])
  const [phase, setPhase] = useState<GamePhase>("idle")
  const [savedMessage, setSavedMessage] = useState<string>()

  // An id that isn't a number: start a new level instead.
  useEffect(() => {
    if (!isValid)
      void navigate(paths.rapidRouter.levelEditor(), { replace: true })
  }, [isValid, navigate])

  return (
    <Box sx={{ display: "flex" }}>
      <PhaserGameContext.Provider
        value={{
          ref: phaserGameRef,
          activeSceneKeys,
          setActiveSceneKeys,
          phase,
          setPhase,
        }}
      >
        {id === undefined ? (
          <NewLevelControls onSaved={setSavedMessage} />
        ) : (
          <SavedLevelControls id={id} onSaved={setSavedMessage} />
        )}
        <Box component="main" sx={{ flex: 1, minWidth: 0, height: "100vh" }}>
          <PhaserGame mode="create" />
        </Box>
      </PhaserGameContext.Provider>
      <Snackbar
        open={Boolean(savedMessage)}
        message={savedMessage}
        autoHideDuration={6000}
        onClose={() => setSavedMessage(undefined)}
      />
    </Box>
  )
}

export default LevelCreator
