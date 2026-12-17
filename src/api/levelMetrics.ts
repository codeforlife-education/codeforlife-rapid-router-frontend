import api from "."

export type CreateLevelMetricsArg = (
  | {
      /** The default level's group, as the API names it (see
       * `API_DEFAULT_LEVEL_GROUPS`). */
      group: string
      /** The default level's number within its group. */
      number: number
    }
  | {
      /** The custom level's id. */
      custom_level: number
    }
) & {
  score: number
  /** Seconds since the level was opened or the last attempt was submitted. */
  time_spent: number
}
export type CreateLevelMetricsResult = null

const levelMetricsApi = api.injectEndpoints({
  endpoints: build => ({
    createLevelMetrics: build.mutation<
      CreateLevelMetricsResult,
      CreateLevelMetricsArg
    >({
      query: body => ({ url: "level-metrics/", method: "POST", body }),
    }),
  }),
})

export default levelMetricsApi
export const { useCreateLevelMetricsMutation } = levelMetricsApi
