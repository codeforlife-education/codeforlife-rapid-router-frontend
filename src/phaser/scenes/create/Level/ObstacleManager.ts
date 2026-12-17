import Phaser from "phaser"
import type { TiledProperty } from "tiled-types"

import * as layers from "../../../layers"
import * as tilesets from "../../../tilesets"
import BaseRoadObjectManager, { type Placed } from "./BaseRoadObjectManager"
import { Events } from "../../../globals"
import type { default as Level } from "."

type VariantKey =
  | keyof layers.objectGroup.objects.StraightRotationVariants
  | keyof layers.objectGroup.objects.DiagonalRotationVariants

/** The side of its tile a traffic light stands on. */
type Side = keyof layers.objectGroup.objects.StraightRotationVariants

type PlacedObstacle = Placed<tilesets.obstacles.ID, VariantKey>

/**
 * Identifies a placed obstacle: its tile, plus the side for a traffic light
 * (a tile can have one light on each side). A key without a side means the
 * tile's animal, or - when just asking whether a tile is occupied - anything
 * on it.
 */
type Key = Phaser.Types.Tilemaps.Tile & { side?: Side }

/** What's placed on a tile: one animal, or up to one light per side. */
type Cell = {
  animal: PlacedObstacle | null
  lights: Partial<Record<Side, PlacedObstacle>>
}

const ANIMAL_IDS: readonly number[] = tilesets.obstacles.animal.IDs

/**
 * The facings of an animal on the grass, where there's no road to line up
 * with. "top" comes first because legacy drew off-road animals unrotated.
 */
const GRASS_VARIANT_KEYS: VariantKey[] = ["top", "right", "bottom", "left"]

export default class extends BaseRoadObjectManager<
  layers.objectGroup.objects.obstacles.Name,
  tilesets.obstacles.ID,
  VariantKey
