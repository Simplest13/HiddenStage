import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'

type Account = {
  email: string
  password: string
  accountType: 'CUSTOMER' | 'PROVIDER'
}

const account = (prefix: string, accountType: Account['accountType']): Account => {
  const email = process.env[`HS_E2E_${prefix}_EMAIL`]
  const password = process.env[`HS_E2E_${prefix}_PASSWORD`]
  if (!email || !password) throw new Error(`Missing HS_E2E_${prefix}_EMAIL/PASSWORD; credentials must be supplied out of band.`)
  return { email, password, accountType }
}

async function login(context: BrowserContext, user: Account) {
  const page = await context.newPage()
  await page.goto('/auth/login')
  await page.getByLabel('Email address').fill(user.email)
  await page.getByLabel('Password', { exact: true }).fill(user.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).not.toHaveURL(/\/auth\/login/, { timeout: 30_000 })
  const response = await context.request.get('/api/v1/auth/me/')
  expect(response.ok()).toBe(true)
  const identity = await response.json()
  expect(identity.email).toBe(user.email)
  expect(identity.accountType).toBe(user.accountType)
  return page
}

test('independent customer, manager, unrelated, and reviewer contexts stay isolated', async ({ browser }: { browser: Browser }) => {
  const customer = account('CUSTOMER', 'CUSTOMER')
  const manager = account('MANAGER', 'PROVIDER')
  const otherCustomer = account('OTHER_CUSTOMER', 'CUSTOMER')
  const otherManager = account('OTHER_MANAGER', 'PROVIDER')
  const reviewer = account('REVIEWER', 'PROVIDER')

  const contexts = await Promise.all([customer, manager, otherCustomer, otherManager, reviewer].map(() => browser.newContext()))
  try {
    const [customerPage, managerPage, otherCustomerPage, otherManagerPage, reviewerPage] = await Promise.all([
      login(contexts[0], customer), login(contexts[1], manager), login(contexts[2], otherCustomer),
      login(contexts[3], otherManager), login(contexts[4], reviewer),
    ])
    await customerPage.screenshot({ path: 'e2e-artifacts/infra-customer.png', fullPage: true })
    await managerPage.screenshot({ path: 'e2e-artifacts/infra-manager.png', fullPage: true })

    await customerPage.reload()
    expect((await contexts[1].request.get('/api/v1/auth/me/')).json()).resolves.toMatchObject({ email: manager.email })
    expect((await contexts[0].request.get('/api/v1/auth/me/')).json()).resolves.toMatchObject({ email: customer.email })
    expect((await contexts[2].request.get('/api/v1/auth/me/')).json()).resolves.toMatchObject({ email: otherCustomer.email })
    expect((await contexts[3].request.get('/api/v1/auth/me/')).json()).resolves.toMatchObject({ email: otherManager.email })
    expect((await contexts[4].request.get('/api/v1/auth/me/')).json()).resolves.toMatchObject({ email: reviewer.email })

    const forbidden = await contexts[0].request.get('/api/v1/me/provider-profile/')
    expect([401, 403, 404]).toContain(forbidden.status())

    await customerPage.getByRole('button', { name: 'Sign out' }).click()
    expect((await contexts[0].request.get('/api/v1/auth/me/')).status()).toBe(401)
    expect((await contexts[1].request.get('/api/v1/auth/me/')).json()).resolves.toMatchObject({ email: manager.email })
  } finally {
    await Promise.all(contexts.map((context) => context.close()))
  }

  const recreated = await browser.newContext()
  try {
    expect((await recreated.request.get('/api/v1/auth/me/')).status()).toBe(401)
  } finally {
    await recreated.close()
  }
})
