import { Container, Graphics, Sprite, type Texture } from 'pixi.js'
import type { Camera } from './camera'
import { createEntranceTexture, createHighlightTexture } from './marker-atlas'

// The way into a floor: from each point that opens the floor to a point on it (zoom-0 world px)
export type Guide = {
  target: { x: number; y: number }
  entrances: readonly { x: number; y: number }[]
}

// All in screen px, as the markers are. The line has a dark under-stroke that keeps it readable
// over bright terrain, the way the entrance marker has its rim
const LINE_PX = 3
const UNDER_PX = 2
const DASH_PX = 10
const GAP_PX = 8
const HEAD_PX = 14
// Where a line starts, at the edge of the ring round its entrance point, and where its head
// ends, clear of the ring round the selected marker
const START_PX = 24
const END_PX = 28
// At every point a line starts from: the entrance marker, the size of the markers, on a ring
// wider than they are, so that the point is told apart whether or not it carries a marker
const ENTRANCE_PX = 28
const RING_PX = 44
const AMBER = 0xf59e0b
const DARK = 0x0f172a
const DARK_ALPHA = 0.85

// A line with room to be drawn: from-x, from-y, unit-x, unit-y, then where its dashes start
// and end (world units)
const SEGMENT = 6

const NO_POINTS: Guide['entrances'] = []

// Guide layer: the way into a floor, drawn under the markers. Dashed amber lines run from each
// point that opens the floor to the selected point, each with a head where it arrives, and an
// entrance marker in an amber ring stands at every point a line starts from. Everything is sized
// in screen px: the lines are redrawn when the zoom changes and only then, as a pan moves the
// world container and leaves them as they are.
export class GuideLayer {
  readonly root = new Container()
  private readonly lines = new Graphics()
  private readonly rings: Sprite[] = []
  private readonly entrances: Sprite[] = []
  // The lines of the last redraw, filled again on the next one
  private readonly segments: number[] = []
  private guide: Guide | undefined
  private zoom = Number.NaN

  constructor(
    private readonly texture: Texture = createEntranceTexture(),
    private readonly ringTexture: Texture = createHighlightTexture(),
  ) {
    this.root.addChild(this.lines)
  }

  get shown(): boolean {
    return this.guide !== undefined
  }

  // Put a way in on view, or take the one on view away (undefined)
  show(guide: Guide | undefined): void {
    this.guide = guide
    this.zoom = Number.NaN
    if (!guide) {
      this.lines.clear()
    }
    const points = guide?.entrances ?? NO_POINTS
    this.grow(this.rings, this.ringTexture, points.length, AMBER)
    this.grow(this.entrances, this.texture, points.length)
    this.place(this.rings, points)
    this.place(this.entrances, points)
  }

  update(camera: Camera): void {
    if (!this.guide) return
    const px = 1 / 2 ** camera.zoom
    this.scale(this.rings, (RING_PX * px) / this.ringTexture.width)
    this.scale(this.entrances, (ENTRANCE_PX * px) / this.texture.width)
    if (camera.zoom === this.zoom) return
    this.zoom = camera.zoom
    this.draw(px)
  }

  destroy(): void {
    // The sprites own the textures: those go with them
    this.root.destroy({ children: true, texture: true, textureSource: true })
  }

  // One sprite per entrance of the largest guide so far, made once and reused from then on
  private grow(sprites: Sprite[], texture: Texture, count: number, tint?: number): void {
    while (sprites.length < count) {
      const sprite = new Sprite(texture)
      sprite.anchor.set(0.5)
      if (tint !== undefined) {
        sprite.tint = tint
      }
      sprites.push(sprite)
      this.root.addChild(sprite)
    }
  }

  private place(sprites: Sprite[], points: Guide['entrances']): void {
    for (const [index, sprite] of sprites.entries()) {
      const at = points[index]
      sprite.visible = at !== undefined
      if (at) {
        sprite.position.set(at.x, at.y)
      }
    }
  }

  private scale(sprites: Sprite[], scale: number): void {
    for (const sprite of sprites) {
      if (sprite.visible) {
        sprite.scale.set(scale)
      }
    }
  }

  private draw(px: number): void {
    const guide = this.guide
    if (!guide) return
    const segments = this.segments
    segments.length = 0
    for (const from of guide.entrances) {
      const dx = guide.target.x - from.x
      const dy = guide.target.y - from.y
      const length = Math.hypot(dx, dy)
      const start = START_PX * px
      const end = length - (END_PX + HEAD_PX) * px
      // The markers already touch at this zoom: there is nothing to draw between them
      if (length === 0 || end <= start) continue
      segments.push(from.x, from.y, dx / length, dy / length, start, end)
    }
    this.lines.clear()
    if (segments.length === 0) return
    this.trace(px, LINE_PX + UNDER_PX, DARK, DARK_ALPHA)
    this.trace(px, LINE_PX, AMBER, 1)
    this.heads(px)
  }

  // Every dash of every line, in one path, stroked as given
  private trace(px: number, widthPx: number, color: number, alpha: number): void {
    const g = this.lines
    const segments = this.segments
    const dash = DASH_PX * px
    const period = (DASH_PX + GAP_PX) * px
    for (let i = 0; i < segments.length; i += SEGMENT) {
      const fromX = segments[i]
      const fromY = segments[i + 1]
      const unitX = segments[i + 2]
      const unitY = segments[i + 3]
      for (let at = segments[i + 4]; at + dash <= segments[i + 5]; at += period) {
        g.moveTo(fromX + unitX * at, fromY + unitY * at)
        g.lineTo(fromX + unitX * (at + dash), fromY + unitY * (at + dash))
      }
    }
    g.stroke({ width: widthPx * px, color, alpha, cap: 'round' })
  }

  // The head of every line, where it arrives at the target: amber, on a dark outline
  private heads(px: number): void {
    const g = this.lines
    const size = HEAD_PX * px
    const half = size / 2
    for (let i = 0; i < this.segments.length; i += SEGMENT) {
      this.traceHead(i, size, half)
      g.fill(AMBER)
      g.stroke({ width: UNDER_PX * px, color: DARK, alpha: DARK_ALPHA, join: 'round' })
    }
  }

  // A triangle whose base sits where the dashes of a line end, pointing at the target
  private traceHead(i: number, size: number, half: number): void {
    const segments = this.segments
    const fromX = segments[i]
    const fromY = segments[i + 1]
    const unitX = segments[i + 2]
    const unitY = segments[i + 3]
    const end = segments[i + 5]
    const baseX = fromX + unitX * end
    const baseY = fromY + unitY * end
    this.lines
      .moveTo(fromX + unitX * (end + size), fromY + unitY * (end + size))
      .lineTo(baseX - unitY * half, baseY + unitX * half)
      .lineTo(baseX + unitY * half, baseY - unitX * half)
      .closePath()
  }
}
