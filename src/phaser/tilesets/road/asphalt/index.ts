import { flattenNumberValues } from "codeforlife/utils/object"

import * as road from "../road"
import * as tilesets from "../../tilesets"

const _IDs = tilesets.IDs.Road.Asphalt
export const IDs = flattenNumberValues(_IDs)
export type ID = (typeof IDs)[number]

export const { crossroads, deadEnd, straight, tJunction, turn } =
  road.makeAll<ID>(
    import.meta.glob<string>("./**/*.svg", {
      eager: true,
      query: "?url",
      import: "default",
    }),
    {
      crossroads: {
        image: "./crossroads.svg",
        firstgid: _IDs.CROSSROADS,
      },
      deadEnd: {
        image: "./dead_end.svg",
        firstgid: _IDs.DEAD_END,
      },
      straight: {
        image: "./straight.svg",
        firstgid: _IDs.STRAIGHT,
      },
      tJunction: {
        image: "./t_junction.svg",
        firstgid: _IDs.T_JUNCTION,
      },
      turn: {
        image: "./turn.svg",
        firstgid: _IDs.TURN,
      },
    },
  )

export default [crossroads, deadEnd, straight, tJunction, turn]
