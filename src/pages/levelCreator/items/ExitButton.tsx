import { ExitToApp as ExitToAppIcon } from "@mui/icons-material"
import { type FC } from "react"

import {
  ButtonItem,
  type ButtonItemProps,
} from "../../../components/miniDrawers"
import paths, { navigateToLegacy } from "../../../routes/paths"

export interface ExitButtonProps
  extends Pick<ButtonItemProps, "isDrawerOpen"> {}

const ExitButton: FC<ExitButtonProps> = ({ isDrawerOpen }) => (
  <ButtonItem
    isDrawerOpen={isDrawerOpen}
    text="Exit"
    icon={<ExitToAppIcon />}
    // Like legacy, exit to Rapid Router's level selection page.
    onClick={() => navigateToLegacy(paths.rapidRouter.levels)}
  />
)

export default ExitButton
