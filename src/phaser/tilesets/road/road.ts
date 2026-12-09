import { flattenNumberValues } from "codeforlife/utils/object"

import * as tilesets from "../tilesets"
import { TILE_HEIGHT, TILE_WIDTH } from "../../globals"
import { type AssetUrls } from "../../assetUrls"

export const IDs = flattenNumberValues(tilesets.IDs.Road)
export type ID = (typeof IDs)[number]

type MakeKwArgs<GID extends ID> = Omit<
  tilesets.MakeKwArgs<GID>,
  "properties" | "imagewidth" | "imageheight" | "imagescale"
>

const make = <
  GID extends ID,
  F extends boolean,
  B extends boolean,
  L extends boolean,
  R extends boolean,
>(
  imageUrls: AssetUrls,
  {
    properties: {
      canDriveForwards,
      canDriveBackwards,
      canTurnLeft,
      canTurnRight,
    },
    ...kwArgs
  }: MakeKwArgs<GID> & {
    properties: {
      canDriveForwards: F
      canDriveBackwards: B
      canTurnLeft: L
      canTurnRight: R
    }
  },
) =>
  tilesets.make(imageUrls, {
    // roads are placed as grid-aligned objects whose rendered size must match a
    // tile slot.
    imagewidth: TILE_WIDTH,
    imageheight: TILE_HEIGHT,
    properties: [
      { name: "canDriveForwards", value: canDriveForwards, type: "bool" },
      { name: "canDriveBackwards", value: canDriveBackwards, type: "bool" },
      { name: "canTurnLeft", value: canTurnLeft, type: "bool" },
      { name: "canTurnRight", value: canTurnRight, type: "bool" },
    ] as const,
    ...kwArgs,
  })

export const makeCrossroads = <GID extends ID>(
  imageUrls: AssetUrls,
  kwArgs: MakeKwArgs<GID>,
) =>
  make(imageUrls, {
    properties: {
      canDriveForwards: true,
      canDriveBackwards: true,
      canTurnLeft: true,
      canTurnRight: true,
    },
    ...kwArgs,
  })

export const makeDeadEnd = <GID extends ID>(
  imageUrls: AssetUrls,
  kwArgs: MakeKwArgs<GID>,
) =>
  make(imageUrls, {
    properties: {
      canDriveForwards: false,
      canDriveBackwards: true,
      canTurnLeft: false,
      canTurnRight: false,
    },
    ...kwArgs,
  })

export const makeStraight = <GID extends ID>(
  imageUrls: AssetUrls,
  kwArgs: MakeKwArgs<GID>,
) =>
  make(imageUrls, {
    properties: {
      canDriveForwards: true,
      canDriveBackwards: true,
      canTurnLeft: false,
      canTurnRight: false,
    },
    ...kwArgs,
  })

export const makeTJunction = <GID extends ID>(
  imageUrls: AssetUrls,
  kwArgs: MakeKwArgs<GID>,
) =>
  make(imageUrls, {
    properties: {
      canDriveForwards: false,
      canDriveBackwards: true,
      canTurnLeft: true,
      canTurnRight: true,
    },
    ...kwArgs,
  })

export const makeTurn = <GID extends ID>(
  imageUrls: AssetUrls,
  kwArgs: MakeKwArgs<GID>,
) =>
  make(imageUrls, {
    properties: {
      canDriveForwards: false,
      canDriveBackwards: false,
      canTurnLeft: true,
      canTurnRight: true,
    },
    ...kwArgs,
  })

export const makeAll = <GID extends ID>(
  imageUrls: AssetUrls,
  {
    crossroads,
    deadEnd,
    straight,
    tJunction,
    turn,
  }: {
    crossroads: MakeKwArgs<GID>
    deadEnd: MakeKwArgs<GID>
    straight: MakeKwArgs<GID>
    tJunction: MakeKwArgs<GID>
    turn: MakeKwArgs<GID>
  },
) => ({
  crossroads: makeCrossroads(imageUrls, crossroads),
  deadEnd: makeDeadEnd(imageUrls, deadEnd),
  straight: makeStraight(imageUrls, straight),
  tJunction: makeTJunction(imageUrls, tJunction),
  turn: makeTurn(imageUrls, turn),
})
