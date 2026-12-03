import type { ActiveFloor } from '@/components/map/use-active-floor'
import { floorArea, floorHeading } from '@/data/floors'
import { FloorSwitcher } from './floor-switcher'

type ActiveAreaPillProps = {
  active: ActiveFloor
  onPickFloor: (area: string) => void
  onSurface: () => void
}

// Names the floor on view and offers every floor of its location and the surface: the way from
// one floor to another once no marker is selected. Top center, where the game names the current
// area, and clear of everything else the app lays over the map.
export function ActiveAreaPill({ active, onPickFloor, onSurface }: ActiveAreaPillProps) {
  const position = active.set.floors.indexOf(active.floor) + 1
  // A location with one floor has no other floor to offer here: the heading names it, and the
  // surface is the only way left
  const switchesFloors = active.set.floors.length > 1
  return (
    <div
      role="status"
      aria-label="Area on view"
      className="absolute top-3 left-1/2 z-10 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-lg border border-white/10 bg-neutral-900/90 p-1 backdrop-blur-sm"
    >
      <span className="whitespace-nowrap px-1.5 text-xs text-neutral-200">
        {floorHeading(active.floor, position, active.set.floors.length)}
      </span>
      {switchesFloors ? (
        <FloorSwitcher
          floors={active.set.floors}
          currentId={active.floor.id}
          onPick={(floor) => onPickFloor(floorArea(active.set.groupId, floor.id))}
          compact
        />
      ) : null}
      <button
        type="button"
        className="rounded px-2 py-0.5 text-xs text-sky-200 hover:bg-sky-500/20"
        onClick={onSurface}
      >
        Surface
      </button>
    </div>
  )
}
