import api from "."

/** The logged-in user, as returned by the API's `session/` endpoint. */
export type SessionUser =
  | { id: number; type: "teacher"; is_admin: boolean }
  | { id: number; type: "student" | "indy" }

export type RetrieveSessionResult = {
  user: SessionUser | null
  screentime_warning_timeout: number | null
}
export type RetrieveSessionArg = void

const sessionApi = api.injectEndpoints({
  endpoints: build => ({
    /** Who's logged in (`user` is null if no one is). */
    retrieveSession: build.query<RetrieveSessionResult, RetrieveSessionArg>({
      query: () => ({ url: "session/", method: "GET" }),
    }),
  }),
})

export default sessionApi
export const { useRetrieveSessionQuery, useLazyRetrieveSessionQuery } =
  sessionApi
