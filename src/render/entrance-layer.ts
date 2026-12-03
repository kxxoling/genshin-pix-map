import { Container, Sprite, type Texture } from 'pixi.js'
import { type Area, entranceFade, entranceShare } from '@/data/floors'
import type { Camera } from './camera'
import { createEntranceTexture } from './marker-atlas'

// A layered location's entrance marker: where the location is entered from the surface
// (zoom-0 world px)
export type EntranceMarker = { groupId: number; x: number; y: number }

// Entrance marker screen size (px) and hit radius (px), as for the markers
const ENTRANCE_SCREEN_SIZE = 24
const HIT_RADIUS_PX = 22

// Entrance layer: the entrance marker of every layered location, the way from the surface down
// into it. Sprites over one texture (too few to be worth batching, and each one tappable),
// culled by the viewport on every camera change and kept at a constant screen size.
export class EntranceLayer {
  readonly root = new Container()
  private readonly sprites: Sprite[] = []
  private markers: readonly EntranceMarker[] = []
  private activeArea: Area = null
  private visibleCount = 0

  constructor(private readonly texture: Texture = createEntranceTexture()) {}

  get visible(): number {
    return this.visibleCount
  }

  setMarkers(markers: readonly EntranceMarker[]): void {
    this.markers = markers
    while (this.sprites.length < markers.length) {
      // One sprite per marker, made once and reused from then on
      const sprite = new Sprite(this.texture)
      sprite.anchor.set(0.5)
      this.sprites.push(sprite)
      this.root.addChild(sprite)
    }
    for (const [index, marker] of this.markers.entries()) {
      this.sprites[index].position.set(marker.x, marker.y)
    }
    for (const sprite of this.sprites.slice(this.markers.length)) {
      sprite.visible = false
    }
  }

  // The area on view decides which markers stay in full
  setActiveArea(area: Area, camera: Camera): void {
    if (area === this.activeArea) return
    this.activeArea = area
    this.applyAlpha(camera)
  }

  update(camera: Camera): void {
    const scale = 2 ** camera.zoom
    const rect = camera.visibleWorldRect()
    // Pad by half a marker so edge markers do not pop in
    const pad = ENTRANCE_SCREEN_SIZE / scale
    const spriteScale = ENTRANCE_SCREEN_SIZE / scale / this.texture.width
    this.visibleCount = 0
    for (const [index, marker] of this.markers.entries()) {
      const sprite = this.sprites[index]
      sprite.scale.set(spriteScale)
      const onScreen =
        marker.x >= rect.left - pad &&
        marker.x <= rect.right + pad &&
        marker.y >= rect.top - pad &&
        marker.y <= rect.bottom + pad
      sprite.visible = onScreen
      if (onScreen) {
        this.visibleCount++
      }
    }
    this.applyAlpha(camera)
  }

  // Hit test: the marker on screen nearest to the tap, within the hit radius
  pickAt(camera: Camera, sx: number, sy: number): EntranceMarker | undefined {
    const scale = 2 ** camera.zoom
    let nearest: EntranceMarker | undefined
    let nearestDistance = HIT_RADIUS_PX
    for (const [index, marker] of this.markers.entries()) {
      if (this.sprites[index]?.visible !== true) continue
      const atX = (marker.x - camera.centerX) * scale + camera.viewport.width / 2
      const atY = (marker.y - camera.centerY) * scale + camera.viewport.height / 2
      const distance = Math.hypot(atX - sx, atY - sy)
      if (distance <= nearestDistance) {
        nearest = marker
        nearestDistance = distance
      }
    }
    return nearest
  }

  destroy(): void {
    // The sprites own the texture: it goes with them
    this.root.destroy({ children: true, texture: true, textureSource: true })
  }

  // In full on the surface and in the location on view, faded elsewhere; and faded with distance
  private applyAlpha(camera: Camera): void {
    const fade = entranceFade(camera.zoom)
    for (const [index, marker] of this.markers.entries()) {
      this.sprites[index].alpha = entranceShare(marker.groupId, this.activeArea) * fade
    }
  }
}
