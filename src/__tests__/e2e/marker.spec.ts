import type { Page } from '@playwright/test'
import { defaultSelectionPoints, expect, markerTotal, test } from './fixtures'

// Opens Teyvat and waits until its opening markers are on screen
async function openTeyvat(page: Page) {
  await page.goto('./')
  await expect(page.getByText(markerTotal(defaultSelectionPoints().length))).toBeVisible({
    timeout: 30_000,
  })
}

test('markers underground are on the map from the start, with the rest', async ({ page }) => {
  const underground = defaultSelectionPoints().filter((p) => p.iconSign).length
  expect(underground).toBeGreaterThan(0)
  await openTeyvat(page)
  // The opening total counts both kinds; it used to leave the underground ones out
  await expect(page.getByText(markerTotal(defaultSelectionPoints().length))).toBeVisible()
})
