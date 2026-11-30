import { Container, Sprite, Texture } from 'pixi.js'

// The map image of a floor, over the base map. The rectangle is in zoom-0 world px; the image is
// stretched to it where its own size differs
export type FloorOverlay = { url: string; x: number; y: number; width: number; height: number }

export type FloorOverlayState = 'none' | 'loading' | 'shown' | 'failed'

// Floor overlay layer: the image of the floor on view, drawn over the tiles and under the markers,
// the way the official map shows a floor. One image at a time. An image that arrives after its
// floor was left is dropped rather than shown.
export class FloorOverlayLayer {
  readonly root = new Container()
  state: FloorOverlayState = 'none'
  private sprite: Sprite | undefined
  private texture: Texture | undefined
  private bitmap: ImageBitmap | undefined
  private currentUrl: string | undefined
  private generation = 0
  private abortController: AbortController | undefined
  private destroyed = false

  constructor(private readonly onChange: () => void) {}

  // Put the image of a floor on view, or take the one on view away (undefined)
  show(overlay: FloorOverlay | undefined): void {
    if (overlay?.url === this.currentUrl) return
    this.currentUrl = overlay?.url
    this.clear()
    if (!overlay) {
      this.state = 'none'
      return
    }
    this.state = 'loading'
    const generation = this.generation
    const controller = new AbortController()
    this.abortController = controller
    void this.load(overlay, generation, controller)
  }

  destroy(): void {
    this.destroyed = true
    this.clear()
    this.root.destroy({ children: true })
  }

  // The image on view, and whatever is still arriving for the floor before
  private clear(): void {
    this.generation++
    this.abortController?.abort()
    this.abortController = undefined
    this.sprite?.destroy()
    this.sprite = undefined
    // destroy(true) also destroys the TextureSource, freeing GPU memory
    this.texture?.destroy(true)
    this.texture = undefined
    this.bitmap?.close()
    this.bitmap = undefined
  }

  private async load(
    overlay: FloorOverlay,
    generation: number,
    controller: AbortController,
  ): Promise<void> {
    try {
      const res = await fetch(overlay.url, { signal: controller.signal })
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      const bitmap = await createImageBitmap(await res.blob())
      if (generation !== this.generation || this.destroyed) {
        bitmap.close()
        return
      }
      this.bitmap = bitmap
      // skipCache = true keeps the floor image out of the global pixi Cache
      const texture = Texture.from(bitmap, true)
      this.texture = texture
      const sprite = new Sprite(texture)
      sprite.position.set(overlay.x, overlay.y)
      sprite.scale.set(overlay.width / texture.width, overlay.height / texture.height)
      this.sprite = sprite
      this.root.addChild(sprite)
      this.state = 'shown'
    } catch (error) {
      // The floor was left while loading: the image is not wanted, nothing went wrong
      if (generation !== this.generation || this.destroyed) return
      this.state = 'failed'
      console.warn(`[floor-overlay] failed ${overlay.url}:`, error)
    }
    this.onChange()
  }
}
