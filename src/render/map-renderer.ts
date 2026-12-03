import { Application, Container, WebGLRenderer, WebGPURenderer } from 'pixi.js'
import type { Area } from '@/data/floors'
import { Camera, type CameraTarget } from './camera'
import { EntranceLayer, type EntranceMarker } from './entrance-layer'
import { type FloorOverlay, FloorOverlayLayer, type FloorOverlayState } from './floor-overlay'
import { GestureController } from './gesture-controller'
import { type Guide, GuideLayer } from './guide-layer'
import type { MarkerAtlas } from './marker-atlas'
import { MarkerLayer } from './marker-layer'
import { TileCache } from './tile-cache'
import { TileLayer } from './tile-layer'
import { scaleOf } from './tile-math'
import type { MapMarker, TileSource } from './types'

export type MapStats = {
  zoom: number
  // Where the camera looks (zoom-0 world px)
  centerX: number
  centerY: number
  renderer: 'webgl' | 'webgpu' | 'canvas'
  visibleTiles: number
  visibleMarkers: number
  totalMarkers: number
  visibleEntrances: number
  loadedTiles: number
  pendingTiles: number
  renderMs: number
  floorMap: FloorOverlayState
  // Whether the way into the selected marker's floor is on view
  wayIn: boolean
}

// Stats publish throttle (HUD refresh rate)
const STATS_INTERVAL_MS = 250
// A tap this close to both a marker and an entrance marker (in screen px) reaches the marker
const TAP_TIE_PX = 4

// Map renderer: owns the pixi Application
// - On-demand rendering (autoStart: false + manual app.render(); zero CPU when idle)
// - The world container scale/position express the camera; tiles and markers live in zoom-0 coords
export class MapRenderer {
  readonly camera = new Camera()
  private readonly app = new Application()
  private readonly world = new Container()
  private readonly tileCache: TileCache
  private readonly tileLayer: TileLayer
  private readonly floorOverlayLayer = new FloorOverlayLayer(() => this.requestRender())
  private readonly guideLayer = new GuideLayer()
  private readonly entranceLayer = new EntranceLayer()
  private readonly markerLayer = new MarkerLayer()
  private gesture: GestureController | undefined
  private renderQueued = false
  private destroyed = false
  private statsTimer: ReturnType<typeof setTimeout> | undefined
  private lastStatsAt = 0
  private lastRenderMs = 0
  private statsListeners = new Set<(stats: MapStats) => void>()
  private markerTapListeners = new Set<(marker: MapMarker | undefined) => void>()
  private entranceTapListeners = new Set<(groupId: number) => void>()

  private constructor(readonly source: TileSource) {
    this.tileCache = new TileCache(source)
    this.tileLayer = new TileLayer(source, this.tileCache, () => this.requestRender())
  }

  static async create(opts: {
    canvas: HTMLCanvasElement
    container: HTMLElement
    source: TileSource
    initialView?: { x: number; y: number; zoom: number }
  }): Promise<MapRenderer> {
    const renderer = new MapRenderer(opts.source)
    await renderer.init(opts.canvas, opts.container, opts.initialView)
    return renderer
  }

  onStats(fn: (stats: MapStats) => void): () => void {
    this.statsListeners.add(fn)
    return () => this.statsListeners.delete(fn)
  }

  onMarkerTap(fn: (marker: MapMarker | undefined) => void): () => void {
    this.markerTapListeners.add(fn)
    return () => this.markerTapListeners.delete(fn)
  }

  // The entrance marker of a layered location was tapped
  onEntranceTap(fn: (groupId: number) => void): () => void {
    this.entranceTapListeners.add(fn)
    return () => this.entranceTapListeners.delete(fn)
  }

  setMarkers(markers: MapMarker[]): void {
    this.markerLayer.setMarkers(markers)
    this.onCameraChange()
  }

  // The entrance marker of every layered location that has one
  setEntrances(markers: readonly EntranceMarker[]): void {
    this.entranceLayer.setMarkers(markers)
    this.onCameraChange()
  }

