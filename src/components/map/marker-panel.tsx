import { X } from 'lucide-react'
import { MapCheckbox } from '@/components/ui/checkbox'
import type { Level } from '@/data/floors'
import { MarkerLevel } from './marker-level'
import { WayInButton } from './way-in-button'

type MarkerPanelProps = {
  name: string
  icon: string
  level: Level
  // Whether the marker can be collected at all: a teleport point cannot
  collectible: boolean
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  // Picking a floor in the panel puts that floor on view
  onPickFloor: (area: string) => void
  // The way into the marker's floor, where the snapshot knows one
  wayIn?: { shown: boolean; onToggle: () => void }
  onClose: () => void
}

// What the selected marker is and where it sits. Bottom center, over the map, for as long as the
// marker stays selected; collecting is done here rather than by the tap that selected it. On a
// narrow screen it sits higher, above the debug HUD that keeps the bottom-right corner.
export function MarkerPanel({
  name,
  icon,
  level,
  collectible,
  checked,
  onCheckedChange,
  onPickFloor,
  wayIn,
  onClose,
}: MarkerPanelProps) {
  return (
    <section
      aria-label="Selected marker"
      className="absolute bottom-3 left-1/2 z-10 flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-col gap-1.5 rounded-lg border border-white/10 bg-neutral-900/90 p-2.5 backdrop-blur-sm max-lg:bottom-32"
    >
      <div className="flex items-center gap-2">
        {icon ? <img src={icon} alt="" className="size-5 shrink-0 object-contain" /> : null}
        <span className="min-w-0 flex-1 truncate text-xs font-semibold text-neutral-100">
          {name}
        </span>
        {collectible ? (
          <MapCheckbox
            checked={checked}
            onCheckedChange={onCheckedChange}
            label="Collected"
            className="shrink-0"
          />
        ) : null}
        <button
          type="button"
          aria-label="Deselect marker"
          className="flex size-5 shrink-0 items-center justify-center rounded text-neutral-400 hover:bg-white/10 hover:text-neutral-100"
          onClick={onClose}
        >
          <X className="size-3.5" />
        </button>
      </div>
      <MarkerLevel level={level} onPickFloor={onPickFloor} />
      {wayIn ? <WayInButton shown={wayIn.shown} onToggle={wayIn.onToggle} /> : null}
    </section>
  )
}
