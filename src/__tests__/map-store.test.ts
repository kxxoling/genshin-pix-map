import { MAP_UI_VERSION, migrateMapUiState, TEYVAT_SLUG, useMapUiStore } from '@/state/map-store'

// jest's node environment has no localStorage, so persist logs "storage unavailable" on every
// set. That is expected here: these tests cover the store logic, not persistence itself.
beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('map store migration', () => {
  test('a v1 selection becomes the Teyvat selection', () => {
    const migrated = migrateMapUiState(
      { selectedItemIds: [3, 5], checkedMarkerIds: { '7': true } },
      1,
    )
    expect(migrated).toEqual({
      selectedItemIds: [3, 5],
      checkedMarkerIds: { '7': true },
      activeMapSlug: TEYVAT_SLUG,
      selectedItemIdsByMap: { teyvat: [3, 5] },
    })
  })

  test('v1 without a selection yields an empty Teyvat entry', () => {
    const migrated = migrateMapUiState({}, 0)
    expect(migrated).toEqual({
      activeMapSlug: TEYVAT_SLUG,
      selectedItemIdsByMap: { teyvat: [] },
    })
  })

  test('a malformed legacy selection never crashes the migration', () => {
    const migrated = migrateMapUiState({ selectedItemIds: 'nope' }, 1)
    expect(migrated.selectedItemIdsByMap).toEqual({ teyvat: [] })
  })

  test('current-version state passes through untouched', () => {
    const current = { activeMapSlug: 'enkanomiya', selectedItemIdsByMap: { enkanomiya: [9] } }
    expect(migrateMapUiState(current, MAP_UI_VERSION)).toEqual(current)
  })
})

describe('map store selection', () => {
  beforeEach(() => {
    useMapUiStore.setState({
      activeMapSlug: TEYVAT_SLUG,
      selectedItemIdsByMap: {},
      pendingRegionId: null,
      checkedMarkerIds: {},
      selectedMarkerId: null,
    })
  })

  test('each map keeps its own selection', () => {
    const store = useMapUiStore.getState()
    store.toggleItem(3)
    store.setActiveMap('enkanomiya')
    store.toggleItem(40)
    expect(useMapUiStore.getState().selectedItemIdsByMap).toEqual({ teyvat: [3], enkanomiya: [40] })
    store.setActiveMap(TEYVAT_SLUG)
    expect(useMapUiStore.getState().selectedItemIdsByMap[TEYVAT_SLUG]).toEqual([3])
  })

  test('setItemSelection only touches the active map', () => {
    useMapUiStore.setState({ selectedItemIdsByMap: { enkanomiya: [40] } })
    useMapUiStore.getState().setItemSelection([1, 2])
    expect(useMapUiStore.getState().selectedItemIdsByMap).toEqual({
      enkanomiya: [40],
      teyvat: [1, 2],
    })
  })

  test('goToRegion switches to Teyvat and leaves a pending region', () => {
    useMapUiStore.getState().setActiveMap('frostmoon')
    useMapUiStore.getState().goToRegion('liyue')
    const state = useMapUiStore.getState()
    expect(state.activeMapSlug).toBe(TEYVAT_SLUG)
    expect(state.pendingRegionId).toBe('liyue')
  })

  test('the pending region is handed over exactly once', () => {
    useMapUiStore.getState().goToRegion('inazuma')
    expect(useMapUiStore.getState().consumePendingRegion()).toBe('inazuma')
    expect(useMapUiStore.getState().consumePendingRegion()).toBeNull()
  })

  test('leaving Teyvat for another map drops the pending region', () => {
    useMapUiStore.getState().goToRegion('sumeru')
    useMapUiStore.getState().setActiveMap('temple-of-space')
    expect(useMapUiStore.getState().pendingRegionId).toBeNull()
  })

  test('selecting the active map again changes nothing', () => {
    useMapUiStore.getState().setActiveMap('enkanomiya')
    useMapUiStore.getState().setActiveMap('enkanomiya')
    expect(useMapUiStore.getState().activeMapSlug).toBe('enkanomiya')
  })
})

describe('map store area', () => {
  beforeEach(() => {
    useMapUiStore.setState({ activeMapSlug: TEYVAT_SLUG, activeArea: null })
  })

  test('the area on view is set, and cleared for the surface', () => {
    useMapUiStore.getState().setActiveArea('20:112')
    expect(useMapUiStore.getState().activeArea).toBe('20:112')
    useMapUiStore.getState().setActiveArea(null)
    expect(useMapUiStore.getState().activeArea).toBeNull()
  })

  test('leaving for another map shows the surface again', () => {
    useMapUiStore.getState().setActiveArea('20:112')
    useMapUiStore.getState().setActiveMap('enkanomiya')
    expect(useMapUiStore.getState().activeArea).toBeNull()
  })

  test('staying on the same map keeps the area on view', () => {
    useMapUiStore.getState().setActiveArea('20:112')
    useMapUiStore.getState().setActiveMap(TEYVAT_SLUG)
    expect(useMapUiStore.getState().activeArea).toBe('20:112')
  })

  test('jumping to a region shows the surface again', () => {
    useMapUiStore.getState().setActiveArea('20:112')
    useMapUiStore.getState().goToRegion('liyue')
    expect(useMapUiStore.getState().activeArea).toBeNull()
  })
})

describe('map store way in', () => {
  const show = () => {
    useMapUiStore.getState().setWayIn('off-7')
    expect(useMapUiStore.getState().wayIn).toBe('off-7')
  }

  beforeEach(() => {
    useMapUiStore.setState({
      activeMapSlug: TEYVAT_SLUG,
      activeArea: '20:112',
      selectedMarkerId: 'off-7',
      wayIn: null,
    })
  })

  test('is shown for a marker until that marker is left', () => {
    show()
    // Tapping the selected marker again does not leave it
    useMapUiStore.getState().setSelectedMarker('off-7')
    expect(useMapUiStore.getState().wayIn).toBe('off-7')
    useMapUiStore.getState().setSelectedMarker('off-8')
    expect(useMapUiStore.getState().wayIn).toBeNull()
    show()
    useMapUiStore.getState().setSelectedMarker(null)
    expect(useMapUiStore.getState().wayIn).toBeNull()
  })

  test('is left with the area on view', () => {
    show()
    // Setting the area that is on view already is not leaving it
    useMapUiStore.getState().setActiveArea('20:112')
    expect(useMapUiStore.getState().wayIn).toBe('off-7')
    useMapUiStore.getState().setActiveArea('20:42')
    expect(useMapUiStore.getState().wayIn).toBeNull()
    show()
    useMapUiStore.getState().setActiveArea(null)
    expect(useMapUiStore.getState().wayIn).toBeNull()
  })

  test('is left with the map and with a jump to a region', () => {
    show()
    // Staying on the map keeps it
    useMapUiStore.getState().setActiveMap(TEYVAT_SLUG)
    expect(useMapUiStore.getState().wayIn).toBe('off-7')
    useMapUiStore.getState().setActiveMap('enkanomiya')
    expect(useMapUiStore.getState().wayIn).toBeNull()
    show()
    useMapUiStore.getState().goToRegion('liyue')
    expect(useMapUiStore.getState().wayIn).toBeNull()
  })

  test('is hidden on request', () => {
    show()
    useMapUiStore.getState().setWayIn(null)
    expect(useMapUiStore.getState().wayIn).toBeNull()
  })
})
