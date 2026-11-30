import type { Level } from '@/data/floors'
import { areaFloorId, areaGroupId, DEPTH_LAYERS, floorArea } from '@/data/floors'
import { useMapUiStore } from '@/state/map-store'
import { FloorSwitcher } from './floor-switcher'

const LINE = 'text-xs leading-5 text-neutral-300'

type MarkerLevelProps = {
  level: Level
  // Picking a floor of the marker's location puts that floor on view
  onPickFloor: (area: string) => void
}

// "Underground · floor 2 of 6": how a floor is named in a line, counted from the top floor
export function floorHeading(position: number, count: number): string {
  return `Underground · floor ${position} of ${count}`
}

// Where the selected marker sits, in one line, followed by the floors of the layered location it
// is on or stands above, as buttons to move between them. A marker with nothing underneath it
// gets no line at all.
export function MarkerLevel({ level, onPickFloor }: MarkerLevelProps) {
  const activeArea = useMapUiStore((s) => s.activeArea)

  if (level.kind === 'underground') {
    return (
      <p className={LINE}>
        Underground
        {level.layer ? (
          <span className="text-neutral-400">
            {' '}
            · layer {level.layer} of {DEPTH_LAYERS}
          </span>
        ) : null}
      </p>
    )
  }

  const location = level.kind === 'floor' ? level.set : level.below
  if (!location) {
    return null
  }
  const floors = location.floors
  const heading =
    level.kind === 'floor'
      ? floorHeading(level.position, floors.length)
      : `Surface · ${floors.length} ${floors.length === 1 ? 'floor' : 'floors'} below`
  // The floor on view is the current one, not the marker's own: the buttons say where the map is
  // and where a click takes it
  const currentId =
    activeArea !== null && areaGroupId(activeArea) === location.groupId
      ? areaFloorId(activeArea)
      : undefined

  return (
    <div className="flex flex-col gap-1">
      <p className={LINE}>{heading}</p>
      <FloorSwitcher
        floors={floors}
        currentId={currentId}
        onPick={(floor) => onPickFloor(floorArea(location.groupId, floor.id))}
      />
    </div>
  )
}
