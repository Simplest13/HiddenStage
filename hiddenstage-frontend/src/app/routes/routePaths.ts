export const routes = {
  home: '/',
  authBase: '/auth',
  appBase: '/app',
  app: { settings: '/app/settings' },
  onboarding: { customer: '/onboarding/customer', provider: '/onboarding/provider' },
  services: '/services',
  experiences: '/experiences',
  corporateExperience: '/experiences/:experienceKey',
  serviceCategory: '/services/:categorySlug',
  providers: '/providers',
  providerDetail: '/providers/:providerId',
  providerServiceDetail: '/providers/:providerId/services/:serviceId',
  myNetworks: '/my-networks',
  howItWorks: '/how-it-works',
  forProfessionals: '/for-professionals',
  about: '/about',
  contact: '/contact',
  help: '/help',
  privacy: '/privacy',
  terms: '/terms',
  themePreview: '/theme-preview',
  auth: {
    login: '/auth/login',
    register: '/auth/register',
    verifyEmail: '/auth/verify-email',
    forgotPassword: '/auth/forgot-password',
    resetPassword: '/auth/reset-password',
  },
  customer: {
    home: '/app',
    bookings: '/app/bookings',
    network: '/app/network',
    payments: '/app/payments',
    onboarding: '/app/customer/onboarding',
    requests: '/app/events',
    newRequest: '/app/events/new',
    requestDetail: '/app/events/:eventId',
    requestEdit: '/app/events/:eventId/edit',
    legacyHome: '/app/customer',
    legacyRequests: '/app/customer/requests',
    legacyNewRequest: '/app/customer/requests/new',
    legacyRequestDetail: '/app/customer/requests/:requestId',
    quotes: '/app/customer/quotes',
    commitments: '/app/customer/commitments',
  },
  provider: {
    home: '/app/provider',
    profile: '/app/provider/profile',
    services: '/app/provider/services',
    coverage: '/app/provider/coverage',
    requests: '/app/provider/requests',
    procurementEvent: '/app/provider/procurement/:eventId',
    opportunities: '/app/provider/opportunities',
    cityRequests: '/app/provider/city-requests',
    network: '/app/provider/network',
    customerNetwork: '/app/provider/customer-network',
    networkDiscover: '/app/provider/network/discover',
    assignments: '/app/provider/assignments',
    assignmentDetail: '/app/provider/assignments/:assignmentId',
    execution: '/app/provider/execution',
    analytics: '/app/provider/analytics',
    quotes: '/app/provider/quotes',
    quoteForEvent: '/app/provider/quotes/:eventId',
    commitments: '/app/provider/commitments',
    settings: '/app/provider/settings',
  },
  marketplace: {
    providersForEvent: '/app/events/:eventId/providers',
    quotesForEvent: '/app/events/:eventId/quotes',
  },
  business: {
    home: '/app/business',
    profile: '/app/business/profile',
    representatives: '/app/business/representatives',
    verification: '/app/business/verification',
  },
  admin: {
    home: '/admin',
    login: '/admin/login',
    businesses: '/admin/businesses',
    customers: '/admin/customers',
    reviews: '/admin/reviews',
    triage: '/admin/triage',
    audit: '/admin/audit',
    reports: '/admin/reports',
    releaseStatus: '/admin/release-status',
    legacyHome: '/app/admin',
  },
  forbidden: '/403',
  notFound: '*',
} as const

export const routeTitles: Record<string, string> = {
  [routes.home]: 'A good event starts with the right people',
  [routes.services]: 'Explore event services',
  [routes.providers]: 'Explore event professionals',
  [routes.howItWorks]: 'How HiddenStage works',
  [routes.forProfessionals]: 'For event professionals',
  [routes.about]: 'About HiddenStage',
  [routes.contact]: 'Contact',
  [routes.help]: 'Help',
  [routes.privacy]: 'Privacy draft',
  [routes.terms]: 'Terms draft',
  [routes.customer.home]: 'Your events',
  [routes.customer.requestEdit]: 'Edit event request',
  [routes.customer.onboarding]: 'Complete your customer profile',
  [routes.customer.newRequest]: 'Create an event request',
  [routes.customer.requests]: 'My events',
  [routes.customer.quotes]: 'Quotes',
  [routes.customer.commitments]: 'Commitments',
  [routes.app.settings]: 'Account settings',
  [routes.provider.home]: 'Provider workspace',
  [routes.provider.profile]: 'Your profile',
  [routes.provider.services]: 'Services you offer',
  [routes.provider.coverage]: 'Service coverage',
  [routes.provider.requests]: 'Request inbox',
  [routes.provider.procurementEvent]: 'Procurement workspace',
  [routes.provider.opportunities]: 'Matched opportunities',
  [routes.provider.cityRequests]: 'Explore City Requests',
  [routes.provider.network]: 'My network',
  [routes.provider.customerNetwork]: 'Customer network',
  [routes.provider.networkDiscover]: 'Discover workers',
  [routes.provider.assignments]: 'Assignments',
  [routes.provider.assignmentDetail]: 'Assignment details',
  [routes.provider.execution]: 'Execution tracking',
  [routes.provider.analytics]: 'Business analytics',
  [routes.provider.quotes]: 'Your quotes',
  [routes.provider.commitments]: 'Commitments',
  [routes.business.home]: 'Business workspace',
  [routes.business.profile]: 'Business profile',
  [routes.business.representatives]: 'Representatives',
  [routes.business.verification]: 'Verification',
  [routes.admin.home]: 'Admin overview',
  [routes.admin.businesses]: 'Business review',
  [routes.admin.customers]: 'Corporate customers',
  [routes.admin.reviews]: 'Moderation queue',
  [routes.admin.triage]: 'Support triage',
  [routes.admin.audit]: 'Audit trail',
  [routes.admin.reports]: 'Trust and safety reports',
  [routes.admin.releaseStatus]: 'Release status',
}

export function serviceCategoryPath(categorySlug: string) {
  return routes.serviceCategory.replace(':categorySlug', encodeURIComponent(categorySlug))
}

export function providerDetailPath(providerId: string) {
  return routes.providerDetail.replace(':providerId', encodeURIComponent(providerId))
}

export function providerServiceDetailPath(providerId: string, serviceId: string) {
  return routes.providerServiceDetail
    .replace(':providerId', encodeURIComponent(providerId))
    .replace(':serviceId', encodeURIComponent(serviceId))
}

export function customerEventPath(eventId: string) {
  return routes.customer.requestDetail.replace(':eventId', encodeURIComponent(eventId))
}

export function customerEventEditPath(eventId: string) {
  return routes.customer.requestEdit.replace(':eventId', encodeURIComponent(eventId))
}

export function eventProvidersPath(eventId: string) {
  return routes.marketplace.providersForEvent.replace(':eventId', encodeURIComponent(eventId))
}

export function eventQuotesPath(eventId: string) {
  return routes.marketplace.quotesForEvent.replace(':eventId', encodeURIComponent(eventId))
}

export function providerQuotePath(eventId: string) {
  return routes.provider.quoteForEvent.replace(':eventId', encodeURIComponent(eventId))
}
