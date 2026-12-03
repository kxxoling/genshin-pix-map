// Where a point sits vertically: on the surface, on a floor of a layered location, or underground
// elsewhere. Pure logic: no React and no renderer.

// The slice of a point the level rules read
export type LevelPoint = {
  iconSign?: number
  z?: number
  groupId?: number
  floorId?: number
}

// A floor's own map: an image placed over the base map. The corners are in game coords; the
// image is stretched to the rectangle where the two differ
export type FloorOverlayDef = {
  file: string
  left: number
  top: number
  right: number
  bottom: number
}

// A layered location and its floors as the snapshot defines them (floors.json), in the order the
// snapshot lists them, top floor first
export type FloorDef = {
  id: number
  name: string
  short?: string
  overlay?: FloorOverlayDef
  /** The points that open the floor: what the official entrance guide highlights */
  entrances?: readonly number[]
}
export type FloorGroupDef = {
  id: number
  name: string
  floors: FloorDef[]
  /** Where the official map puts the location's entrance marker, in game coords; [0, 0] when it has none */
  entrance?: readonly [number, number]
}

// One floor of a layered location
export type Floor = {
  id: number
  name: string
  code: string
  overlay?: FloorOverlayDef
  /** The points that open the floor, empty where the snapshot names none */
  entrances: readonly number[]
}

// The floors of one layered location, top floor first. `entrance` is where the location is
// entered from the surface, as a marker of its own; null where the official map has none
export type FloorSet = {
  groupId: number
  floors: readonly Floor[]
  entrance: { x: number; y: number } | null
}

export type Level =
  // Above ground; `below` is the layered location underneath, where there is one
  | { kind: 'surface'; below?: FloorSet }
  // A floor of a layered location; `position` counts from the top floor, starting at 1
  | { kind: 'floor'; set: FloorSet; floor: Floor; position: number }
  // Underground outside every layered location; `layer` is the depth layer where it has one
  | { kind: 'underground'; layer?: number }

const CN_DIGITS = '一二三四五六七八九十'

// How many depth layers underwater points are stamped with (z: upper, middle, lower)
export const DEPTH_LAYERS = 3

// The level code a floor's names carry, "B2" for the second floor down: read off the short name
// or the name. Undefined when neither carries one; the official definitions leave floors
// without a code (梅洛彼得堡·监舍区).
export function namedFloorCode(def: Pick<FloorDef, 'name' | 'short'>): string | undefined {
  const short = def.short ?? ''
  if (/^[BL]\d+$/i.test(short)) {
    return short.toUpperCase()
  }
  const name = def.name ?? ''
  const latin = name.match(/-?B(\d+)$/i)
  if (latin) {
    return `B${Number(latin[1])}`
  }
  const chinese = name.match(/([一二三四五六七八九十])层$/)
  if (chinese) {
    return `B${CN_DIGITS.indexOf(chinese[1]) + 1}`
  }
  return undefined
}

// The code of a floor whose names carry none: the lowest number none of its location's floors
// has. In order that is the floor's position, which is how the official map numbers floors;
// the codes of a location's floors do not always follow the order they are listed in
function freeFloorCode(taken: ReadonlySet<string>): string {
  let number = 1
  while (taken.has(`B${number}`)) {
    number++
  }
  return `B${number}`
}

// The official map calls a point underground whenever it carries an icon sign
export function isUnderground(point: LevelPoint): boolean {
  return Boolean(point.iconSign)
}

// Where a floor's own map lies in the world (zoom-0 px): game coords plus the map's origin
export function floorOverlayRect(
  overlay: FloorOverlayDef,
  origin: readonly [number, number],
): { x: number; y: number; width: number; height: number } {
  return {
    x: overlay.left + origin[0],
    y: overlay.top + origin[1],
    width: overlay.right - overlay.left,
    height: overlay.bottom - overlay.top,
  }
}

// The floors the snapshot names no entrance for
const NO_ENTRANCES: readonly number[] = []

