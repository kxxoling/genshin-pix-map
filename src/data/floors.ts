// Where a point sits vertically, above ground or underground. Pure logic: no React and no
// renderer.

// The slice of a point the level rules read
export type LevelPoint = {
  iconSign?: number
}

// The official map calls a point underground whenever it carries an icon sign
export function isUnderground(point: LevelPoint): boolean {
  return Boolean(point.iconSign)
}
