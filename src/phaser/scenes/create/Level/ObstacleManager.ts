import Phaser from "phaser"

import * as layers from "../../../layers"
import * as tilesets from "../../../tilesets"
import BaseRoadObjectManager, { type Placed } from "./BaseRoadObjectManager"
import { Events } from "../../../globals"
import type { default as Level } from "."

type VariantKey =
  | keyof layers.objectGroup.objects.StraightRotationVariants
  | keyof layers.objectGroup.objects.DiagonalRotationVariants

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
  /**
   * Persistent 2D array [row][col] of all placed obstacles.
   * `null` means no obstacle has been placed at that position.
   */
  private readonly _obstacles: (Placed<
    tilesets.obstacles.ID,
    VariantKey
  > | null)[][] = Array.from({ length: this.level.tilemap.height }, () =>
    Array.from({ length: this.level.tilemap.width }, () => null),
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
   * Straight/dead-end roads only allow facing along their own axis; turns,
   * T-junctions, and crossroads allow any of the 4 cardinal facings.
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
      return id === tilesets.IDs.Obstacles.TrafficLight.RED
        ? ["left", "top"]
        : ["topLeft"]
    if (roadId === roadIds.Turn.TOP_RIGHT)
      return id === tilesets.IDs.Obstacles.TrafficLight.RED
        ? ["top", "right"]
        : ["topRight"]
    if (roadId === roadIds.Turn.BOTTOM_LEFT)
      return id === tilesets.IDs.Obstacles.TrafficLight.RED
        ? ["left", "bottom"]
        : ["bottomLeft"]
    if (roadId === roadIds.Turn.BOTTOM_RIGHT)
      return id === tilesets.IDs.Obstacles.TrafficLight.RED
        ? ["right", "bottom"]
        : ["bottomRight"]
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

  protected validVariantKeys(
    tile: Phaser.Types.Tilemaps.Tile,
    id: tilesets.obstacles.ID,
  ) {
    if (!this.isRoad(tile)) return this.isAnimal(id) ? GRASS_VARIANT_KEYS : []
    return this.roadIdToVariantKeys(this.roadId(tile), id)
  }

  /**
   * Checks if an obstacle can be placed on the given tile: it must have no
   * endpoint or obstacle on it already, and be a road tile - except for an
   * animal, which can also stand on the grass (as in legacy, where it's only
   * scenery: the character never reaches it).
   */
  protected canPlace(
    tile: Phaser.Types.Tilemaps.Tile,
    id: tilesets.obstacles.ID,
  ): boolean {
    return (
      (this.isRoad(tile) || this.isAnimal(id)) &&
      !this.level.endpoint.isOccupied(tile) &&
      this._obstacles[tile.row][tile.col] === null
    )
  }

  protected getPlaced(tile: Phaser.Types.Tilemaps.Tile) {
    return this._obstacles[tile.row][tile.col]
  }

  protected place(
    tile: Phaser.Types.Tilemaps.Tile,
    id: tilesets.obstacles.ID,
    variantKey: VariantKey,
  ) {
    const factory = this.getFactory(id, variantKey)
    if (!factory) return

    const obj = this.level.addObject("ObjectGroup.OBSTACLES", factory(tile))
    this._obstacles[tile.row][tile.col] = { id, variantKey, obj }
  }

  protected remove(tile: Phaser.Types.Tilemaps.Tile) {
    const obstacle = this._obstacles[tile.row][tile.col]
    if (!obstacle) return

    if (this.selected && this.sameKey(this.selected, tile)) this.deselect()
    this._obstacles[tile.row][tile.col] = null
    this.level.destroyObject("ObjectGroup.OBSTACLES", obstacle.obj)
  }

  /**
   * Keeps the obstacle on a tile whose road just changed facing a valid way:
   * if its facing is no longer valid, it's turned to the first valid one, or
   * deleted if there's none (e.g. a traffic light whose road was deleted). An
   * animal whose road was deleted stays, on the grass.
   */
  private fitToRoad(tile: Phaser.Types.Tilemaps.Tile) {
    const obstacle = this._obstacles[tile.row][tile.col]
    if (!obstacle) return

    const validKeys = this.validVariantKeys(tile, obstacle.id)
    if (validKeys.includes(obstacle.variantKey)) return

    const wasSelected = !!this.selected && this.sameKey(this.selected, tile)
    this.remove(tile)
    if (validKeys.length === 0) return

    this.place(tile, obstacle.id, validKeys[0])
    if (wasSelected) this.select(tile)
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
    for (const tile of [{ col, row }, ...variant.crossoverTiles]) {
      if (this._obstacles[tile.row][tile.col] !== null) this.remove(tile)
    }
  }
}
