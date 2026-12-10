from pathlib import Path

path = Path('hiddenstage-frontend/src/features/provider/ProviderPages.tsx')
source = path.read_text(encoding='utf-8')


def cut(text: str, start: str, end: str) -> str:
    begin = text.index(start)
    finish = text.index(end, begin)
    return text[:begin] + text[finish:]


source = cut(source, "function useCategories() {", "function DashboardPage(")
source = cut(source, "function DashboardPage(", "type ProfileChecklistItem")
source = cut(source, "function ServicesPage() {", "function CoveragePage()")
source = cut(source, "function OpportunitiesPage() {", "function CommitmentsPage()")

# Remove the now-duplicated legacy commitments page, which runs to EOF.
begin = source.index("function CommitmentsPage() {")
source = source[:begin].rstrip() + "\n"

source = source.replace(
    "type Page = 'providerHome' | 'providerProfile' | 'providerServices' | 'providerCoverage' | 'providerOpportunities' | 'providerRequests' | 'providerQuotes' | 'providerQuoteEditor' | 'providerCommitments'",
    "type Page = 'providerHome' | 'providerProfile' | 'providerServices' | 'providerCoverage' | 'providerOpportunities' | 'providerRequests' | 'providerQuotes' | 'providerQuoteEditor' | 'providerCommitments' | 'providerAnalytics' | 'providerExecution'",
)

source = source.replace(
    "  if (page === 'providerCommitments') return <CommitmentsPage />\n  return <DashboardPage workspaceProfile={workspaceProfile} />",
    "  if (page === 'providerCommitments') return <CommitmentsPage />\n  if (page === 'providerAnalytics') return <ProviderAnalyticsPage />\n  if (page === 'providerExecution') return <ProviderExecutionPage />\n  return <ProviderDashboardPage workspaceProfile={workspaceProfile} />",
)

source = source.replace(
    "import { getProviderDashboardPresentation } from './providerDashboardConfig'\n",
    "import { ProviderAnalyticsPage, ProviderDashboardPage, ProviderExecutionPage } from './ProviderBusinessPages'\nimport {\n  CommitmentsPage,\n  InboxPage,\n  OpportunitiesPage,\n  QuotationsPage,\n  QuoteEditorPage,\n  ServicesPage,\n} from './ProviderOperationsPages'\nimport { PageHeading, useCategories } from './providerUi'\n",
)

path.write_text(source, encoding='utf-8')
print('remaining lines:', len(source.splitlines()))
