import {
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  Typography,
} from "@mui/material"
import { type FC, useState } from "react"
import { People as PeopleIcon } from "@mui/icons-material"

import {
  ButtonItem,
  type ButtonItemProps,
} from "../../../components/miniDrawers"
import {
  type CustomLevel,
  type SharingGroup,
  type UpdateCustomLevelSharingArg,
  useRetrieveCustomLevelSharingQuery,
  useUpdateCustomLevelSharingMutation,
} from "../../../api/level"

const Group: FC<{
  group: SharingGroup
  disabled: boolean
  onChange: (
    action: UpdateCustomLevelSharingArg["action"],
    recipients: number[],
  ) => void
}> = ({ group, disabled, onChange }) => {
  const sharedCount = group.people.filter(({ shared }) => shared).length
  const allShared = sharedCount === group.people.length
  const ids = group.people.map(({ id }) => id)

  return (
    <Box sx={{ mb: 2 }}>
      <FormControlLabel
        label={<Typography sx={{ fontWeight: 600 }}>{group.name}</Typography>}
        control={
          <Checkbox
            checked={allShared}
            indeterminate={sharedCount > 0 && !allShared}
            disabled={disabled}
            onChange={() => onChange(allShared ? "unshare" : "share", ids)}
          />
        }
      />
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
          pl: 3,
        }}
      >
        {group.people.map(person => (
          <FormControlLabel
            key={person.id}
            label={person.name}
            control={
              <Checkbox
                checked={person.shared}
                disabled={disabled}
                onChange={() =>
                  onChange(person.shared ? "unshare" : "share", [person.id])
                }
              />
            }
          />
        ))}
      </Box>
    </Box>
  )
}

/** Who the level is shared with: tick someone to share it with them. */
const Sharing: FC<{ levelId: CustomLevel["id"] }> = ({ levelId }) => {
  const sharing = useRetrieveCustomLevelSharingQuery(levelId, {
    // Others may have changed who it's shared with since it was last opened.
    refetchOnMountOrArgChange: true,
  })
  const [updateSharing, { isLoading: isUpdating }] =
    useUpdateCustomLevelSharingMutation()
  const [problem, setProblem] = useState<string>()

  const update = (
    action: UpdateCustomLevelSharingArg["action"],
    recipients: number[],
  ) => {
    setProblem(undefined)
    updateSharing({ id: levelId, action, recipients })
      .unwrap()
      .catch((error: { status?: unknown }) => {
        if (error.status === 400) {
          // e.g. someone left the class since the list was fetched.
          setProblem(
            "Some of them can no longer have this level shared with them. The list has been refreshed.",
          )
          void sharing.refetch()
        } else if (error.status === 404) {
          setProblem("This level no longer exists.")
        }
        // Anything else is shown in a dialog by `apiStatusMiddleware`.
      })
  }

  if (sharing.isLoading) return <CircularProgress />
  // 401, 403 and server errors are also shown in a dialog (see
  // `apiStatusMiddleware`).
  if (sharing.isError || !sharing.data)
    return (
      <DialogContentText>
        We couldn&apos;t find out who this level can be shared with.
      </DialogContentText>
    )

  const { can_share, reason, groups } = sharing.data
  if (!can_share) return <DialogContentText>{reason}</DialogContentText>
  if (!groups.length)
    return (
      <DialogContentText>
        There&apos;s nobody you can share this level with yet.
      </DialogContentText>
    )

  return (
    <>
      <DialogContentText sx={{ mb: 2 }}>
        Tick someone to share this level with them. They&apos;ll find it in the
        level editor, under Load.
      </DialogContentText>
      {problem && (
        <DialogContentText color="error" sx={{ mb: 2 }}>
          {problem}
        </DialogContentText>
      )}
      {groups.map(group => (
        <Group
          key={group.name}
          group={group}
          disabled={isUpdating || sharing.isFetching}
          onChange={update}
        />
      ))}
    </>
  )
}

export interface ShareButtonProps
  extends Pick<ButtonItemProps, "isDrawerOpen"> {
  /** The id of the level being edited, if it was loaded or saved. */
  levelId?: CustomLevel["id"]
}

const ShareButton: FC<ShareButtonProps> = ({ isDrawerOpen, levelId }) => {
  const [open, setOpen] = useState(false)

  return (
    <>
      <ButtonItem
        isDrawerOpen={isDrawerOpen}
        text="Share"
        icon={<PeopleIcon />}
        onClick={() => setOpen(true)}
      />
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        fullWidth
        maxWidth="md"
        // The theme centres a dialog's content: let the lists fill the width.
        slotProps={{ paper: { sx: { alignItems: "stretch" } } }}
      >
        <DialogTitle>Share this level</DialogTitle>
        <DialogContent>
          {levelId === undefined ? (
            <DialogContentText>
              Save your level before you share it.
            </DialogContentText>
          ) : (
            open && <Sharing levelId={levelId} />
          )}
        </DialogContent>
        <DialogActions sx={{ justifyContent: "center" }}>
          <Button onClick={() => setOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </>
  )
}

export default ShareButton
