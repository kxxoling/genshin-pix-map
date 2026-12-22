// The map fills the viewport, so the window size is the container size
export function viewportSize(): { width: number; height: number } {
  return { width: window.innerWidth, height: window.innerHeight }
}
