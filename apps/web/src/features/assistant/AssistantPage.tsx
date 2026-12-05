import * as React from 'react'
import { Bot, Clock, FileText, Lock, Send, Square, Trash2 } from 'lucide-react'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Checkbox, Switch } from '@/components/ui/primitives'
import { AIDisclaimer, DemoBadge, PageHeader } from '@/components/feedback/states'
import { useRecords } from '@/services/queries'
import { useSessionStore } from '@/stores/session'
import { useCountdown } from '@/hooks/use-media'
import { env } from '@/lib/env'
import { api } from '@/services/api/endpoints'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  text: string
  sources?: string[]
}

export function AssistantPage() {
  const isDemo = useSessionStore((s) => s.isDemo)
  const recordsQuery = useRecords()
  const records = recordsQuery.data?.data ?? []

  const [selectedDocIds, setSelectedDocIds] = React.useState<string[]>(['rec-1'])
  const [aiConsent, setAiConsent] = React.useState(false)
  const [prompt, setPrompt] = React.useState('')
  const [messages, setMessages] = React.useState<ChatMessage[]>([])
  const [generating, setGenerating] = React.useState(false)
  const [sessionSeed, setSessionSeed] = React.useState(1)
  const secondsLeft = useCountdown(1800, sessionSeed)
  const abortRef = React.useRef<AbortController | null>(null)

  const toggleDoc = (id: string) => {
    setSelectedDocIds((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  }

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!prompt.trim() || !aiConsent) return
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: prompt.trim() }
    setMessages((m) => [...m, userMsg])
    setPrompt('')
    setGenerating(true)

    const ctrl = new AbortController()
    abortRef.current = ctrl

    try {
      const { jobId } = await api.ai.createJob(
        { task: 'grounded_summary', inputRef: selectedDocIds.join(',') || 'none', modelId: 'medgemma-2-e4b' },
        { signal: ctrl.signal },
      )
      const res = await api.ai.getJob(jobId, { signal: ctrl.signal })
      setMessages((m) => [
        ...m,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.findings.map((f) => f.label).join('\n') || 'No grounded summary returned.',
          sources: selectedDocIds,
        },
      ])
    } catch {
      const attachedNames = records
        .filter((r) => selectedDocIds.includes(r.id))
        .map((r) => r.title)
      setMessages((m) => [
        ...m,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: env.apiBaseUrl
            ? 'AI Health Assistant backend (/api/v1/ai/jobs) could not be reached. No summary was generated.'
            : isDemo
              ? `Demo mode notice: No live MedGemma server is connected in this frontend-only build. When connected, this grounded adapter summarises only your selected records (${attachedNames.join(', ') || 'none selected'}), cites source lines, and never diagnoses or prescribes.`
              : 'MedGemma / OCR assistant endpoint is not configured.',
          sources: attachedNames,
        },
      ])
    } finally {
      setGenerating(false)
      abortRef.current = null
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Assistive Medical Explanation"
        title="AI Health Assistant"
        description="Explains selected medical documents using grounded references. Temporary in-memory chat — never persisted to browser storage."
        badge={isDemo ? <DemoBadge /> : undefined}
        actions={
          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
            <Clock className="size-3.5 text-primary" aria-hidden />
            <span>Session expires in {Math.floor(secondsLeft / 60)}m</span>
          </div>
        }
      />

      <AIDisclaimer />

      <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
        {/* Context picker & safety controls */}
        <div className="space-y-4">
          <Panel>
            <PanelHeader icon={<FileText />} title="Selected Document Context" description="Only checked records are included as context." />
            <PanelBody className="space-y-2 text-xs">
              {records.map((r) => (
                <label key={r.id} className="flex cursor-pointer items-start gap-2 rounded-xl border border-border p-2.5 hover:border-border-strong">
                  <Checkbox checked={selectedDocIds.includes(r.id)} onCheckedChange={() => toggleDoc(r.id)} />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{r.title}</p>
                    <p className="text-[11px] text-muted-foreground">{r.folder}</p>
                  </div>
                </label>
              ))}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Consent & Model Adapters" />
            <PanelBody className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span>Allow AI context processing</span>
                <Switch checked={aiConsent} onCheckedChange={setAiConsent} aria-label="Allow AI processing consent" />
              </div>
              <div className="flex items-start gap-2 rounded-xl border border-border bg-muted/40 p-2.5 text-[11px] text-muted-foreground">
                <Lock className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                <span>Temporary chat: messages stay in RAM only and clear on refresh or session expiry.</span>
              </div>
              <div className="space-y-1 text-[11px] text-muted-foreground">
                <p>• MedGemma 2 E4B: <Badge tone="neutral">Adapter ready</Badge></p>
                <p>• MedSigLIP retrieval: <Badge tone="neutral">Adapter ready</Badge></p>
                <p>• OCR parser: <Badge tone="neutral">Adapter ready</Badge></p>
              </div>
            </PanelBody>
          </Panel>
        </div>

        {/* Conversation panel */}
        <Panel className="flex min-h-[460px] flex-col">
          <PanelHeader
            icon={<Bot />}
            title="Grounded Explanation Session"
            action={
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setMessages([])
                  setSessionSeed((s) => s + 1)
                }}
              >
                <Trash2 /> Clear chat
              </Button>
            }
          />
          <PanelBody className="flex flex-1 flex-col justify-between gap-4">
            <div className="flex-1 space-y-3 overflow-y-auto pr-1 scrollbar-thin">
              {messages.length === 0 && (
                <div className="rounded-2xl border border-dashed border-border-strong p-6 text-center text-xs text-muted-foreground">
                  Select one or more records on the left, confirm AI-processing consent, and ask for plain-language terminology explanations. Uploaded report text is treated strictly as untrusted data.
                </div>
              )}

              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm ${
                    m.role === 'user' ? 'ml-auto bg-primary/15 text-foreground' : 'border border-border bg-muted/40'
                  }`}
                >
                  <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                  {m.sources && m.sources.length > 0 && (
                    <p className="mt-2 font-mono text-[10px] text-muted-foreground">
                      Sources: {m.sources.join(', ')}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={sendMessage} className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row">
              <Input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                disabled={!aiConsent || generating}
                placeholder={aiConsent ? 'Ask to explain terms in your selected documents…' : 'Enable AI-processing consent on the left to ask a question'}
              />
              {generating ? (
                <Button type="button" variant="danger" onClick={() => abortRef.current?.abort()}>
                  <Square /> Stop
                </Button>
              ) : (
                <Button type="submit" disabled={!aiConsent || !prompt.trim()}>
                  <Send /> Send
                </Button>
              )}
            </form>
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}
