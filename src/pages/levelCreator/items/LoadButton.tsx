import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  Stack,
  Tab,
  Tabs,
  Typography,
  tabClasses,
} from "@mui/material"
import { type FC, useState } from "react"
import { Link, useNavigate } from "react-router"
import { CloudDownload as CloudDownloadIcon } from "@mui/icons-material"

import {
  ButtonItem,
  type ButtonItemProps,
} from "../../../components/miniDrawers"
import {
  type CustomLevel,
  type CustomLevelSummary,
  type ListCustomLevelsArg,
  useDestroyCustomLevelMutation,
  useListCustomLevelsQuery,
} from "../../../api/level"
import paths from "../../../routes/paths"
import { useRetrieveSessionQuery } from "../../../api/session"

type Scope = ListCustomLevelsArg["scope"]

// The theme's buttons are at least 150px wide: too wide for three on a row.
const BUTTON_MIN_WIDTH = 80

/** Who made the level (if it's shared) and whether it's awaiting approval. */
function details(scope: Scope, level: CustomLevelSummary) {
  return [
    scope === "shared" ? `By ${level.owner}` : undefined,
    level.needs_approval ? "Waiting for approval" : undefined,
  ]
    .filter(Boolean)
    .join(" · ")
}

const LevelList: FC<{
  scope: Scope
  onOpen: (id: CustomLevel["id"]) => void
  onDelete: (level: CustomLevelSummary) => void
}> = ({ scope, onOpen, onDelete }) => {
  const { data, isError, isLoading } = useListCustomLevelsQuery({ scope })

  if (isLoading) return <CircularProgress sx={{ m: 2 }} />
  // 401, 403 and server errors are also shown in a dialog (see
  // `apiStatusMiddleware`).
  if (isError || !data)
    return (
      <DialogContentText>We couldn&apos;t get the levels.</DialogContentText>
    )
  if (!data.levels.length)
    return (
      <DialogContentText>
        {scope === "owned"
          ? "You haven't saved any levels yet."
          : "No levels have been shared with you yet."}
      </DialogContentText>
    )

  return (
    <Stack divider={<Divider />}>
      {data.levels.map(level => (
        <Box
          key={level.id}
          sx={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 1,
            py: 1,
          }}
        >
          <Box sx={{ flex: "1 1 200px", minWidth: 0 }}>
            <Typography sx={{ mb: 0, overflowWrap: "anywhere" }}>
              {level.name}
            </Typography>
            {details(scope, level) && (
              <Typography variant="body2" color="text.secondary" sx={{ mb: 0 }}>
                {details(scope, level)}
              </Typography>
            )}
          </Box>
          <Box sx={{ display: "flex", gap: 1, flexShrink: 0 }}>
            <Button
              size="small"
              sx={{ minWidth: BUTTON_MIN_WIDTH }}
              onClick={() => onOpen(level.id)}
            >
              Open
            </Button>
            <Button
              size="small"
              variant="outlined"
              sx={{ minWidth: BUTTON_MIN_WIDTH }}
              component={Link}
              to={paths.rapidRouter.custom(level.id)}
            >
              Play
            </Button>
            {scope === "owned" && (
              <Button
                size="small"
                variant="outlined"
                sx={{ minWidth: BUTTON_MIN_WIDTH }}
                onClick={() => onDelete(level)}
              >
                Delete
              </Button>
            )}
          </Box>
        </Box>
      ))}
    </Stack>
  )
}

export interface LoadButtonProps extends Pick<ButtonItemProps, "isDrawerOpen"> {
  /** The id of the level being edited, if it was loaded or saved. */
  levelId?: CustomLevel["id"]
}

/**
 * Lists the user's own levels and the levels shared with them, to open in the
 * editor, play or (their own) delete.
 */
const LoadButton: FC<LoadButtonProps> = ({ isDrawerOpen, levelId }) => {
  const navigate = useNavigate()
  const { data: session } = useRetrieveSessionQuery()
  const [open, setOpen] = useState(false)
  const [scope, setScope] = useState<Scope>("owned")
  const [toDelete, setToDelete] = useState<CustomLevelSummary>()
  const [destroyLevel, { isLoading: isDeleting }] =
    useDestroyCustomLevelMutation()

  const openLevel = (id: CustomLevel["id"]) => {
    setOpen(false)
    void navigate(paths.rapidRouter.levelEditor(id))
  }

  const deleteLevel = (level: CustomLevelSummary) => {
    destroyLevel(level.id)
      .unwrap()
      .then(() => {
        // The open level is gone: start a new one.
        if (level.id === levelId)
          void navigate(paths.rapidRouter.levelEditor(), { replace: true })
      })
      // Errors are shown in a dialog by `apiStatusMiddleware`, and a level
      // that's already gone drops out of the refreshed list.
      .catch(() => {})
      .finally(() => setToDelete(undefined))
  }

  return (
    <>
      <ButtonItem
        isDrawerOpen={isDrawerOpen}
        text="Load"
        icon={<CloudDownloadIcon />}
        onClick={() => setOpen(true)}
      />
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        fullWidth
        maxWidth="md"
        // The theme centres a dialog's content: let the list fill the width.
        slotProps={{ paper: { sx: { alignItems: "stretch" } } }}
      >
        <DialogTitle>Load a level</DialogTitle>
        {session?.user ? (
          <>
            <Tabs
              value={scope}
              onChange={(_, value: Scope) => setScope(value)}
              variant="standard"
              sx={{
                px: 3,
                // The theme's tabs are for dark backgrounds (white text).
                [`& .${tabClasses.root}`]: { border: "none" },
                [`& .${tabClasses.root}:not(.${tabClasses.selected})`]: {
                  color: "text.secondary",
                },
                [`& .${tabClasses.selected}`]: {
                  borderBottom: "2px solid",
                },
              }}
            >
              <Tab value="owned" label="My levels" />
              <Tab value="shared" label="Shared with me" />
            </Tabs>
            <DialogContent>
              <LevelList
                scope={scope}
                onOpen={openLevel}
                onDelete={setToDelete}
              />
            </DialogContent>
          </>
        ) : (
          <DialogContent>
            <DialogContentText>Log in to load your levels.</DialogContentText>
          </DialogContent>
        )}
        <DialogActions sx={{ justifyContent: "center" }}>
          <Button onClick={() => setOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
      <Dialog open={Boolean(toDelete)} onClose={() => setToDelete(undefined)}>
        <DialogTitle>Delete this level?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            &quot;{toDelete?.name}&quot; will be deleted for good, including for
            anyone it&apos;s shared with.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" onClick={() => setToDelete(undefined)}>
            Cancel
          </Button>
          <Button
            // The theme's red button.
            className="alert"
            disabled={isDeleting}
            onClick={() => toDelete && deleteLevel(toDelete)}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}

export default LoadButton
