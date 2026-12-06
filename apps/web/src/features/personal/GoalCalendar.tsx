import * as React from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useQueryClient } from '@tanstack/react-query'
import { BellRing, Calendar as CalendarIcon, CheckCircle2, ChevronLeft, ChevronRight, Clock, Repeat, Trash2 } from 'lucide-react'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input, Label } from '@/components/ui/input'
import { qk, useFollowUps } from '@/services/queries'
import { api } from '@/services/api/endpoints'
import { describeError } from '@/services/api/client'
import { useSessionStore } from '@/stores/session'
import type { HealthGoal } from '@/types/domain'
import { formatDateTime } from '@/lib/utils'
import { toast } from 'sonner'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const INTERVAL_PRESETS = [
  { label: 'Daily', days: 1 },
  { label: 'Every 2d', days: 2 },
  { label: 'Every 3d', days: 3 },
  { label: 'Weekly', days: 7 },
  { label: 'Every 14d', days: 14 },
] as const
const TIME_CHIPS = ['07:00', '13:00', '20:00'] as const

function startOfDayMs(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

function toIsoDateStr(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function GoalCalendar({ goals }: { goals: HealthGoal[] }) {
  const qc = useQueryClient()
  const isDemo = useSessionStore((s) => s.isDemo)
  const accessToken = useSessionStore((s) => s.accessToken)
  const followups = useFollowUps()

  const today = React.useMemo(() => new Date(), [])
  const [viewYear, setViewYear] = React.useState(today.getFullYear())
  const [viewMonth, setViewMonth] = React.useState(today.getMonth())
  const [direction, setDirection] = React.useState<1 | -1>(1)

  const [selectedDate, setSelectedDate] = React.useState<string>(() => toIsoDateStr(today))
  const [intervalDays, setIntervalDays] = React.useState<number>(2)
  const [timeStr, setTimeStr] = React.useState<string>('07:30')
  const [goalTitle, setGoalTitle] = React.useState<string>('')
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    if (!goalTitle && goals[0]?.label) {
      setGoalTitle(goals[0].label)
    }
  }, [goals, goalTitle])

  const shiftMonth = (delta: 1 | -1) => {
    setDirection(delta)
    const next = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(next.getFullYear())
    setViewMonth(next.getMonth())
  }

  const monthTitle = new Date(viewYear, viewMonth, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const firstDayOffset = new Date(viewYear, viewMonth, 1).getDay()
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()

  const anchorDate = React.useMemo(() => {
    const [y, m, d] = selectedDate.split('-').map(Number)
    return new Date(y || today.getFullYear(), (m || today.getMonth() + 1) - 1, d || today.getDate())
  }, [selectedDate, today])
  const anchorMs = startOfDayMs(anchorDate)
  const todayMs = startOfDayMs(today)

  const goalReminders = React.useMemo(
    () => (followups.data?.data ?? []).filter((f) => f.kind === 'reminder'),
    [followups.data?.data],
  )

  const savedDueDays = React.useMemo(() => {
    const set = new Set<string>()
    goalReminders.forEach((f) => {
      const dt = new Date(f.dueAt)
      if (!Number.isNaN(dt.getTime())) set.add(toIsoDateStr(dt))
    })
    return set
  }, [goalReminders])

  const saveReminder = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanTitle = (goalTitle || goals[0]?.label || 'Daily Health Check').trim()
    const [hh, mm] = (timeStr || '07:30').split(':').map(Number)
    const due = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate(), hh || 7, mm || 30, 0)

    if (isDemo && !accessToken) {
      toast.info('Preview mode: sign in with your AYUSETHU account to persist recurring calendar reminders.')
      return
    }
    setSaving(true)
    try {
      const freqLabel = intervalDays === 1 ? 'Daily' : `Every ${intervalDays} days`
      await api.followups.create({
        title: `${cleanTitle} (${freqLabel})`,
        kind: 'reminder',
        facility: `${freqLabel} · ${timeStr}`,
        due_at: due.toISOString(),
      })
      await Promise.all([
        qc.invalidateQueries({ queryKey: qk.followups }),
        qc.invalidateQueries({ queryKey: qk.notifications }),
      ])
      toast.success(`Reminder scheduled for ${selectedDate} at ${timeStr} (${freqLabel}).`)
    } catch (err) {
      toast.error(describeError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Panel className="overflow-hidden border-primary/20 bg-gradient-to-br from-card via-card to-primary/[0.04]">
      <PanelHeader
        icon={<CalendarIcon className="text-primary" />}
        title="Goal Calendar & Interval Reminders"
        description="Pick a start date, repeat day interval, and reminder time — recurring days highlight live."
        action={
          <Badge tone="primary" className="gap-1">
            <Repeat className="size-3" /> {intervalDays === 1 ? 'Daily' : `Every ${intervalDays}d`} · {timeStr}
          </Badge>
        }
      />
      <PanelBody className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        {/* Animated Glacier-Glass Calendar Grid */}
        <div className="rounded-2xl border border-border/80 bg-background/60 p-4 shadow-sm backdrop-blur-md">
          <div className="mb-3 flex items-center justify-between">
            <Button type="button" size="sm" variant="ghost" onClick={() => shiftMonth(-1)} aria-label="Previous month">
              <ChevronLeft className="size-4" />
            </Button>
            <motion.p
              key={monthTitle}
              initial={{ opacity: 0, y: direction * 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="font-display text-sm font-semibold tracking-tight"
            >
              {monthTitle}
            </motion.p>
            <Button type="button" size="sm" variant="ghost" onClick={() => shiftMonth(1)} aria-label="Next month">
              <ChevronRight className="size-4" />
            </Button>
          </div>

          <div className="mb-1.5 grid grid-cols-7 text-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {WEEKDAYS.map((w) => (
              <span key={w} className="py-1">
                {w}
              </span>
            ))}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${viewYear}-${viewMonth}`}
              initial={{ opacity: 0, x: direction * 22 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -22 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="grid grid-cols-7 gap-1.5 text-xs"
            >
              {Array.from({ length: firstDayOffset }).map((_, i) => (
                <div key={`pad-${i}`} className="h-9" />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const day = idx + 1
                const cellDate = new Date(viewYear, viewMonth, day)
                const iso = toIsoDateStr(cellDate)
                const cellMs = startOfDayMs(cellDate)
                const diffDays = Math.round((cellMs - anchorMs) / 86_400_000)
                const isSelected = iso === selectedDate
                const isToday = cellMs === todayMs
                const safeInterval = Math.max(1, intervalDays)
                const isRecurring = diffDays >= 0 && diffDays % safeInterval === 0
                const hasSaved = savedDueDays.has(iso)

                return (
                  <motion.button
                    key={iso}
                    type="button"
                    whileHover={{ scale: 1.07 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => setSelectedDate(iso)}
                    className={`relative flex h-9 flex-col items-center justify-center rounded-xl font-medium transition-colors ${
                      isSelected
                        ? 'bg-primary text-primary-foreground shadow-[0_6px_18px_-4px_rgba(228,0,43,0.55)]'
                        : isRecurring
                          ? 'border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20'
                          : isToday
                            ? 'border border-secondary bg-accent/50 text-foreground'
                            : 'hover:bg-accent/60 text-foreground'
                    }`}
                  >
                    <span>{day}</span>
                    {(isRecurring || hasSaved) && !isSelected && (
                      <motion.span
                        layoutId={hasSaved ? undefined : undefined}
                        className={`mt-0.5 size-1 rounded-full ${hasSaved ? 'bg-emerald-500' : 'bg-primary'}`}
                      />
                    )}
                  </motion.button>
                )
              })}
            </motion.div>
          </AnimatePresence>

          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-primary" /> Start date
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full border border-primary bg-primary/20" /> Interval match
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-emerald-500" /> Saved reminder
            </span>
          </div>
        </div>

        {/* Interval & Time Scheduler + Saved Upcoming List */}
        <div className="flex flex-col justify-between gap-4 text-xs">
          <form onSubmit={saveReminder} className="space-y-3 rounded-2xl border border-border/80 bg-background/50 p-4">
            <div className="space-y-1">
              <Label htmlFor="cal-goal-title">Goal / Reminder Name</Label>
              <Input
                id="cal-goal-title"
                required
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder="e.g. Morning Walk 30m or Wound Dressing"
              />
              {goals.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {goals.slice(0, 4).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGoalTitle(g.label)}
                      className="rounded-full border border-border px-2 py-0.5 text-[10.5px] text-muted-foreground hover:border-primary hover:text-primary"
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Day Interval</Label>
              <div className="flex flex-wrap gap-1.5">
                {INTERVAL_PRESETS.map((p) => (
                  <button
                    key={p.days}
                    type="button"
                    onClick={() => setIntervalDays(p.days)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      intervalDays === p.days
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background hover:border-primary/50'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
                <div className="flex items-center gap-1">
                  <Input
                    type="number"
                    min={1}
                    max={60}
                    aria-label="Custom interval days"
                    value={intervalDays}
                    onChange={(e) => setIntervalDays(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
                    className="h-7 w-14 px-2 text-center text-xs"
                  />
                  <span className="text-muted-foreground">days</span>
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="cal-start-date">Start Date</Label>
                <Input id="cal-start-date" type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cal-time">Reminder Time</Label>
                <div className="flex items-center gap-1.5">
                  <Clock className="size-3.5 text-primary shrink-0" />
                  <Input id="cal-time" type="time" value={timeStr} onChange={(e) => setTimeStr(e.target.value)} />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {TIME_CHIPS.map((tc) => (
                <button
                  key={tc}
                  type="button"
                  onClick={() => setTimeStr(tc)}
                  className={`rounded-full border px-2.5 py-0.5 text-[10.5px] transition ${
                    timeStr === tc ? 'border-primary bg-primary/15 text-primary font-semibold' : 'border-border text-muted-foreground'
                  }`}
                >
                  {tc}
                </button>
              ))}
            </div>

            <Button type="submit" size="sm" className="w-full" loading={saving}>
              <BellRing /> Save Scheduled Reminder
            </Button>
          </form>

          <div className="space-y-2">
            <p className="font-semibold text-foreground">Upcoming Scheduled Reminders ({goalReminders.length})</p>
            {goalReminders.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-3 text-center text-muted-foreground">
                No scheduled calendar reminders yet. Pick a date and save above.
              </p>
            ) : (
              <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1 scrollbar-thin">
                {goalReminders.map((r) => (
                  <motion.div
                    key={r.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background/60 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{r.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDateTime(r.dueAt)} {r.facility ? `· ${r.facility}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Badge tone={r.status === 'done' ? 'success' : 'primary'}>{r.status}</Badge>
                      {!isDemo && r.status !== 'done' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label="Mark done"
                          onClick={async () => {
                            await api.followups.updateStatus(r.id, 'done')
                            await qc.invalidateQueries({ queryKey: qk.followups })
                          }}
                        >
                          <CheckCircle2 className="size-3.5 text-emerald-500" />
                        </Button>
                      )}
                      {!isDemo && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label="Delete reminder"
                          onClick={async () => {
                            await api.followups.remove(r.id)
                            await qc.invalidateQueries({ queryKey: qk.followups })
                          }}
                        >
                          <Trash2 className="size-3.5 text-danger" />
                        </Button>
                      )}
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        </div>
      </PanelBody>
    </Panel>
  )
}
