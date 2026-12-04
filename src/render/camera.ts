import {
  type CameraSnapshot,
  clampZoom,
  scaleOf,
  screenToWorld,
  type ViewportSize,
  visibleWorldRect,
  type WorldRect,
} from './tile-math'
import type { TileGeom } from './types'

// Flight: duration and easing. Interrupted by any gesture, so it stays short.
const FLY_DURATION_MS = 500
const FLY_MIN_DISTANCE_PX = 1
const FLY_MIN_ZOOM_DELTA = 0.001

export type CameraTarget = { x: number; y: number; zoom: number }

// Camera: center (zoom-0 world px) + zoom level; every gesture reduces to these two states
export class Camera {
  centerX = 0
  centerY = 0
  zoom = 0
  viewport: ViewportSize = { width: 1, height: 1 }

  private geom: TileGeom | undefined
  private listeners = new Set<() => void>()
  private flyRaf = 0
  private flightCancel: (() => void) | undefined

  snapshot(): CameraSnapshot {
    return { centerX: this.centerX, centerY: this.centerY, zoom: this.zoom }
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  // Content bounds come from the tile source (zoom-0 units)
  setGeom(geom: TileGeom): void {
    this.cancelFlight()
    this.geom = geom
    this.zoom = clampZoom(geom, this.zoom)
    this.applyConstraints()
    this.emit()
  }

  setViewport(width: number, height: number): void {
    if (width <= 0 || height <= 0) return
    this.cancelFlight()
    this.viewport = { width, height }
    this.applyConstraints()
    this.emit()
  }

  // Screen-pixel delta -> camera pan (shared by drag and inertia)
  panBy(dxScreen: number, dyScreen: number): void {
    this.cancelFlight()
    const scale = scaleOf(this.zoom)
    this.centerX -= dxScreen / scale
    this.centerY -= dyScreen / scale
    this.applyConstraints()
    this.emit()
  }

  // Zoom anchored at screen point (sx, sy); the world under it stays put
  zoomAround(sx: number, sy: number, zoomDelta: number): void {
    if (!this.geom || zoomDelta === 0) return
    this.cancelFlight()
    const before = screenToWorld(this.snapshot(), this.viewport, sx, sy)
    this.zoom = clampZoom(this.geom, this.zoom + zoomDelta)
    const scale = scaleOf(this.zoom)
    this.centerX = before.x - (sx - this.viewport.width / 2) / scale
    this.centerY = before.y - (sy - this.viewport.height / 2) / scale
    this.applyConstraints()
    this.emit()
  }

  // Move to a target (zoom-0 world px) at once, clamped to the content
  jumpTo(target: CameraTarget): void {
    this.cancelFlight()
    if (!this.geom) return
    this.zoom = clampZoom(this.geom, target.zoom)
    this.centerX = target.x
    this.centerY = target.y
    this.applyConstraints()
    this.emit()
  }

  // Animate to a target; emits every frame so the scene re-renders. Resolves false when a
  // gesture (or another jump/fly) interrupted it.
  flyTo(target: CameraTarget): Promise<boolean> {
    this.cancelFlight()
    if (!this.geom) return Promise.resolve(false)

    const to: CameraTarget = {
      zoom: clampZoom(this.geom, target.zoom),
      x: target.x,
      y: target.y,
    }
    const from = this.snapshot()
    const dx = to.x - from.centerX
    const dy = to.y - from.centerY
    const dz = to.zoom - from.zoom
    const scale = scaleOf(from.zoom)
    // Already there: nothing to animate
    if (
      Math.hypot(dx * scale, dy * scale) < FLY_MIN_DISTANCE_PX &&
      Math.abs(dz) < FLY_MIN_ZOOM_DELTA
    ) {
      this.jumpTo(to)
      return Promise.resolve(true)
    }

    return new Promise((resolve) => {
      let start = 0
      const step = (now: number): void => {
        if (start === 0) {
          start = now
        }
        const t = Math.min(1, (now - start) / FLY_DURATION_MS)
        const eased = easeInOutCubic(t)
        this.zoom = from.zoom + dz * eased
        this.centerX = from.centerX + dx * eased
        this.centerY = from.centerY + dy * eased
        this.applyConstraints()
        this.emit()
        if (t < 1) {
          this.flyRaf = requestAnimationFrame(step)
        } else {
          this.flyRaf = 0
          this.flightCancel = undefined
          resolve(true)
        }
      }
      // The cancel closure is what a gesture calls; resolve(false) so the caller knows it was cut short
      const onCancel = (): void => resolve(false)
      this.flightCancel = onCancel
      this.flyRaf = requestAnimationFrame(step)
    })
  }

  cancelFlight(): void {
    if (this.flyRaf !== 0) {
      cancelAnimationFrame(this.flyRaf)
      this.flyRaf = 0
    }
    const onCancel = this.flightCancel
    this.flightCancel = undefined
    onCancel?.()
  }

  screenToWorld(sx: number, sy: number) {
    return screenToWorld(this.snapshot(), this.viewport, sx, sy)
  }

  visibleWorldRect(): WorldRect {
    return visibleWorldRect(this.snapshot(), this.viewport)
  }

  // Clamp the center to the content: the viewport never leaves the content edges (centered when content is smaller)
  private applyConstraints(): void {
    if (!this.geom) return
    const zr = this.geom.matrixRange(0)
    if (zr.maxX < zr.minX || zr.maxY < zr.minY) return
    const t = this.geom.tileSize
    const left = zr.minX * t
    const right = (zr.maxX + 1) * t
    const top = zr.minY * t
    const bottom = (zr.maxY + 1) * t
    const scale = scaleOf(this.zoom)
    const halfW = this.viewport.width / 2 / scale
    const halfH = this.viewport.height / 2 / scale

    if (right - left >= halfW * 2) {
      this.centerX = Math.min(right - halfW, Math.max(left + halfW, this.centerX))
    } else {
      this.centerX = (left + right) / 2
    }
    if (bottom - top >= halfH * 2) {
      this.centerY = Math.min(bottom - halfH, Math.max(top + halfH, this.centerY))
    } else {
      this.centerY = (top + bottom) / 2
    }
  }

  private emit(): void {
    for (const fn of this.listeners) {
      fn()
    }
  }
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}