// Floors of every layered location on a map. The definitions give names, codes and order;
// whatever the points know beyond them (a floor without a definition, or every floor when the
// snapshot has no definitions at all) is appended in id order. A floor without a code gets the
// lowest number free in its location. Without definitions the order is therefore an approximation.
export function buildFloorSets(
  points: readonly LevelPoint[],
  defs?: readonly FloorGroupDef[] | null,
): ReadonlyMap<number, FloorSet> {
  const sets = new Map<number, FloorSet>()
  // The codes a location's floors have taken, for the ones that get theirs by number
  const takenByGroup = new Map<number, Set<string>>()
  for (const def of defs ?? []) {
    const named = def.floors.map((floor) => namedFloorCode(floor))
    // Every named code first, so that a floor without one never takes a sibling's
    const taken = new Set(named.filter((code) => code !== undefined))
    takenByGroup.set(def.id, taken)
    sets.set(def.id, {
      groupId: def.id,
      // [0, 0] is how the snapshot says the official map has no entrance marker for the location
      entrance:
        def.entrance && (def.entrance[0] !== 0 || def.entrance[1] !== 0)
          ? { x: def.entrance[0], y: def.entrance[1] }
          : null,
      floors: def.floors.map((floor, index) => {
        const code = named[index] ?? freeFloorCode(taken)
        taken.add(code)
        return {
          id: floor.id,
          name: floor.name,
          code,
          entrances: floor.entrances ?? NO_ENTRANCES,
          ...(floor.overlay ? { overlay: floor.overlay } : {}),
        }
      }),
    })
  }

  // Floors the definitions do not list, per location
  const unlisted = new Map<number, Set<number>>()
  for (const p of points) {
    if (p.groupId === undefined || p.floorId === undefined) continue
    const known = sets.get(p.groupId)?.floors.some((floor) => floor.id === p.floorId) ?? false
    if (known) continue
    let floors = unlisted.get(p.groupId)
    if (!floors) {
      floors = new Set<number>()
      unlisted.set(p.groupId, floors)
    }
    floors.add(p.floorId)
  }
  for (const [groupId, floorIds] of unlisted) {
    const defined = sets.get(groupId)
    const known = defined?.floors ?? []
    const taken = takenByGroup.get(groupId) ?? new Set<string>()
    const extra = [...floorIds]
      .sort((a, b) => a - b)
      .map((id) => {
        const code = freeFloorCode(taken)
        taken.add(code)
        return { id, name: '', code, entrances: NO_ENTRANCES }
      })
    sets.set(groupId, {
      groupId,
      floors: [...known, ...extra],
      entrance: defined?.entrance ?? null,
    })
  }
  return sets
}

export function levelOf(point: LevelPoint, sets: ReadonlyMap<number, FloorSet>): Level {
  const set = point.groupId !== undefined ? sets.get(point.groupId) : undefined
  if (!isUnderground(point)) {
    return set ? { kind: 'surface', below: set } : { kind: 'surface' }
  }
  const position = set?.floors.findIndex((floor) => floor.id === point.floorId) ?? -1
  if (set && position >= 0) {
    return { kind: 'floor', set, floor: set.floors[position], position: position + 1 }
  }
  return { kind: 'underground', layer: point.z || undefined }
}

// How a floor is named in a line: by its code and name where it has a name, otherwise by its
// position among the location's floors. The one floor of a location has no position to speak of
export function floorHeading(
  floor: Pick<Floor, 'code' | 'name'>,
  position: number,
  count: number,
): string {
  if (floor.name) {
    return `Underground · ${floor.code} ${floor.name}`
  }
  return count > 1 ? `Underground · floor ${position} of ${count}` : 'Underground'
}

// ---- Areas: what the map is showing ----

// The top-level label group of every teleport point (传送点): waypoints, statues, domains and
// the like. Tapping one of them switches the map to the area it is in, as it does in the game.
export const TELEPORT_GROUP_ID = 1

// The area on view: the surface (null), or one floor of one layered location, as "groupId:floorId"
export type Area = string | null

export function floorArea(groupId: number, floorId: number): string {
  return `${groupId}:${floorId}`
}

export function areaGroupId(area: string): number {
  return Number(area.slice(0, area.indexOf(':')))
}

export function areaFloorId(area: string): number {
  return Number(area.slice(area.indexOf(':') + 1))
}

// What a marker is as far as areas go: the floor it sits on, where it has one
export type AreaMarker = { underground: boolean; area?: string }

// Whether two areas are floors of the same layered location
export function sameLocation(a: string, b: string): boolean {
  return areaGroupId(a) === areaGroupId(b)
}

// How much of a marker shows while a floor is on view. The map has no floor image, so the markers
// are all there is to show what a floor holds, and a floor can hold a single marker: the other
// floors of the location therefore stay plainly visible, as the way to those floors. The surface
// fades (it is the way back up) and the rest of the underground more.
export function areaShare(marker: AreaMarker, area: Area): number {
  if (area === null || marker.area === area) {
    return 1
  }
  if (marker.area !== undefined && sameLocation(marker.area, area)) {
    return 0.65
  }
  return marker.underground ? 0.15 : 0.3
}

// Underground markers are drawn darker than the rest to tell them apart, except in the location
// on view: there every marker is underground, and what sets the floors of that location apart
// from the rest is that they keep their colour. So they stay recognisable as the way to
// those floors.
export function isDimmed(marker: AreaMarker, area: Area): boolean {
  if (!marker.underground || marker.area === area) {
    return false
  }
  return area === null || marker.area === undefined || !sameLocation(marker.area, area)
}
