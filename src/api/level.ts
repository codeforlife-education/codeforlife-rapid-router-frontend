import { type Model, buildUrl, modelUrls } from "codeforlife/utils/api"

import type { BlockToolboxEntry } from "../blockly/blocks"
import type { ExportedOrthogonalTilemap } from "../phaser/tilemaps"
import api from "."

/** A level, as the play page and its components see it. */
export type Level = Model<
  number,
  {
    name: string
    description: string
    hint: string
    mode: "blockly" | "blocklyAndPython" | "python"
    blockly_toolbox_block_types: BlockToolboxEntry[]
    tilemap: ExportedOrthogonalTilemap
  }
>

export type CustomLevel = Level & {
  subtitle: string
  max_fuel: number
  /** Whether the logged-in user owns it (and so can change it). */
  owned: boolean
  needs_approval: boolean
}

/** A custom level, as listed in the level editor's Load dialog. */
export type CustomLevelSummary = Pick<
  CustomLevel,
  "id" | "name" | "needs_approval"
> & {
  owner: string
}

const customLevelUrls = modelUrls("custom-levels/", "custom-levels/<id>/")

export type RetrieveCustomLevelResult = CustomLevel
export type RetrieveCustomLevelArg = CustomLevel["id"]

export type ListCustomLevelsResult = { levels: CustomLevelSummary[] }
/** The user's own levels, or the levels shared with them. */
export type ListCustomLevelsArg = { scope: "owned" | "shared" }

/** What the editor saves: the API works out the rest. */
export type SaveCustomLevelData = Pick<
  CustomLevel,
  | "name"
  | "subtitle"
  | "description"
  | "hint"
  | "mode"
  | "blockly_toolbox_block_types"
  | "max_fuel"
  | "tilemap"
>
export type CreateCustomLevelArg = SaveCustomLevelData
export type CreateCustomLevelResult = Pick<CustomLevel, "id">
export type UpdateCustomLevelArg = Pick<CustomLevel, "id"> & SaveCustomLevelData
export type UpdateCustomLevelResult = Pick<CustomLevel, "id">
export type DestroyCustomLevelArg = CustomLevel["id"]
export type DestroyCustomLevelResult = null

/** Someone a level can be shared with. */
export type SharingRecipient = {
  /** Their user id. */
  id: number
  name: string
  /** Whether the level is shared with them. */
  shared: boolean
  /** Whether it can't be unshared from them (a student's teacher). */
  always_shared: boolean
}

/** Who a level can be shared with: a class's students, or teachers. */
export type SharingGroup = {
  kind: "class" | "teachers"
  name: string
  people: SharingRecipient[]
}

export type RetrieveCustomLevelSharingResult = {
  can_share: boolean
  /** Why the user can't share the level, if they can't. */
  reason: string | null
  groups: SharingGroup[]
}
export type RetrieveCustomLevelSharingArg = CustomLevel["id"]
export type UpdateCustomLevelSharingResult = RetrieveCustomLevelSharingResult
export type UpdateCustomLevelSharingArg = {
  id: CustomLevel["id"]
  action: "share" | "unshare"
  /** The user ids of the people to share it with or unshare it from. */
  recipients: SharingRecipient["id"][]
}

const detailUrl = (id: CustomLevel["id"]) =>
  buildUrl(customLevelUrls.detail, { url: { id } })

const sharingUrl = (id: CustomLevel["id"]) => `${detailUrl(id)}sharing/`

const levelApi = api.injectEndpoints({
  endpoints: build => ({
    retrieveCustomLevel: build.query<
      RetrieveCustomLevelResult,
      RetrieveCustomLevelArg
    >({
      query: id => ({ url: detailUrl(id), method: "GET" }),
      providesTags: (_result, _error, id) => [{ type: "Level", id }],
    }),
    listCustomLevels: build.query<ListCustomLevelsResult, ListCustomLevelsArg>({
      query: search => ({
        url: buildUrl(customLevelUrls.list, { search }),
        method: "GET",
      }),
      providesTags: [{ type: "Level", id: "LIST" }],
    }),
    createCustomLevel: build.mutation<
      CreateCustomLevelResult,
      CreateCustomLevelArg
    >({
      query: body => ({ url: customLevelUrls.list, method: "POST", body }),
      invalidatesTags: [{ type: "Level", id: "LIST" }],
    }),
    updateCustomLevel: build.mutation<
      UpdateCustomLevelResult,
      UpdateCustomLevelArg
    >({
      query: ({ id, ...body }) => ({ url: detailUrl(id), method: "PUT", body }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Level", id },
        { type: "Level", id: "LIST" },
      ],
    }),
    destroyCustomLevel: build.mutation<
      DestroyCustomLevelResult,
      DestroyCustomLevelArg
    >({
      query: id => ({ url: detailUrl(id), method: "DELETE" }),
      invalidatesTags: (_result, _error, id) => [
        { type: "Level", id },
        { type: "Level", id: "LIST" },
      ],
    }),
    retrieveCustomLevelSharing: build.query<
      RetrieveCustomLevelSharingResult,
      RetrieveCustomLevelSharingArg
    >({
      query: id => ({ url: sharingUrl(id), method: "GET" }),
    }),
    updateCustomLevelSharing: build.mutation<
      UpdateCustomLevelSharingResult,
      UpdateCustomLevelSharingArg
    >({
      query: ({ id, ...body }) => ({
        url: sharingUrl(id),
        method: "POST",
        body,
      }),
      // The API answers with the updated sharing: show it straight away.
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled
          void dispatch(
            levelApi.util.upsertQueryData(
              "retrieveCustomLevelSharing",
              id,
              data,
            ),
          )
        } catch {
          // The component shows the error.
        }
      },
    }),
  }),
})

export default levelApi
export const {
  useRetrieveCustomLevelQuery,
  useListCustomLevelsQuery,
  useCreateCustomLevelMutation,
  useUpdateCustomLevelMutation,
  useDestroyCustomLevelMutation,
  useRetrieveCustomLevelSharingQuery,
  useUpdateCustomLevelSharingMutation,
} = levelApi
