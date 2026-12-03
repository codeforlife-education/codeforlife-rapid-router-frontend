import { ApiErrorDialog, SessionDialogs } from "codeforlife/features"
import { type FC } from "react"
import { navigateToLegacy } from "codeforlife/utils/legacy"

import { getCurrentLevelsPath } from "../routes/paths"
import { useRetrieveSessionQuery } from "../api/session"

const AppDialogs: FC = () => {
  const { data } = useRetrieveSessionQuery()
  const user = data?.user

  return (
    <>
      {user && (
        <SessionDialogs
          screentimeWarningTimeout={data.screentime_warning_timeout}
          onInactiveTimeout={() => navigateToLegacy(getCurrentLevelsPath())}
        />
      )}
      <ApiErrorDialog userType={user?.type} />
    </>
  )
}

export default AppDialogs