  // The way into the selected marker's floor; undefined takes it away
  setGuide(guide: Guide | undefined): void {
    this.guideLayer.show(guide)
    this.onCameraChange()
  }

  // Hot-swap the marker atlas (real icons arrive after init)
  setMarkerAtlas(atlas: MarkerAtlas): void {
    this.markerLayer.setAtlas(atlas)
    this.onCameraChange()
  }

  // Collected (checked) marker ids -> translucent rendering
  setCheckedIds(ids: ReadonlySet<string>): void {
    this.markerLayer.setCheckedIds(ids)
    this.requestRender()
  }

  // The area on view: the surface, or one floor of a layered location
  setActiveArea(area: Area): void {
    this.markerLayer.setActiveArea(area)
    this.entranceLayer.setActiveArea(area, this.camera)
    this.requestRender()
  }

  // The map image of the floor on view, where the floor has one; undefined takes it away
  setFloorOverlay(overlay: FloorOverlay | undefined): void {
    this.floorOverlayLayer.show(overlay)
    this.requestRender()
  }

  // Animated camera move (map/nation switcher); false when a gesture interrupted it
  flyTo(target: CameraTarget): Promise<boolean> {
    return this.camera.flyTo(target)
  }

  resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return
    this.app.renderer.resize(width, height)
    this.camera.setViewport(width, height)
  }

  requestRender(): void {
    if (this.renderQueued || this.destroyed) return
    this.renderQueued = true
    requestAnimationFrame(() => {
      this.renderQueued = false
      if (this.destroyed) return
      const t0 = performance.now()
      this.app.render()
      this.lastRenderMs = performance.now() - t0
      this.emitStats()
    })
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.camera.cancelFlight()
    if (this.statsTimer !== undefined) {
      clearTimeout(this.statsTimer)
      this.statsTimer = undefined
    }
    this.gesture?.detach()
    this.gesture = undefined
    this.tileCache.destroy()
    this.markerLayer.destroy()
    this.floorOverlayLayer.destroy()
    this.guideLayer.destroy()
    this.entranceLayer.destroy()
    this.tileLayer.destroy()
    this.app.destroy(
      { removeView: false, releaseGlobalResources: true },
      { children: true, texture: true, textureSource: true },
    )
  }

  private async init(
    canvas: HTMLCanvasElement,
    container: HTMLElement,
    initialView?: { x: number; y: number; zoom: number },
  ): Promise<void> {
    const width = container.clientWidth || 800
    const height = container.clientHeight || 600

    await this.app.init({
      canvas,
      width,
      height,
      // v8 prefers webgl by default; kept explicit until WebGPU is verified on real devices
      preference: 'webgl',
      antialias: false,
      resolution: Math.min(2, window.devicePixelRatio || 1),
      autoDensity: true,
      autoStart: false,
      background: '#10141f',
    })

    // Destroy if unmounted while awaiting
    if (this.destroyed) {
      this.app.destroy({ removeView: false, releaseGlobalResources: true })
      return
    }

    this.app.stage.addChild(this.world)
    this.world.addChild(
      this.tileLayer.root,
      this.floorOverlayLayer.root,
      this.guideLayer.root,
      this.entranceLayer.root,
      this.markerLayer.root,
    )

    const range = this.source.matrixRange(0)
    this.camera.setGeom(this.source)
    if (initialView) {
      this.camera.zoom = initialView.zoom
      this.camera.centerX = initialView.x
      this.camera.centerY = initialView.y
    } else {
      this.camera.zoom = this.source.minZoom
      this.camera.centerX = ((range.minX + range.maxX + 1) / 2) * this.source.tileSize
      this.camera.centerY = ((range.minY + range.maxY + 1) / 2) * this.source.tileSize
    }
    this.camera.setViewport(width, height)
    this.camera.subscribe(() => this.onCameraChange())

    this.gesture = new GestureController(canvas, this.camera, {
      onTap: (x, y) => this.handleTap(x, y),
      // Double-click is a pure zoom gesture: clear the selection left by the taps
      onDoubleTap: () => this.clearSelection(),
    })
    this.gesture.attach()

    this.onCameraChange()
  }

  // Clear the selection after a double-click (the two taps cancel each other)
  private clearSelection(): void {
    this.markerLayer.setSelection(null)
    for (const fn of this.markerTapListeners) {
      fn(undefined)
    }
    this.requestRender()
  }

  // A tap reaches the markers and the entrance markers. Where it reaches both, the nearer one
  // wins, and the marker when it is too close to call: an entrance marker must not become
  // unreachable because a marker happens to stand next to it
  private handleTap(sx: number, sy: number): void {
    const marker = this.markerLayer.pickAt(this.camera, sx, sy)
    const entrance = this.entranceLayer.pickAt(this.camera, sx, sy)
    const reachesMarker =
      !entrance ||
      (marker !== undefined &&
        this.screenDistance(marker.x, marker.y, sx, sy) <=
          this.screenDistance(entrance.x, entrance.y, sx, sy) + TAP_TIE_PX)
    this.markerLayer.setSelection(reachesMarker ? (marker?.id ?? null) : null)
    for (const fn of this.markerTapListeners) {
      fn(reachesMarker ? marker : undefined)
    }
    if (!reachesMarker && entrance) {
      for (const fn of this.entranceTapListeners) {
        fn(entrance.groupId)
      }
    }
    this.requestRender()
  }

  // Distance on screen (px) between a point of the world and the tap
  private screenDistance(x: number, y: number, sx: number, sy: number): number {
    const scale = scaleOf(this.camera.zoom)
    const atX = (x - this.camera.centerX) * scale + this.camera.viewport.width / 2
    const atY = (y - this.camera.centerY) * scale + this.camera.viewport.height / 2
    return Math.hypot(atX - sx, atY - sy)
  }

  private onCameraChange(): void {
    const scale = scaleOf(this.camera.zoom)
    this.world.scale.set(scale)
    this.world.position.set(
      this.camera.viewport.width / 2 - this.camera.centerX * scale,
      this.camera.viewport.height / 2 - this.camera.centerY * scale,
    )
    this.tileLayer.update(this.camera)
    this.guideLayer.update(this.camera)
    this.entranceLayer.update(this.camera)
    this.markerLayer.update(this.camera)
    this.requestRender()
  }

  private collectStats(): MapStats {
    const rendererName =
      this.app.renderer instanceof WebGPURenderer
        ? 'webgpu'
        : this.app.renderer instanceof WebGLRenderer
          ? 'webgl'
          : 'canvas'
    return {
      zoom: this.camera.zoom,
      centerX: this.camera.centerX,
      centerY: this.camera.centerY,
      renderer: rendererName,
      visibleTiles: this.tileLayer.visibleCount,
      visibleMarkers: this.markerLayer.visible,
      totalMarkers: this.markerLayer.count,
      visibleEntrances: this.entranceLayer.visible,
      loadedTiles: this.tileCache.loadedCount,
      pendingTiles: this.tileCache.pendingCount,
      renderMs: this.lastRenderMs,
      floorMap: this.floorOverlayLayer.state,
      wayIn: this.guideLayer.shown,
    }
  }

  private emitStats(): void {
    if (this.statsListeners.size === 0) return
    const now = performance.now()
    const elapsed = now - this.lastStatsAt
    if (elapsed < STATS_INTERVAL_MS) {
      // Trailing publish so a throttled update is not lost when the window closes
      if (this.statsTimer === undefined) {
        this.statsTimer = setTimeout(() => {
          this.statsTimer = undefined
          if (!this.destroyed) {
            this.publishStats()
          }
        }, STATS_INTERVAL_MS - elapsed)
      }
      return
    }
    this.publishStats()
  }

  private publishStats(): void {
    this.lastStatsAt = performance.now()
    const stats = this.collectStats()
    for (const fn of this.statsListeners) {
      fn(stats)
    }
  }
}
