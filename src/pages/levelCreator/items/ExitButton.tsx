import { ExitToApp as ExitToAppIcon } from "@mui/icons-material"
import { type FC } from "react"
import { navigateToLegacy } from "codeforlife/utils/legacy"

import {
  ButtonItem,
  type ButtonItemProps,
} from "../../../components/miniDrawers"
import paths from "../../../routes/paths"

export interface ExitButtonProps
  extends Pick<ButtonItemProps, "isDrawerOpen"> {}

const ExitButton: FC<ExitButtonProps> = ({ isDrawerOpen }) => (
  <ButtonItem
    isDrawerOpen={isDrawerOpen}
    text="Exit"
    icon={<ExitToAppIcon />}
    onClick={() => navigateToLegacy(paths.rapidRouter.levels)}
  />
)

export default ExitButton
