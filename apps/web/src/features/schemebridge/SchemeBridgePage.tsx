import * as React from 'react'
import { CheckSquare, ExternalLink, Info, Landmark, Search, ShieldAlert } from 'lucide-react'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel'
import { Input, Label, NativeSelect } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/primitives'
import { EmptyState, PageHeader, SourceBadge } from '@/components/feedback/states'
import { useSchemes } from '@/services/queries'
import { useUiStore, type Locale } from '@/stores/ui'
import { LOCALE_LABELS } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'

export function SchemeBridgePage() {
  const locale = useUiStore((s) => s.locale)
  const setLocale = useUiStore((s) => s.setLocale)

  const [stateFilter, setStateFilter] = React.useState('')
  const [search, setSearch] = React.useState('')
  const [hasRationCard, setHasRationCard] = React.useState(false)
  const [needsDialysis, setNeedsDialysis] = React.useState(false)
  const [checkedDocs, setCheckedDocs] = React.useState<Record<string, boolean>>({})

  const schemesQuery = useSchemes(stateFilter || undefined)

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return (schemesQuery.data?.data ?? []).filter((s) => {
      if (q && !s.name.toLowerCase().includes(q) && !s.summary.toLowerCase().includes(q)) return false
      if (needsDialysis && s.id !== 'pmndp' && s.id !== 'pmjay' && s.id !== 'abark') return false
      if (hasRationCard && !s.documents.some((d) => d.toLowerCase().includes('ration') || d.toLowerCase().includes('aadhaar'))) return false
      return true
    })
  }, [schemesQuery.data?.data, search, needsDialysis, hasRationCard])

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="SchemeBridge · Public Healthcare Discovery"
        title="Government Healthcare Schemes & Document Checklists"
        description="Plain-language summaries linked to official portals. Source-backed catalogue architecture — never hardcodes stale eligibility guarantees."
        badge={<SourceBadge source={schemesQuery.data?.source} />}
        actions={
          <div className="flex items-center gap-2">
            <Label htmlFor="scheme-lang" className="text-xs">Language:</Label>
            <NativeSelect
              id="scheme-lang"
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
              className="h-9 w-auto rounded-full px-3 pr-8 text-xs"
            >
              {(Object.keys(LOCALE_LABELS) as Locale[]).map((code) => (
                <option key={code} value={code}>
                  {LOCALE_LABELS[code]}
                </option>
              ))}
            </NativeSelect>
          </div>
        }
      />

      {/* Non-guarantee disclaimer */}
      <div role="note" className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning/[0.07] px-4 py-3 text-xs text-warning">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p>
          <strong>Information only — not an official eligibility determination.</strong> RAD-RELAY never promises coverage, cashless treatment, or reimbursement. Always verify criteria and apply through the linked official government portal or empanelled facility.
        </p>
      </div>

      {/* Filters */}
      <Panel>
        <PanelBody className="grid gap-4 md:grid-cols-[1fr_200px_1fr]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3.5 size-4 text-muted-foreground" aria-hidden />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search schemes (e.g. PM-JAY, Dialysis, Janaushadhi)…" className="pl-9" />
          </div>
          <NativeSelect aria-label="Filter by state" value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}>
            <option value="">All India + State</option>
            <option value="Karnataka">Karnataka</option>
          </NativeSelect>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="flex cursor-pointer items-center gap-2">
              <Checkbox checked={hasRationCard} onCheckedChange={(v) => setHasRationCard(Boolean(v))} />
              <span>Has Aadhaar / Ration Card</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <Checkbox checked={needsDialysis} onCheckedChange={(v) => setNeedsDialysis(Boolean(v))} />
              <span>Dialysis / tertiary care</span>
            </label>
          </div>
        </PanelBody>
      </Panel>

      {/* Scheme cards */}
      {filtered.length === 0 ? (
        <EmptyState title="No schemes match those filters" description="Clear one or more filters to view the full official catalogue." />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {filtered.map((scheme) => (
            <Panel key={scheme.id}>
              <PanelHeader
                icon={<Landmark />}
                title={scheme.name}
                description={scheme.sourceName}
                action={<Badge tone={scheme.level === 'state' ? 'info' : 'primary'}>{scheme.state ?? 'Central'}</Badge>}
              />
              <PanelBody className="space-y-4 text-xs">
                <p className="text-sm leading-relaxed text-foreground/90">{scheme.summary}</p>

                <div>
                  <p className="mb-1 font-semibold">Reported benefits</p>
                  <ul className="space-y-1 text-muted-foreground">
                    {scheme.benefits.map((b) => (
                      <li key={b}>• {b}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 font-semibold">
                    <CheckSquare className="size-3.5 text-primary" aria-hidden /> Document checklist
                  </p>
                  <div className="space-y-1.5">
                    {scheme.documents.map((doc) => {
                      const key = `${scheme.id}:${doc}`
                      return (
                        <label key={key} className="flex cursor-pointer items-center gap-2 text-muted-foreground">
                          <Checkbox checked={Boolean(checkedDocs[key])} onCheckedChange={(v) => setCheckedDocs((p) => ({ ...p, [key]: Boolean(v) }))} />
                          <span className={checkedDocs[key] ? 'line-through opacity-60' : ''}>{doc}</span>
                        </label>
                      )
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Info className="size-3.5" aria-hidden />
                    Last verified: {scheme.lastVerified ? formatDate(scheme.lastVerified) : 'Pending portal verification'}
                  </span>
                  <a
                    href={scheme.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
                  >
                    Official portal <ExternalLink className="size-3.5" />
                  </a>
                </div>
              </PanelBody>
            </Panel>
          ))}
        </div>
      )}
    </div>
  )
}
