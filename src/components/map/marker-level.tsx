import type { Level } from '@/data/floors'
import { DEPTH_LAYERS } from '@/data/floors'
import { cn } from '@/lib/utils'

const LINE = 'text-xs leading-5 text-neutral-300'

// Where the selected marker sits, in one line, followed by the floors of the layered location it
// is on or stands above. A marker with nothing underneath it gets no line at all.
export function MarkerLevel({ level }: { level: Level }) {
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

  const floors = level.kind === 'floor' ? level.set.floors : level.below?.floors
  if (!floors) {
    return null
  }
  const heading =
    level.kind === 'floor'
      ? `Underground · floor ${level.position} of ${floors.length}`
      : `Surface · ${floors.length} ${floors.length === 1 ? 'floor' : 'floors'} below`

  return (
    <div className="flex flex-col gap-1">
      <p className={LINE}>{heading}</p>
      <ul aria-label="Floors" className="flex flex-wrap gap-1">
        {floors.map((floor) => {
          const current = level.kind === 'floor' && floor.id === level.floor.id
          return (
            <li
              key={floor.id}
              aria-current={current ? 'true' : undefined}
              className={cn(
                'rounded border px-1.5 py-0.5 text-[11px] leading-4',
                current
                  ? 'border-sky-400/60 bg-sky-500/20 text-sky-100'
                  : 'border-white/10 bg-black/20 text-neutral-300',
              )}
            >
              {floor.name ? `${floor.code} ${floor.name}` : floor.code}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
