import {
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  IconButton,
  Tooltip,
  Typography,
} from "@mui/material"
import {
  ExpandMore as ExpandMoreIcon,
  People as PeopleIcon,
} from "@mui/icons-material"
import { type FC, type ReactNode, useState } from "react"

import {
  ButtonItem,
  type ButtonItemProps,
} from "../../../components/miniDrawers"
import {
  type CustomLevel,
  type SharingGroup,
  type SharingRecipient,
  type UpdateCustomLevelSharingArg,
  useRetrieveCustomLevelSharingQuery,
  useUpdateCustomLevelSharingMutation,
} from "../../../api/level"

type OnChange = (
  action: UpdateCustomLevelSharingArg["action"],
  recipients: number[],
) => void

/** A heading that shows or hides what's under it. */
const Collapsible: FC<{
  title: ReactNode
  defaultOpen: boolean
  children: ReactNode
}> = ({ title, defaultOpen, children }) => {
  const [open, setOpen] = useState(defaultOpen)

  return (
    <Box sx={{ mb: 1 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <IconButton
          size="small"
          aria-expanded={open}
          aria-label={open ? "Hide" : "Show"}
          onClick={() => setOpen(!open)}
        >
          <ExpandMoreIcon
            sx={{
              transform: open ? "rotate(0deg)" : "rotate(-90deg)",
              transition: "transform 150ms",
            }}
          />
        </IconButton>
        {title}
      </Box>
      <Collapse in={open} unmountOnExit>
        <Box sx={{ pl: 5 }}>{children}</Box>
      </Collapse>
    </Box>
  )
}

/** How many of the people have the level, e.g. "1 of 3 shared". */
function sharedSummary(people: SharingRecipient[]) {
  const shared = people.filter(person => person.shared).length
  return `${shared} of ${people.length} shared`
}

/** A checkbox that shares with, or unshares from, all of the people. */
const AllCheckbox: FC<{
  label: ReactNode
  people: SharingRecipient[]
  disabled: boolean
  onChange: OnChange
}> = ({ label, people, disabled, onChange }) => {
  const sharedCount = people.filter(({ shared }) => shared).length
  const allShared = sharedCount === people.length
  // A student's teacher always keeps their level, so isn't unshared.
  const changeable = allShared
    ? people.filter(({ always_shared }) => !always_shared)
    : people

  return (
    <FormControlLabel
      label={label}
      control={
        <Checkbox
          checked={allShared}
          indeterminate={sharedCount > 0 && !allShared}
          disabled={disabled || !changeable.length}
          onChange={() =>
            onChange(
              allShared ? "unshare" : "share",
              changeable.map(({ id }) => id),
            )
          }
        />
      }
    />
  )
}

/** A checkbox for each person. */
const People: FC<{
  people: SharingRecipient[]
  disabled: boolean
  onChange: OnChange
}> = ({ people, disabled, onChange }) => (
  <Box
    sx={{
      display: "grid",
      gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
      mb: 1,
    }}
  >
    {people.map(person => (
      <FormControlLabel
        key={person.id}
        label={
          person.always_shared ? (
            <Tooltip title="A student's level is always shared with their teacher.">
              <span>{person.name} (always)</span>
            </Tooltip>
          ) : (
            person.name
          )
        }
        control={
          <Checkbox
            checked={person.shared}
            disabled={disabled || person.always_shared}
            onChange={() =>
              onChange(person.shared ? "unshare" : "share", [person.id])
            }
          />
        }
      />
    ))}
  </Box>
)

/** A section's heading, with how many people have the level. */
const SectionTitle: FC<{ title: string; people: SharingRecipient[] }> = ({
  title,
  people,
}) => (
  <Typography variant="h6" sx={{ mb: 0 }}>
    {title}{" "}
    <Typography component="span" color="text.secondary">
      ({sharedSummary(people)})
    </Typography>
  </Typography>
)

/**
 * The classes, each collapsed so long lists of students only show when
 * wanted, and the teachers.
 */
const Groups: FC<{
  groups: SharingGroup[]
  disabled: boolean
  onChange: OnChange
}> = ({ groups, disabled, onChange }) => {
  const classes = groups.filter(({ kind }) => kind === "class")
  const teacherGroups = groups.filter(({ kind }) => kind === "teachers")

  return (
    <>
      {classes.length > 0 && (
        <Collapsible
          defaultOpen
          title={
            <SectionTitle
              title="Classes"
              people={classes.flatMap(({ people }) => people)}
            />
          }
        >
          {classes.map(klass => (
            <Collapsible
              key={klass.name}
              defaultOpen={false}
              title={
                <AllCheckbox
                  label={
                    <>
                      <Typography component="span" sx={{ fontWeight: 600 }}>
                        {klass.name}
                      </Typography>{" "}
                      <Typography component="span" color="text.secondary">
                        ({sharedSummary(klass.people)})
                      </Typography>
                    </>
                  }
                  people={klass.people}
                  disabled={disabled}
                  onChange={onChange}
                />
              }
            >
              <People
                people={klass.people}
                disabled={disabled}
                onChange={onChange}
              />
            </Collapsible>
          ))}
        </Collapsible>
      )}
      {teacherGroups.length > 0 && (
        <Collapsible
          defaultOpen
          title={
            <SectionTitle
              title={teacherGroups[0].name}
              people={teacherGroups.flatMap(({ people }) => people)}
            />
          }
        >
          {teacherGroups.map(group => (
            <Box key={group.name}>
              {group.people.length > 1 && (
                <AllCheckbox
                  label="All teachers"
                  people={group.people}
                  disabled={disabled}
                  onChange={onChange}
                />
              )}
              <People
                people={group.people}
                disabled={disabled}
                onChange={onChange}
              />
            </Box>
          ))}
        </Collapsible>
      )}
    </>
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
      <Groups
        groups={groups}
        disabled={isUpdating || sharing.isFetching}
        onChange={update}
      />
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
