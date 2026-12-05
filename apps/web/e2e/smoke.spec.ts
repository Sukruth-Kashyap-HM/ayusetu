import { expect, test } from '@playwright/test'

const VIEWPORTS = [360, 390, 412, 768, 1024, 1440, 1920]

test('landing page renders with zero horizontal overflow across viewports', async ({ page }) => {
  for (const width of VIEWPORTS) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/')
    await expect(page.getByRole('heading', { name: /RAD.*RELAY/i })).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
    expect(overflow, `Horizontal overflow detected at width ${width}px`).toBe(false)
  }
})

test('demo workspace flow navigates across core modules cleanly', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/auth/login')
  await page.getByRole('button', { name: /Enter Demo Workspace/i }).click()
  await expect(page).toHaveURL(/\/app$/)
  await expect(page.getByText(/Demo data/i).first()).toBeVisible()

  await page.goto('/app/carelink')
  await expect(page.getByText(/Resumable Medical Handoff/i)).toBeVisible()

  await page.goto('/app/woundlens')
  await expect(page.getByText(/AI-assisted research output/i)).toBeVisible()

  await page.goto('/app/radiology')
  await expect(page.getByText(/Medical-Image Analysis Workspace/i)).toBeVisible()
})
