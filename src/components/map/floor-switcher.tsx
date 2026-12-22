import type { Floor } from '@/data/floors'
import { cn } from '@/lib/utils'

type FloorSwitcherProps = {
  floors: readonly Floor[]
  // The floor on view among them, where there is one
  currentId?: number
  onPick: (floor: Floor) => void
  // Codes alone, for where the width is short; the names then ride along as tooltips
  compact?: boolean
}

// The floors of a layered location as buttons: the way from one floor to another
export function FloorSwitcher({ floors, currentId, onPick, compact = false }: FloorSwitcherProps) {
  return (
    <ul aria-label="Floors" className="flex flex-wrap gap-1">
      {floors.map((floor) => {
        const current = floor.id === currentId
        return (
          <li key={floor.id}>
            <button
              type="button"
              title={floor.name || undefined}
              aria-current={current ? 'true' : undefined}
              className={cn(
                'rounded border px-1.5 py-0.5 text-[11px] leading-4 transition-colors',
                current
                  ? 'border-sky-400/60 bg-sky-500/20 text-sky-100'
                  : 'border-white/10 bg-black/20 text-neutral-300 hover:bg-white/10 hover:text-white',
              )}
              onClick={() => onPick(floor)}
            >
              {compact || !floor.name ? floor.code : `${floor.code} ${floor.name}`}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
