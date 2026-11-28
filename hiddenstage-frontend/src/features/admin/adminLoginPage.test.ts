import { describe, expect, it } from 'vitest'
import loginPageSource from './AdminLoginPage.tsx?raw'

// Regression guard for BUG-01 / HS-001: the admin portal once shipped a superuser
// email and password, and pre-filled them. Neither may return to the source, because
// Vite compiles every string in this file into the public bundle.
describe('admin login page', () => {
  it('does not contain a staff identity or password', () => {
    expect(loginPageSource).not.toContain('admin@hiddenstage.in')
    expect(loginPageSource).not.toContain('Admin@HiddenStage2026')
  })

  it('does not pre-fill the email field with any address', () => {
    expect(loginPageSource).not.toMatch(/useState\(\s*['"][^'"]*@[^'"]*['"]\s*\)/)
  })
})