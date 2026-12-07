import { describe, expect, it } from 'vitest'
import { filterWorkspaceConfig, getWorkspaceConfig } from './workspaceConfig'
import { routes } from '../app/routes/routePaths'

describe('workspace navigation release filtering', () => {
  it('hides disabled connection and execution capabilities', () => {
    const config = filterWorkspaceConfig(getWorkspaceConfig('provider', 'MANAGER'), {
      secure_customer_manager_connections: false,
      restricted_messaging: false,
      execution_management: false,
      associated_provider_networks: true,
      worker_marketplace: false,
    })
    const hrefs = config.items.map((item) => item.href)
    expect(hrefs).not.toContain(routes.provider.customerNetwork)
    expect(hrefs).not.toContain(routes.provider.assignments)
    expect(hrefs).not.toContain(routes.provider.execution)
    expect(hrefs).not.toContain(routes.provider.networkDiscover)
    expect(hrefs).toContain(routes.provider.network)
  })

  it('fails closed while release metadata is unavailable', () => {
    const config = filterWorkspaceConfig(getWorkspaceConfig('customer'), undefined)
    expect(config.items.map((item) => item.href)).not.toContain(routes.customer.network)
  })

  it('exposes secure customer-manager navigation only when explicitly enabled', () => {
    const customer = filterWorkspaceConfig(getWorkspaceConfig('customer'), {
      secure_customer_manager_connections: true,
    })
    const provider = filterWorkspaceConfig(getWorkspaceConfig('provider', 'MANAGER'), {
      secure_customer_manager_connections: true,
    })
    expect(customer.items.map((item) => item.href)).toContain(routes.customer.network)
    expect(provider.items.map((item) => item.href)).toContain(routes.provider.customerNetwork)
  })
})