> {
  /** Persistent 2D array [row][col] of what's placed on each tile. */
  private readonly _cells: Cell[][] = Array.from(
    { length: this.level.tilemap.height },
    () =>
      Array.from({ length: this.level.tilemap.width }, () => ({
        animal: null,
        lights: {},
      })),
  )

  constructor(level: Level) {
    super(level)

    this.registerEventListeners(level)
  }

  private registerEventListeners({ game, events }: Level) {
    const onAddRoad: Phaser.Events.AddRoad = (...args) =>
      this.onAddRoad(...args)
    game.events.on(Events.ADD_ROAD, onAddRoad)

    const onDeleteRoad: Phaser.Events.DeleteRoad = (...args) =>
      this.onDeleteRoad(...args)
    game.events.on(Events.DELETE_ROAD, onDeleteRoad)

    const onAddEndpoint: Phaser.Events.AddEndpoint = (...args) =>
      this.onAddEndpoint(...args)
    game.events.on(Events.ADD_ENDPOINT, onAddEndpoint)

    events.on(Phaser.Scenes.Events.SHUTDOWN, () => {
      game.events.off(Events.ADD_ROAD, onAddRoad)
      game.events.off(Events.DELETE_ROAD, onDeleteRoad)
      game.events.off(Events.ADD_ENDPOINT, onAddEndpoint)
    })
  }

  private isAnimal(id: tilesets.obstacles.ID) {
    return ANIMAL_IDS.includes(id)
  }

  private cell({ row, col }: Phaser.Types.Tilemaps.Tile) {
    return this._cells[row][col]
  }

  private lightsOn(tile: Phaser.Types.Tilemaps.Tile) {
    return Object.entries(this.cell(tile).lights) as [Side, PlacedObstacle][]
  }

  protected get box() {
    return "obstacles" as const
  }

  protected getFactory(id: tilesets.obstacles.ID, variantKey: VariantKey) {
    const factory = layers.objectGroup.objects.getFactory<
      layers.objectGroup.objects.obstacles.Name,
      tilesets.obstacles.ID,
      VariantKey
    >(id)

    if (factory) return factory[variantKey]
  }

  private roadId(tile: Phaser.Types.Tilemaps.Tile) {
    return this.level.road.dirsToId(this.level.road.dirs(tile))
  }

  /**
   * Returns the facing variant keys that are valid for the given road shape.
   * An animal faces along a straight road or dead end, and across a turn; a
   * traffic light can stand on any side of the tile the road comes in from.
   *
   * Variants are ordered in a clockwise direction starting from left:
   * 1. Left
   * 2. Top Left
   * 3. Top
   * 4. Top Right
   * 5. Right
   * 6. Bottom Right
   * 7. Bottom
   * 8. Bottom Left
   */
  private roadIdToVariantKeys(
    roadId: layers.tile.data.RoadID,
    id: tilesets.obstacles.ID,
  ): VariantKey[] {
    const roadIds = this.level.road.ids
    const isAnimal = this.isAnimal(id)
    // Dead end
    if (roadId === roadIds.DeadEnd.LEFT) return ["left"]
    if (roadId === roadIds.DeadEnd.RIGHT) return ["right"]
    if (roadId === roadIds.DeadEnd.TOP) return ["top"]
    if (roadId === roadIds.DeadEnd.BOTTOM) return ["bottom"]
    // Straight
    if (roadId === roadIds.Straight.HORIZONTAL) return ["left", "right"]
    if (roadId === roadIds.Straight.VERTICAL) return ["top", "bottom"]
    // Turn
    if (roadId === roadIds.Turn.TOP_LEFT)
      return isAnimal ? ["topLeft"] : ["left", "top"]
    if (roadId === roadIds.Turn.TOP_RIGHT)
      return isAnimal ? ["topRight"] : ["top", "right"]
    if (roadId === roadIds.Turn.BOTTOM_LEFT)
      return isAnimal ? ["bottomLeft"] : ["left", "bottom"]
    if (roadId === roadIds.Turn.BOTTOM_RIGHT)
      return isAnimal ? ["bottomRight"] : ["right", "bottom"]
    // T-junction
    if (roadId === roadIds.TJunction.LEFT_RIGHT_BOTTOM)
      return ["left", "right", "bottom"]
    if (roadId === roadIds.TJunction.TOP_LEFT_BOTTOM)
      return ["left", "top", "bottom"]
    if (roadId === roadIds.TJunction.TOP_LEFT_RIGHT)
      return ["left", "top", "right"]
    if (roadId === roadIds.TJunction.TOP_RIGHT_BOTTOM)
      return ["top", "right", "bottom"]
    // Crossroads
    if (roadId === roadIds.CROSSROADS) return ["left", "top", "right", "bottom"]

    return []
  }

  private isRoad(tile: Phaser.Types.Tilemaps.Tile) {
    return this.level.road.dirs(tile).size > 0
  }

  /**
   * The facings the obstacle `id` can take on the tile: for an animal, any
   * that suit the road (or the grass); for a traffic light, the road's sides
   * that don't have a light yet - plus the side of the light `tile` itself
   * identifies, so it can stay where it is.
   */
  protected validVariantKeys(tile: Key, id: tilesets.obstacles.ID) {
    if (!this.isRoad(tile)) return this.isAnimal(id) ? GRASS_VARIANT_KEYS : []

    const keys = this.roadIdToVariantKeys(this.roadId(tile), id)
    if (this.isAnimal(id)) return keys

    const { lights } = this.cell(tile)
    return keys.filter(side => !lights[side as Side] || side === tile.side)
  }

  /**
   * Checks if an obstacle can be placed on the given tile: it must have no
   * endpoint on it, and room for the obstacle. An animal needs the tile to
   * itself, and can also stand on the grass (as in legacy, where it's only
   * scenery: the character never reaches it). A traffic light needs a road
   * tile with no animal and a side free.
   */
  protected canPlace(tile: Key, id: tilesets.obstacles.ID): boolean {
    if (this.level.endpoint.isOccupied(tile)) return false

    const { animal, lights } = this.cell(tile)
    if (animal) return false
    if (this.isAnimal(id)) return Object.keys(lights).length === 0
    return (
      this.validVariantKeys({ row: tile.row, col: tile.col }, id).length > 0
    )
  }

  protected getPlaced(key: Key): PlacedObstacle | null {
    const { animal, lights } = this.cell(key)
    if (key.side) return lights[key.side] ?? null
    return animal ?? Object.values(lights)[0] ?? null
  }

  /**
   * A tile can have several lights, so the one under the pointer is the one
   * meant. Anywhere else on a tile with lights is free to place another.
   */
  protected keyAt(pointer: Phaser.Input.Pointer, tile: Key): Key | null {
    const { animal } = this.cell(tile)
    if (animal) return { row: tile.row, col: tile.col }

    for (const [side, light] of this.lightsOn(tile)) {
      if (light.obj.getBounds().contains(pointer.worldX, pointer.worldY))
        return { row: tile.row, col: tile.col, side }
    }
    return null
  }

  protected keyFor(tile: Key, variantKey: VariantKey): Key {
    const { animal } = this.cell(tile)
    return animal
      ? { row: tile.row, col: tile.col }
      : { row: tile.row, col: tile.col, side: variantKey as Side }
  }

  protected sameKey(a: Key, b: Key) {
    return a.row === b.row && a.col === b.col && a.side === b.side
  }

  protected placedObjects() {
    const objects: { tile: Key; placed: PlacedObstacle }[] = []
    for (let row = 0; row < this.level.tilemap.height; row++) {
      for (let col = 0; col < this.level.tilemap.width; col++) {
        const tile = { row, col }
        const { animal } = this.cell(tile)
        if (animal) objects.push({ tile, placed: animal })
        for (const [, light] of this.lightsOn(tile))
          objects.push({ tile, placed: light })
      }
    }
    return objects
  }

  protected place(
    tile: Key,
    id: tilesets.obstacles.ID,
    variantKey: VariantKey,
    properties?: TiledProperty[],
  ) {
    const factory = this.getFactory(id, variantKey)
    if (!factory) return

    const cell = this.cell(tile)
    const obj = this.level.addObject("ObjectGroup.OBSTACLES", factory(tile))
    const placed = { id, variantKey, obj, properties }
    if (this.isAnimal(id)) cell.animal = placed
    else cell.lights[variantKey as Side] = placed
  }

  /** Removes the obstacle `key` identifies: a light, or the tile's animal. */
  protected remove(key: Key) {
    const cell = this.cell(key)
    const obstacle = key.side ? cell.lights[key.side] : cell.animal
    if (!obstacle) return

    if (this.selected && this.sameKey(this.selected, key)) this.deselect()
    if (key.side) delete cell.lights[key.side]
    else cell.animal = null
    this.level.destroyObject("ObjectGroup.OBSTACLES", obstacle.obj)
  }

  /** Removes everything placed on the tile. */
  private removeAll(tile: Phaser.Types.Tilemaps.Tile) {
    this.remove({ row: tile.row, col: tile.col })
    for (const [side] of this.lightsOn(tile))
      this.remove({ row: tile.row, col: tile.col, side })
  }

  /**
   * Loads a saved obstacle, unless it can't go where it was saved (e.g. its
   * light's side is already taken). Its facing is fitted to the tile if it no
   * longer suits it, and its other settings (e.g. timing) are kept.
   */
  fromExportedObject({
    gid,
    properties: [
      { value: variantKey },
      { value: row },
      { value: col },
      ...rest
    ],
  }: Parameters<
    BaseRoadObjectManager<
      layers.objectGroup.objects.obstacles.Name,
      tilesets.obstacles.ID,
      VariantKey
    >["fromExportedObject"]
  >[0]) {
    const tile = { row, col }
    if (!this.canPlace(tile, gid)) return

    const validKeys = this.validVariantKeys(tile, gid)
    const key = variantKey as VariantKey
    // A light keeps its side, which is what it means; an animal just faces
    // a valid way.
    if (!this.isAnimal(gid) && !validKeys.includes(key)) return
    this.place(
      tile,
      gid,
      validKeys.includes(key) ? key : validKeys[0],
      rest.length > 0 ? rest : undefined,
    )
  }

  /**
   * Keeps the obstacles on a tile whose road just changed facing a valid way.
   * An animal is turned to the first valid facing if its own no longer suits
   * the road (an animal whose road was deleted stays, on the grass). A light
   * whose side the road no longer comes in from moves to a free side, keeping
   * its settings, or is deleted if there's none.
   */
  private fitToRoad(tile: Phaser.Types.Tilemaps.Tile) {
    const { row, col } = tile
    const { animal } = this.cell(tile)
    const toFit: { key: Key; placed: PlacedObstacle }[] = animal
      ? [{ key: { row, col }, placed: animal }]
      : this.lightsOn(tile).map(([side, light]) => ({
          key: { row, col, side },
          placed: light,
        }))

    for (const { key, placed } of toFit) {
      if (this.validVariantKeys(key, placed.id).includes(placed.variantKey))
        continue

      const wasSelected = !!this.selected && this.sameKey(this.selected, key)
      this.remove(key)
      const validKeys = this.validVariantKeys({ row, col }, placed.id)
      if (validKeys.length === 0) continue

      this.place(key, placed.id, validKeys[0], placed.properties)
      if (wasSelected) this.select(this.keyFor(key, validKeys[0]))
    }
  }

  private onAddRoad: Phaser.Events.AddRoad = ({ row, col }) => {
    this.fitToRoad({ row, col })
  }

  private onDeleteRoad: Phaser.Events.DeleteRoad = tile => {
    this.fitToRoad(tile)
  }

  /**
   * When an endpoint is added, delete any obstacle on its main tile or any of
   * its crossover tiles.
   */
  private onAddEndpoint: Phaser.Events.AddEndpoint = ({
    col,
    row,
    variant,
  }) => {
    for (const tile of [{ col, row }, ...variant.crossoverTiles])
      this.removeAll(tile)
  }
}
