import type { Action, ThunkAction } from "@reduxjs/toolkit"
import { apiStatusMiddleware, logoutMiddleware } from "codeforlife/middlewares"
import { apiStatusSlice } from "codeforlife/slices"
import { combineSlices } from "@reduxjs/toolkit"
import { makeStore } from "codeforlife/utils/store"

import { gameSlice, sessionSlice, settingsSlice } from "./slices"
import api from "../api"
import { settingsMiddleware } from "./middlewares"

// `combineSlices` automatically combines the reducers using
// their `reducerPath`s, therefore we no longer need to call `combineReducers`.
const reducer = combineSlices(
  api,
  apiStatusSlice,
  gameSlice,
  settingsSlice,
  sessionSlice,
)

// Infer the `RootState` type from the root reducer
export type RootState = ReturnType<typeof reducer>

const store = makeStore({
  reducer,
  // `apiStatusMiddleware` handles API errors at a macro level:
  // https://redux-toolkit.js.org/rtk-query/usage/error-handling#handling-errors-at-a-macro-level
  middlewares: [
    api.middleware,
    apiStatusMiddleware,
    logoutMiddleware,
    settingsMiddleware,
  ],
})

export default store
export type AppStore = typeof store
export type AppDispatch = AppStore["dispatch"]
export type AppThunk<ThunkReturnType = void> = ThunkAction<
  ThunkReturnType,
  RootState,
  unknown,
  Action
>
