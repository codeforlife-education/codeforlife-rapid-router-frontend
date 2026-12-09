import { flattenNumberValues } from "codeforlife/utils/object"

import * as scenery from "../scenery"
import * as tilesets from "../../tilesets"
import { type AssetUrls } from "../../../assetUrls"

export const IDs = flattenNumberValues(tilesets.IDs.Scenery.Building)
export type ID = (typeof IDs)[number]

export type MakeKwArgs<GID extends ID> = scenery.MakeKwArgs<GID>

export const make = <GID extends ID>(
  imageUrls: AssetUrls,
  kwArgs: MakeKwArgs<GID>,
) => scenery.make(imageUrls, kwArgs)
