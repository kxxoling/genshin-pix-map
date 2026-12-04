import { useCallback, useEffect, useImperativeHandle, useRef } from 'react'
import type { Area } from '@/data/floors'
import { cn } from '@/lib/utils'
import type { CameraTarget } from '@/render/camera'
import type { EntranceMarker } from '@/render/entrance-layer'
import type { FloorOverlay } from '@/render/floor-overlay'
import type { Guide } from '@/render/guide-layer'
import { MapRenderer, type MapStats } from '@/render/map-renderer'
import type { MarkerAtlas } from '@/render/marker-atlas'
import type { MapMarker, TileSource } from '@/render/types'

// Imperative surface: camera moves go straight to the renderer, never through React state
export type MapCanvasHandle = {
  flyTo: (target: CameraTarget) => void
}

const NO_ENTRANCES: readonly EntranceMarker[] = []

type MapCanvasProps = {
  source: TileSource
  markers?: MapMarker[]
  atlas?: MarkerAtlas
  checkedIds?: ReadonlySet<string>
  // The area on view: markers outside it fade
  activeArea?: Area
  // The map image of the floor on view, where the floor has one
  floorOverlay?: FloorOverlay
  // The entrance marker of every layered location
  entrances?: readonly EntranceMarker[]
  // The way into the selected marker's floor, where it is shown
  guide?: Guide
  initialView?: CameraTarget
  className?: string
  onStats?: (stats: MapStats) => void
  onMarkerTap?: (marker: MapMarker | undefined) => void
  onEntranceTap?: (groupId: number) => void
  handleRef?: React.Ref<MapCanvasHandle>
}

// Map canvas: React owns the container and lifecycle; the render core lives in MapRenderer.
// The canvas is created per renderer instance inside the effect and never reused.
export function MapCanvas({
  source,
  markers,
  atlas,
  checkedIds,
  activeArea,
  floorOverlay,
  entrances,
  guide,
  initialView,
  className,
  onStats,
  onMarkerTap,
  onEntranceTap,
  handleRef,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const rendererRef = useRef<MapRenderer | null>(null)
  // Callbacks go through refs: registered once, they survive renderer rebuilds
  const onStatsRef = useRef(onStats)
  const onMarkerTapRef = useRef(onMarkerTap)
  const onEntranceTapRef = useRef(onEntranceTap)

  // A flyTo issued before the renderer finished initializing plays once it is ready.
  // The target belongs to this MapCanvas instance, not to one effect run: StrictMode remounts
  // the effect while the first renderer is still initializing, and the request made in between
  // must survive that. A map switch creates a new instance (its key carries the slug), so a
  // pending target can never leak onto another map.
  const pendingFlyRef = useRef<CameraTarget | null>(null)

  // Only refs are touched here, so the function identity is stable for the handle below
  const flyTo = useCallback((target: CameraTarget): void => {
    if (rendererRef.current) {
      rendererRef.current.flyTo(target)
      return
    }
    pendingFlyRef.current = target
  }, [])

  useImperativeHandle(handleRef, () => ({ flyTo }), [flyTo])

  useEffect(() => {
    onStatsRef.current = onStats
    onMarkerTapRef.current = onMarkerTap
    onEntranceTapRef.current = onEntranceTap
  })

  // The atlas hot-swaps through a ref (like markers): as a lifecycle dep it would rebuild the renderer
  const atlasRef = useRef(atlas)

  // The rest go through refs too so the create callback can re-apply whatever arrived while the
  // renderer was still initializing
  const markersRef = useRef<MapMarker[]>(markers ?? [])
  const checkedIdsRef = useRef(checkedIds)
  const activeAreaRef = useRef<Area>(activeArea ?? null)
  const floorOverlayRef = useRef(floorOverlay)
  const entrancesRef = useRef<readonly EntranceMarker[]>(entrances ?? NO_ENTRANCES)
  const guideRef = useRef(guide)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const canvas = document.createElement('canvas')
    canvas.className = 'block h-full w-full touch-none select-none'
    container.appendChild(canvas)

    let disposed = false
    MapRenderer.create({ canvas, container, source, initialView })
      .then((renderer) => {
        // Destroy if unmounted while awaiting
        if (disposed) {
          renderer.destroy()
          return
        }
        rendererRef.current = renderer
        renderer.onStats((stats) => onStatsRef.current?.(stats))
        renderer.onMarkerTap((marker) => onMarkerTapRef.current?.(marker))
        renderer.onEntranceTap((groupId) => onEntranceTapRef.current?.(groupId))
        renderer.setMarkers(markersRef.current)
        if (atlasRef.current) {
          renderer.setMarkerAtlas(atlasRef.current)
        }
        if (checkedIdsRef.current) {
          renderer.setCheckedIds(checkedIdsRef.current)
        }
        renderer.setActiveArea(activeAreaRef.current)
        renderer.setFloorOverlay(floorOverlayRef.current)
        renderer.setEntrances(entrancesRef.current)
        renderer.setGuide(guideRef.current)
        const pending = pendingFlyRef.current
        if (pending) {
          pendingFlyRef.current = null
          renderer.flyTo(pending)
        }
      })
      .catch((error: unknown) => {
        canvas.remove()
        console.error('[MapCanvas] renderer init failed:', error)
      })

    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect) {
        rendererRef.current?.resize(rect.width, rect.height)
      }
    })
    observer.observe(container)

    return () => {
      disposed = true
      observer.disconnect()
      rendererRef.current?.destroy()
      rendererRef.current = null
      canvas.remove()
    }
  }, [source, initialView])
  // markers changes sync data only; the renderer is never rebuilt
  useEffect(() => {
    markersRef.current = markers ?? []
    rendererRef.current?.setMarkers(markersRef.current)
  }, [markers])

  // Atlas changes hot-swap (layer add/remove changes the icon set)
  useEffect(() => {
    atlasRef.current = atlas
    if (atlas) {
      rendererRef.current?.setMarkerAtlas(atlas)
    }
  }, [atlas])

  // Checked-set changes -> collected markers translucent
  useEffect(() => {
    checkedIdsRef.current = checkedIds
    if (checkedIds) {
      rendererRef.current?.setCheckedIds(checkedIds)
    }
  }, [checkedIds])

  // Area changes -> markers outside the area fade
  useEffect(() => {
    activeAreaRef.current = activeArea ?? null
    rendererRef.current?.setActiveArea(activeAreaRef.current)
  }, [activeArea])

  // Floor changes -> the map image of the floor on view replaces the one before
  useEffect(() => {
    floorOverlayRef.current = floorOverlay
    rendererRef.current?.setFloorOverlay(floorOverlay)
  }, [floorOverlay])

  // The entrance markers of the map
  useEffect(() => {
    entrancesRef.current = entrances ?? NO_ENTRANCES
    rendererRef.current?.setEntrances(entrancesRef.current)
  }, [entrances])

  // The way in is shown and hidden; nothing else about the canvas changes with it
  useEffect(() => {
    guideRef.current = guide
    rendererRef.current?.setGuide(guide)
  }, [guide])

  return <div ref={containerRef} className={cn('relative h-full w-full', className)} />
}
