import { flattenNumberValues } from "codeforlife/utils/object"

import * as tilesets from "../tilesets"
import { type AssetUrls } from "../../assetUrls"

export const IDs = flattenNumberValues(tilesets.IDs.Scenery)
export type ID = (typeof IDs)[number]

export type MakeKwArgs<GID extends ID> = tilesets.MakeKwArgs<GID>

export const make = <GID extends ID>(
  imageUrls: AssetUrls,
  kwArgs: MakeKwArgs<GID>,
) => tilesets.make(imageUrls, kwArgs)
