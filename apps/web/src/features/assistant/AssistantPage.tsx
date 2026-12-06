import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Bot, Clock, FileText, Lock, Mic, MicOff, Plus, Send, Square, Trash2, Volume2, VolumeX } from 'lucide-react'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Checkbox, Switch } from '@/components/ui/primitives'
import { AIDisclaimer, DemoBadge, PageHeader } from '@/components/feedback/states'
import { qk, useHealthFacts, useRecords } from '@/services/queries'
import { useSessionStore } from '@/stores/session'
import { useUiStore } from '@/stores/ui'
import { useCountdown } from '@/hooks/use-media'
import { isApiConfigured } from '@/lib/env'
import { api } from '@/services/api/endpoints'
import { toast } from 'sonner'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  sources?: string[]
  suggestedFact?: { factType: string; label: string; value: string } | null
}

export function AssistantPage() {
  const qc = useQueryClient()
  const isDemo = useSessionStore((s) => s.isDemo)
  const locale = useUiStore((s) => s.locale)
  const recordsQuery = useRecords()
  const factsQuery = useHealthFacts()

  const records = recordsQuery.data?.data ?? []
  const facts = factsQuery.data?.data ?? []

  const [selectedDocIds, setSelectedDocIds] = React.useState<string[]>([])
  const [aiConsent, setAiConsent] = React.useState(true)
  const [prompt, setPrompt] = React.useState('')
  const [messages, setMessages] = React.useState<ChatMessage[]>([])
  const [sessionId, setSessionId] = React.useState<string | undefined>(undefined)
  const [generating, setGenerating] = React.useState(false)
  const [sessionSeed, setSessionSeed] = React.useState(1)
  const [listening, setListening] = React.useState(false)
  const [speaking, setSpeaking] = React.useState(false)
  const secondsLeft = useCountdown(1800, sessionSeed)
  const abortRef = React.useRef<AbortController | null>(null)

  const toggleDoc = (id: string) => setSelectedDocIds((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  const startVoiceInput = () => {
    if (!aiConsent) {
      toast.error('Enable AI-processing consent before using microphone transcription.')
      return
    }
    type SpeechRec = new () => { lang: string; interimResults: boolean; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void; start: () => void }
    const SR = (window as unknown as { SpeechRecognition?: SpeechRec; webkitSpeechRecognition?: SpeechRec }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: SpeechRec }).webkitSpeechRecognition
    if (!SR) {
      toast.info('Web Speech recognition is not supported in this browser (MedASR backend requires HF_TOKEN).')
      return
    }
    const rec = new SR()
    rec.lang = locale === 'hi' ? 'hi-IN' : locale === 'kn' ? 'kn-IN' : 'en-IN'
    rec.interimResults = false
    setListening(true)
    rec.onresult = (e) => {
      const txt = e.results[0]?.[0]?.transcript ?? ''
      setPrompt((p) => (p ? `${p} ${txt}` : txt))
    }
    rec.onend = () => setListening(false)
    rec.onerror = () => {
      setListening(false)
      toast.error('Microphone permission denied or speech unavailable.')
    }
    rec.start()
  }

  const speakText = (text: string) => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const utt = new SpeechSynthesisUtterance(text)
    utt.lang = locale === 'hi' ? 'hi-IN' : locale === 'kn' ? 'kn-IN' : 'en-IN'
    utt.onend = () => setSpeaking(false)
    setSpeaking(true)
    window.speechSynthesis.speak(utt)
  }

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!prompt.trim() || !aiConsent) return
    const text = prompt.trim()
    setMessages((m) => [...m, { id: `u-${Date.now()}`, role: 'user', text }])
    setPrompt('')
    setGenerating(true)

    const ctrl = new AbortController()
    abortRef.current = ctrl

    try {
      if (!isApiConfigured || isDemo) {
        const attachedNames = records.filter((r) => selectedDocIds.includes(r.id)).map((r) => r.title)
        setMessages((m) => [
          ...m,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: `Demo mode notice: Sign in with the AYUSETHU backend to route through the ephemeral TTL store & MedGemma adapter. Attached context: ${attachedNames.join(', ') || 'none'}.`,
            sources: attachedNames,
          },
        ])
        return
      }
      const res = await api.assistant.chat(
        { session_id: sessionId, message: text, document_ids: selectedDocIds, ai_consent_confirmed: true, language: locale },
        { signal: ctrl.signal },
      )
      setSessionId(res.sessionId)
      setMessages((m) => [
        ...m,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          sources: res.sources.map((s) => s.title),
          suggestedFact: res.suggestedFact,
        },
      ])
    } catch (err) {
      setMessages((m) => [
        ...m,
        { id: `a-${Date.now()}`, role: 'assistant', text: `Assistant request error: ${err instanceof Error ? err.message : 'unavailable'}` },
      ])
    } finally {
      setGenerating(false)
      abortRef.current = null
    }
  }

  const clearConversation = async () => {
    window.speechSynthesis?.cancel()
    setSpeaking(false)
    if (sessionId && isApiConfigured && !isDemo) {
      await api.assistant.clear(sessionId).catch(() => undefined)
    }
    setMessages([])
    setSessionId(undefined)
    setSessionSeed((s) => s + 1)
    toast.info('Ephemeral chat cleared from memory.')
  }

  const saveConfirmedFact = async (fact: { factType: string; label: string; value: string }) => {
    try {
      await api.health.createFact({ fact_type: fact.factType, label: fact.label, value: fact.value, user_consented: true })
      await qc.invalidateQueries({ queryKey: qk.healthFacts })
      toast.success('Health fact saved to your consented durable profile.')
    } catch {
      toast.error('Sign in with the AYUSETHU backend to save persistent health facts.')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Assistive Medical & Voice Explanation"
        title="AI & Voice Health Assistant"
        description="Grounded strictly in selected documents and consented health facts. Ephemeral TTL memory only — deleted on clear, logout, or expiry."
        badge={isDemo ? <DemoBadge /> : undefined}
        actions={
          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
            <Clock className="size-3.5 text-primary" aria-hidden />
            <span>TTL {Math.floor(secondsLeft / 60)}m</span>
          </div>
        }
      />

      <AIDisclaimer />

      <div className="grid gap-5 lg:grid-cols-[310px_1fr]">
        <div className="space-y-4">
          <Panel>
            <PanelHeader icon={<FileText />} title="Selected Document Context" />
            <PanelBody className="space-y-2 text-xs">
              {records.length === 0 ? (
                <p className="text-muted-foreground">No records in HealthBridge yet.</p>
              ) : (
                records.map((r) => (
                  <label key={r.id} className="flex cursor-pointer items-start gap-2 rounded-xl border border-border p-2.5">
                    <Checkbox checked={selectedDocIds.includes(r.id)} onCheckedChange={() => toggleDoc(r.id)} />
                    <span className="truncate font-medium">{r.title}</span>
                  </label>
                ))
              )}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Consent & Persistent Facts" />
            <PanelBody className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span>Allow AI & Voice processing</span>
                <Switch checked={aiConsent} onCheckedChange={setAiConsent} aria-label="AI processing consent" />
              </div>
              <div className="flex items-start gap-2 rounded-xl border border-border bg-muted/40 p-2.5 text-[11px] text-muted-foreground">
                <Lock className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                <span>Raw chats stay in ephemeral RAM/Redis TTL only. Saved facts below require your explicit confirmation.</span>
              </div>
              {facts.length > 0 && (
                <div className="space-y-1.5 border-t border-border pt-2">
                  <p className="font-semibold">Consented health facts</p>
                  {facts.map((f) => (
                    <div key={f.id} className="flex items-center justify-between rounded-lg border border-border px-2.5 py-1.5">
                      <span className="truncate">{f.label}: {f.value}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.health.deleteFact(f.id)
                          await qc.invalidateQueries({ queryKey: qk.healthFacts })
                        }}
                        className="text-danger hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </PanelBody>
          </Panel>
        </div>

        <Panel className="flex min-h-[480px] flex-col">
          <PanelHeader
            icon={<Bot />}
            title="Grounded Session"
            action={
              <div className="flex gap-2">
                {speaking && (
                  <Button type="button" size="sm" variant="outline" onClick={() => { window.speechSynthesis?.cancel(); setSpeaking(false) }}>
                    <VolumeX /> Stop voice
                  </Button>
                )}
                <Button type="button" size="sm" variant="ghost" onClick={clearConversation}>
                  <Trash2 /> Clear chat
                </Button>
              </div>
            }
          />
          <PanelBody className="flex flex-1 flex-col justify-between gap-4">
            <div className="flex-1 space-y-3 overflow-y-auto pr-1 scrollbar-thin">
              {messages.length === 0 && (
                <div className="rounded-2xl border border-dashed border-border-strong p-6 text-center text-xs text-muted-foreground">
                  Enable consent on the left, attach optional records, and type or dictate your question (you can edit voice transcripts before sending).
                </div>
              )}
              {messages.map((m) => (
                <div key={m.id} className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm ${m.role === 'user' ? 'ml-auto bg-accent' : 'border border-border bg-muted/40'}`}>
                  <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                  {m.role === 'assistant' && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button type="button" onClick={() => speakText(m.text)} className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline">
                        <Volume2 className="size-3" /> Read aloud
                      </button>
                      {m.sources && m.sources.length > 0 && <Badge tone="neutral">Sources: {m.sources.join(', ')}</Badge>}
                    </div>
                  )}
                  {m.suggestedFact && (
                    <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-primary/30 bg-background/70 p-2 text-xs">
                      <span>Save allergy/fact to durable profile?</span>
                      <Button type="button" size="sm" variant="secondary" onClick={() => saveConfirmedFact(m.suggestedFact!)}>
                        <Plus /> Confirm & Save
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={sendMessage} className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row">
              <Button type="button" variant={listening ? 'danger' : 'outline'} onClick={startVoiceInput} aria-label="Voice input">
                {listening ? <MicOff /> : <Mic />}
              </Button>
              <Input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                disabled={!aiConsent || generating}
                placeholder={aiConsent ? 'Ask about selected documents or dictate via mic…' : 'Enable AI consent first'}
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
