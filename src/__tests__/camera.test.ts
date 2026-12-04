import { Camera } from '@/render/camera'
import { buildTileGeom } from './factories'

// 4x4 tiles of 256px at zoom 0 = 1024x1024 world; minZoom 0, maxZoom 3
function setupCamera(viewport = { width: 400, height: 400 }) {
  const camera = new Camera()
  camera.setGeom(buildTileGeom())
  camera.setViewport(viewport.width, viewport.height)
  return camera
}

describe('Camera.jumpTo', () => {
  test('moves the center and zooms in one step', () => {
    const camera = setupCamera()
    camera.jumpTo({ x: 300, y: 700, zoom: 2 })
    expect(camera.centerX).toBe(300)
    expect(camera.centerY).toBe(700)
    expect(camera.zoom).toBe(2)
  })

  test('clamps the zoom to the pyramid range', () => {
    const camera = setupCamera()
    camera.jumpTo({ x: 512, y: 512, zoom: 9 })
    expect(camera.zoom).toBe(3)
  })

  test('keeps the viewport inside the content (half viewport = 200 world px at zoom 0)', () => {
    const camera = setupCamera()
    camera.jumpTo({ x: 10, y: 1010, zoom: 0 })
    expect(camera.centerX).toBe(200)
    expect(camera.centerY).toBe(824)
  })

  test('notifies subscribers exactly once', () => {
    const camera = setupCamera()
    let calls = 0
    camera.subscribe(() => {
      calls += 1
    })
    camera.jumpTo({ x: 512, y: 512, zoom: 1 })
    expect(calls).toBe(1)
  })

  test('is a no-op before a geometry is set', () => {
    const camera = new Camera()
    camera.jumpTo({ x: 100, y: 100, zoom: 1 })
    expect(camera.centerX).toBe(0)
    expect(camera.zoom).toBe(0)
  })
})

describe('Camera.flyTo', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    // rAF as a 16ms timer; cancel must clear the real timer id, not a made-up handle
    const timers = new Map<number, ReturnType<typeof setTimeout>>()
    let handle = 0
    globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => {
      handle += 1
      timers.set(
        handle,
        setTimeout(() => cb(performance.now()), 16),
      )
      return handle
    }
    globalThis.cancelAnimationFrame = (id: number) => {
      clearTimeout(timers.get(id))
      timers.delete(id)
    }
  })
  afterEach(() => {
    jest.useRealTimers()
  })

  function advance(ms: number) {
    // Step in frame-sized slices so the per-frame rAF callbacks fire in order
    for (let t = 0; t < ms; t += 16) {
      jest.advanceTimersByTime(16)
    }
  }

  test('ends at the target and resolves true', async () => {
    const camera = setupCamera()
    const done = camera.flyTo({ x: 700, y: 300, zoom: 2 })
    advance(800)
    await expect(done).resolves.toBe(true)
    expect(camera.centerX).toBe(700)
    expect(camera.centerY).toBe(300)
    expect(camera.zoom).toBe(2)
  })

  test('animates through intermediate positions', () => {
    const camera = setupCamera()
    camera.jumpTo({ x: 512, y: 512, zoom: 0 })
    const seen: number[] = []
    camera.subscribe(() => seen.push(camera.centerX))
    camera.flyTo({ x: 800, y: 512, zoom: 0 })
    advance(64)
    const midway = camera.centerX
    advance(800)
    expect(midway).toBeGreaterThan(512)
    expect(midway).toBeLessThan(800)
    expect(seen.length).toBeGreaterThan(2)
  })

  test('a pan interrupts the flight and it resolves false', async () => {
    const camera = setupCamera()
    const done = camera.flyTo({ x: 900, y: 900, zoom: 2 })
    advance(100)
    const interruptedAt = camera.centerX
    camera.panBy(30, 0)
    await expect(done).resolves.toBe(false)
    const afterPan = camera.centerX
    advance(2000)
    // The flight is dead: the camera stays where the gesture left it, far from the target
    expect(camera.centerX).toBe(afterPan)
    expect(camera.centerX).toBeLessThan(interruptedAt)
    expect(camera.centerX).toBeLessThan(900)
  })

  test('a new flight supersedes the previous one', async () => {
    const camera = setupCamera()
    const first = camera.flyTo({ x: 900, y: 512, zoom: 0 })
    advance(50)
    const second = camera.flyTo({ x: 200, y: 512, zoom: 0 })
    await expect(first).resolves.toBe(false)
    advance(800)
    await expect(second).resolves.toBe(true)
    expect(camera.centerX).toBe(200)
  })

  test('resolves true immediately when already at the target', async () => {
    const camera = setupCamera()
    camera.jumpTo({ x: 512, y: 512, zoom: 0 })
    await expect(camera.flyTo({ x: 512, y: 512, zoom: 0 })).resolves.toBe(true)
  })
})
