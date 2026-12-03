type WayInButtonProps = {
  shown: boolean
  onToggle: () => void
}

// Shows the way into the selected marker's floor, from the points that open the floor; pressed
// again, takes it away
export function WayInButton({ shown, onToggle }: WayInButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={shown}
      className="w-full rounded border border-amber-400/40 bg-amber-500/15 px-2 py-1 text-xs text-amber-200 transition-colors hover:bg-amber-500/25 hover:text-amber-100"
      onClick={onToggle}
    >
      {shown ? 'Hide the way in' : 'Show the way in'}
    </button>
  )
}
