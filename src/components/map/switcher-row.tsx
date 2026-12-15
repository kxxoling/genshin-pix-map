import { cn } from '@/lib/utils'

type SwitcherRowProps = {
  label: string
  onSelect: () => void
  active?: boolean
}

// One row of the map switcher rail. Native element, not Button: the rail wants its own
// sizing, a narrow column where long names wrap, which the Button variants would fight.
export function SwitcherRow({ label, onSelect, active = false }: SwitcherRowProps) {
  return (
    <button
      type="button"
      title={label}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'flex min-h-8 w-full items-center justify-center rounded-md px-1 py-1 text-center text-xs leading-4 transition-colors',
        active
          ? 'bg-sky-500/20 font-semibold text-sky-200'
          : 'text-neutral-300 hover:bg-white/10 hover:text-white',
      )}
      onClick={onSelect}
    >
      <span>{label}</span>
    </button>
  )
}
