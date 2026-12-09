import { flattenNumberValues } from "codeforlife/utils/object"

import * as obstacles from "../obstacles"
import * as tilesets from "../../tilesets"

const _IDs = tilesets.IDs.Obstacles.Animal
export const IDs = flattenNumberValues(_IDs)
export type ID = (typeof IDs)[number]

const make = <
  GID extends ID,
  Props extends obstacles.PropertyValues = obstacles.PropertyValues<false>,
>(
  kwArgs: obstacles.MakeKwArgs<GID, Props>,
) =>
  obstacles.make(
    import.meta.glob<string>("./**/*.svg", {
      eager: true,
      query: "?url",
      import: "default",
    }),
    kwArgs,
  )

export const cow = make({
  image: "./cow.svg",
  firstgid: _IDs.COW,
  tilescale: 0.75,
})

export const pigeon = make({
  image: "./pigeon.svg",
  firstgid: _IDs.PIGEON,
  tilescale: 0.5,
})

export default [cow, pigeon]
