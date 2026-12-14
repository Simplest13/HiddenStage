import { chromium } from 'playwright'

const BASE = process.env.BASE ?? 'http://127.0.0.1:5200'
const browser = await chromium.launch()
const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`)
}

async function pageFor(width, height, theme = 'light', opts = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: opts.reduced ? 'reduce' : 'no-preference' })
  await ctx.addInitScript((t) => {
    localStorage.setItem('hiddenstage-theme', t)
    document.documentElement?.setAttribute('data-theme', t)
  }, theme)
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(BASE + (opts.path ?? '/'))
  await page.waitForTimeout(1200)
  return { ctx, page, errors }
}

// 1. Overflow + hero frame at every width, both themes
for (const theme of ['light', 'dark']) {
  for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920, 2560]) {
    const { ctx, page, errors } = await pageFor(width, 900, theme)
    const m = await page.evaluate(() => {
      const frame = document.querySelector('.stage-hero__frame')
      const r = frame.getBoundingClientRect()
      const headings = ['.corporate-experiences-section h2', '.corporate-audience-grid h2', '.corporate-faq-layout h2']
        .map((s) => {
          const el = document.querySelector(s)
          if (!el) return null
          const cs = getComputedStyle(el)
          const rr = el.getBoundingClientRect()
          return { s, color: cs.color, w: Math.round(rr.width), h: Math.round(rr.height) }
        })
      return {
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        frameW: Math.round(r.width),
        frameH: Math.round(r.height),
        headings,
      }
    })
    check(`${theme} ${width} no horizontal overflow`, m.overflow <= 0, `overflow=${m.overflow}`)
    check(`${theme} ${width} hero image frame rendered`, m.frameW > 200 && m.frameH > 200, `${m.frameW}x${m.frameH}`)
    check(`${theme} ${width} key headings have size`, m.headings.every((h) => h && h.w > 80 && h.h > 20), JSON.stringify(m.headings.map((h) => h?.w)))
    check(`${theme} ${width} no runtime errors`, errors.length === 0, errors.join(' | '))
    await ctx.close()
  }
}

// 2. Sticky header does not cover anchored section headings
for (const width of [1440, 390]) {
  const { ctx, page } = await pageFor(width, 900, 'light')
  await page.evaluate(() => { location.hash = '#experiences' })
  await page.waitForTimeout(900)
  const m = await page.evaluate(() => {
    const header = document.querySelector('.site-header').getBoundingClientRect()
    const eyebrow = document.querySelector('#experiences .eyebrow').getBoundingClientRect()
    return { headerBottom: Math.round(header.bottom), eyebrowTop: Math.round(eyebrow.top) }
  })
  check(`anchor ${width} clears sticky header`, m.eyebrowTop >= m.headerBottom, JSON.stringify(m))
  await ctx.close()
}

// 3. Header rows stay on one line at desktop widths
for (const width of [1121, 1280, 1440]) {
  const { ctx, page } = await pageFor(width, 900, 'light')
  const m = await page.evaluate(() => {
    const navHeights = [...document.querySelectorAll('.site-nav > a')].map((a) => Math.round(a.getBoundingClientRect().height))
    const login = document.querySelector('.site-nav__login')
    const buttons = [...document.querySelectorAll('.site-nav__actions .button')].map((b) => Math.round(b.getBoundingClientRect().height))
    return {
      navHeights,
      loginH: login ? Math.round(login.getBoundingClientRect().height) : null,
      buttons,
      headerH: Math.round(document.querySelector('.site-header').getBoundingClientRect().height),
    }
  })
  check(`header ${width} nav single line`, m.navHeights.every((h) => h <= 40) && (m.loginH === null || m.loginH <= 40), JSON.stringify(m))
  check(`header ${width} buttons unwrapped`, m.buttons.every((h) => h <= 44) && m.headerH <= 90, JSON.stringify(m))
  await ctx.close()
}

// 4. Mobile menu opens, stacks buttons, no overlap with hero copy
{
  const { ctx, page } = await pageFor(390, 844, 'light')
  await page.locator('.mobile-menu-button').click()
  await page.waitForTimeout(400)
  const m = await page.evaluate(() => {
    const nav = document.querySelector('.site-nav')
    const btn = document.querySelectorAll('.site-nav__actions .button')
    const navRect = nav.getBoundingClientRect()
    return {
      visible: getComputedStyle(nav).display,
      buttons: [...btn].map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)] }),
      navRight: Math.round(navRect.right),
      viewport: window.innerWidth,
    }
  })
  check('mobile menu opens', m.visible === 'flex', m.visible)
  check('mobile menu buttons full width', m.buttons.every(([w]) => w > 250), JSON.stringify(m.buttons))
  check('mobile menu inside viewport', m.navRight <= m.viewport, JSON.stringify(m))
  await ctx.close()
}

// 5. Theme toggle + persistence
{
  const { ctx, page } = await pageFor(1440, 900, 'light')
  await page.locator('.theme-toggle-btn').click()
  await page.waitForTimeout(400)
  const after = await page.evaluate(() => ({
    attr: document.documentElement.getAttribute('data-theme'),
    stored: localStorage.getItem('hiddenstage-theme'),
    h2: getComputedStyle(document.querySelector('.corporate-audience-grid h2')).color,
    faq: getComputedStyle(document.querySelector('.corporate-faq-layout h2')).color,
  }))
  check('theme toggle switches and persists', after.attr === 'dark' && after.stored === 'dark', JSON.stringify(after))
  await page.reload()
  await page.waitForTimeout(1000)
  await ctx.close()

  // persistence without a seeding init script
  const clean = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const cp = await clean.newPage()
  await cp.goto(BASE + '/')
  await cp.waitForTimeout(900)
  await cp.locator('.theme-toggle-btn').click()
  await cp.waitForTimeout(300)
  await cp.reload()
  await cp.waitForTimeout(1000)
  const p2 = await cp.evaluate(() => ({ attr: document.documentElement.getAttribute('data-theme'), stored: localStorage.getItem('hiddenstage-theme') }))
  check('theme persists after reload', p2.attr === 'dark' && p2.stored === 'dark', JSON.stringify(p2))
  await clean.close()
}

// 6. Reduced motion keeps content visible
{
  const { ctx, page } = await pageFor(1440, 900, 'light', { reduced: true })
  const m = await page.evaluate(() => {
    const els = [...document.querySelectorAll('.motion-reveal')]
    return {
      count: els.length,
      hidden: els.filter((el) => getComputedStyle(el).opacity === '0').length,
      h2Opacity: getComputedStyle(document.querySelector('.corporate-experiences-section h2')).opacity,
    }
  })
  check('reduced motion shows all reveal content', m.hidden === 0 && m.h2Opacity === '1', JSON.stringify(m))
  await ctx.close()
}

// 7. FAQ interaction
for (const theme of ['light', 'dark']) {
  const { ctx, page } = await pageFor(1440, 900, theme)
  const summary = page.locator('.corporate-faq-layout summary').first()
  await summary.scrollIntoViewIfNeeded()
  await summary.click()
  await page.waitForTimeout(300)
  const m = await page.evaluate(() => {
    const d = document.querySelector('.corporate-faq-layout details')
    const p = d.querySelector('p')
    const r = p.getBoundingClientRect()
    return { open: d.open, h: Math.round(r.height), color: getComputedStyle(p).color, overflow: document.documentElement.scrollWidth - window.innerWidth }
  })
  check(`FAQ ${theme} answer visible on open`, m.open && m.h > 20 && m.overflow <= 0, JSON.stringify(m))
  await ctx.close()
}

// 8. Authenticated header profile (initials fallback + broken image)
for (const theme of ['light', 'dark']) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 300 } })
  await ctx.addInitScript((t) => {
    localStorage.setItem('hiddenstage-theme', t)
    document.documentElement?.setAttribute('data-theme', t)
    sessionStorage.setItem('hs_session_user', JSON.stringify({
      id: 'c1', fullName: 'Ananya Rao', username: 'ananya', email: 'a@example.com', phone: '',
      avatarUrl: null, themePreference: t, emailVerified: true, emailVerificationRequired: false,
      profileCompleted: true, accountType: 'CUSTOMER', isStaff: false, isSuperuser: false,
    }))
  }, theme)
  const page = await ctx.newPage()
  await page.route('**/api/v1/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: [], count: 0, unread_count: 0 }) }))
  await page.goto(BASE + '/')
  await page.waitForTimeout(1200)
  const m = await page.evaluate(() => {
    const av = document.querySelector('.account-pfp-link .avatar')
    const pfp = document.querySelector('.account-pfp-link')
    const s = getComputedStyle(av)
    const r = av.getBoundingClientRect()
    const pr = pfp.getBoundingClientRect()
    const header = document.querySelector('.site-header').getBoundingClientRect()
    return { text: av.textContent, color: s.color, bg: s.backgroundColor, w: Math.round(r.width), h: Math.round(r.height), inHeader: pr.top >= header.top && pr.bottom <= header.bottom + 2, visible: s.visibility, opacity: s.opacity }
  })
  check(`profile avatar ${theme} visible with initials`, m.text.trim().length >= 1 && m.w >= 28 && m.visible === 'visible' && Number(m.opacity) === 1 && m.inHeader, JSON.stringify(m))
  await ctx.close()
}

// 9. Console/network sanity on a fresh load
{
  const { ctx, page } = await pageFor(1440, 900, 'dark')
  const failed = []
  page.on('requestfailed', (r) => failed.push(r.url()))
  await page.reload()
  await page.waitForTimeout(1500)
  check('no missing local assets on dark reload', failed.filter((u) => u.startsWith(BASE)).length === 0, failed.join(' | '))
  await ctx.close()
}

await browser.close()
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
if (failed.length) process.exitCode = 1
