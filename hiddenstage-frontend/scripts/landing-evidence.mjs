import { chromium } from 'playwright'
import fs from 'node:fs'

const BASE = process.env.BASE ?? 'http://127.0.0.1:5200'
const OUT = process.env.OUT ?? 'docs/screenshots/landing-ui-stabilization'
fs.mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch()
const summary = []
const SECTIONS = [
  ['#experiences', 'corporate-experiences'],
  ['#companies', 'companies-partners'],
  ['.corporate-pilot-section', 'pilot'],
  ['.corporate-faq-section', 'faq'],
  ['.stage-cta-wrap', 'cta'],
  ['.site-footer', 'footer'],
  ['#services', 'services'],
  ['#how-it-works', 'how-it-works'],
]

for (const theme of ['light', 'dark']) {
  for (const [width, height] of [[1440, 900], [1024, 800], [390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 })
    await ctx.addInitScript((t) => localStorage.setItem('hiddenstage-theme', t), theme)
    const page = await ctx.newPage()
    await page.goto(BASE + '/')
    await page.waitForTimeout(2200)
    await page.evaluate(() => {
      for (const el of document.querySelectorAll('.motion-reveal')) el.setAttribute('data-reveal', 'shown')
    })
    await page.waitForTimeout(400)

    await page.screenshot({ path: `${OUT}/${theme}-${width}-hero.png` })
    for (const [sel, name] of SECTIONS) {
      const el = page.locator(sel).first()
      if ((await el.count()) === 0) continue
      await el.scrollIntoViewIfNeeded()
      await page.waitForTimeout(350)
      await page.screenshot({ path: `${OUT}/${theme}-${width}-${name}.png` })
    }
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${OUT}/${theme}-${width}-full.png`, fullPage: true })

    summary.push(await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      theme: document.documentElement.getAttribute('data-theme'),
      frame: Math.round(document.querySelector('.stage-hero__frame').getBoundingClientRect().width),
      headingColor: getComputedStyle(document.querySelector('.corporate-faq-layout h2')).color,
    })))
    await ctx.close()
  }
}

// authenticated header shots (initials fallback), both themes
for (const theme of ['light', 'dark']) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 220 } })
  await ctx.addInitScript((t) => {
    localStorage.setItem('hiddenstage-theme', t)
    sessionStorage.setItem('hs_session_user', JSON.stringify({
      id: 'u1', fullName: 'Ananya Rao', username: 'ananya', email: 'a@example.com', phone: '',
      avatarUrl: null, themePreference: t, emailVerified: true, emailVerificationRequired: false,
      profileCompleted: true, accountType: 'CUSTOMER', isStaff: false, isSuperuser: false,
    }))
  }, theme)
  const page = await ctx.newPage()
  await page.route('**/api/v1/**', (route) => {
    const isSession = route.request().url().includes('/auth/me')
    const body = isSession
      ? { id: 'u1', full_name: 'Ananya Rao', username: 'ananya', email: 'a@example.com', phone: '', avatar_url: null, theme_preference: theme, email_verified: true, email_verification_required: false, profile_completed: true, role: 'CUSTOMER', is_staff: false, is_superuser: false }
      : { results: [], count: 0, unread_count: 0 }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  })
  await page.goto(BASE + '/')
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `${OUT}/${theme}-1440-header-authenticated.png` })
  await ctx.close()
}

// guest header plus open mobile menu
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  await page.goto(BASE + '/')
  await page.waitForTimeout(1200)
  await page.locator('.mobile-menu-button').click()
  await page.waitForTimeout(350)
  await page.screenshot({ path: `${OUT}/light-390-menu-open.png` })
  await ctx.close()
}

await browser.close()
console.log(BASE, JSON.stringify(summary))
