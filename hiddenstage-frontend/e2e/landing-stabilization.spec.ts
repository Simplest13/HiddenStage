import { expect, test, type Page } from '@playwright/test'

/**
 * Guards the landing page visual contract:
 * - the hero media frame keeps its size at every breakpoint
 * - no horizontal overflow at the reviewed widths
 * - required headings keep a readable colour in both themes
 * - the sticky header does not cover anchored section headings
 * - the profile control is visible with an initials fallback
 * - the FAQ disclosure opens without layout damage
 */

const WIDTHS = [320, 390, 768, 1024, 1440, 1920]

async function seedTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((value) => {
    localStorage.setItem('hiddenstage-theme', value)
  }, theme)
}

async function seedSession(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((value) => {
    sessionStorage.setItem('hs_session_user', JSON.stringify({
      id: 'e2e-user',
      fullName: 'Ananya Rao',
      username: 'ananya',
      email: 'ananya@example.com',
      phone: '',
      avatarUrl: null,
      themePreference: value,
      emailVerified: true,
      emailVerificationRequired: false,
      profileCompleted: true,
      accountType: 'CUSTOMER',
      isStaff: false,
      isSuperuser: false,
    }))
  }, theme)
}

test.describe('Landing page stabilization', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`hero media, overflow and headings hold at every width (${theme})`, async ({ page }) => {
      await seedTheme(page, theme)
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 })
        await page.goto('/')
        const frame = page.locator('.stage-hero__frame')
        await expect(frame).toBeVisible()
        const box = await frame.boundingBox()
        expect(box?.width ?? 0).toBeGreaterThan(200)
        expect(box?.height ?? 0).toBeGreaterThan(200)
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(0)
      }

      const contrast = await page.evaluate(() => {
        const parse = (value: string) => value.match(/\d+/g)?.slice(0, 3).map(Number) ?? [0, 0, 0]
        const lum = (rgb: number[]) => {
          const [r, g, b] = rgb.map((c) => {
            const s = c / 255
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
          })
          return 0.2126 * r + 0.7152 * g + 0.0722 * b
        }
        return ['.corporate-experiences-section h2', '.corporate-audience-grid h2', '.corporate-faq-layout h2']
          .map((selector) => {
            const el = document.querySelector(selector)
            if (!el) return null
            const color = getComputedStyle(el).color
            let bg = 'rgba(0, 0, 0, 0)'
            for (let node: Element | null = el; node; node = node.parentElement) {
              const value = getComputedStyle(node).backgroundColor
              if (value && value !== 'rgba(0, 0, 0, 0)' && value !== 'transparent') {
                bg = value
                break
              }
            }
            const l1 = lum(parse(color))
            const l2 = lum(parse(bg))
            return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
          })
      })
      for (const ratio of contrast) expect(ratio ?? 0).toBeGreaterThan(4.5)
    })

    test(`profile control is visible in the header (${theme})`, async ({ page }) => {
      await seedTheme(page, theme)
      await seedSession(page, theme)
      await page.route('**/api/v1/**', (route) => {
        const isSession = route.request().url().includes('/auth/me')
        const body = isSession
          ? {
              id: 'e2e-user', full_name: 'Ananya Rao', username: 'ananya', email: 'ananya@example.com',
              phone: '', avatar_url: null, theme_preference: theme, email_verified: true,
              email_verification_required: false, profile_completed: true, role: 'CUSTOMER',
              is_staff: false, is_superuser: false,
            }
          : { results: [], count: 0, unread_count: 0 }
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
      })
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      const avatar = page.locator('.account-pfp-link .avatar')
      await expect(avatar).toBeVisible()
      await expect(avatar).toHaveText('AR')
      const style = await avatar.evaluate((el) => {
        const cs = getComputedStyle(el)
        return { color: cs.color, background: cs.backgroundColor, opacity: cs.opacity }
      })
      expect(style.opacity).toBe('1')
      expect(style.background).not.toBe('rgba(0, 0, 0, 0)')
      expect(style.color).not.toBe(style.background)
    })
  }

  test('anchored sections clear the sticky header', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/#experiences')
    await page.waitForTimeout(600)
    const gap = await page.evaluate(() => {
      const header = document.querySelector('.site-header')!.getBoundingClientRect()
      const eyebrow = document.querySelector('#experiences .eyebrow')!.getBoundingClientRect()
      return eyebrow.top - header.bottom
    })
    expect(gap).toBeGreaterThan(0)
  })

  test('FAQ disclosure opens with readable answer', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    const details = page.locator('.corporate-faq-layout details').first()
    await details.locator('summary').click()
    await expect(details).toHaveAttribute('open', '')
    const answer = details.locator('p')
    await expect(answer).toBeVisible()
    const height = (await answer.boundingBox())?.height ?? 0
    expect(height).toBeGreaterThan(20)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('mobile menu opens with full-width actions', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await page.locator('.mobile-menu-button').click()
    await expect(page.locator('#public-nav')).toBeVisible()
    const widths = await page.locator('.site-nav__actions .button').evaluateAll((nodes) =>
      nodes.map((node) => Math.round(node.getBoundingClientRect().width)),
    )
    expect(widths.length).toBeGreaterThan(0)
    for (const width of widths) expect(width).toBeGreaterThan(250)
  })
})
