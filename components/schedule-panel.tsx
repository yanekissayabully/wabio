'use client'

import { useEffect, useState } from 'react'
import { useLocale } from '@/lib/i18n/context'

const DAYS_RU = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']
const DAYS_KK = ['Жс', 'Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сб']
const DAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

type Slot = { userId: string; dayOfWeek: number; startMinute: number; endMinute: number }
type Member = { id: string; name: string | null; email: string }

function toTime(min: number) {
  const h = String(Math.floor(min / 60)).padStart(2, '0')
  const m = String(min % 60).padStart(2, '0')
  return `${h}:${m}`
}
function fromTime(t: string) {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
function emptyWeek() {
  return Object.fromEntries(DAYS_RU.map((_, i) => [i, { on: i >= 1 && i <= 5, start: '09:00', end: '18:00' }]))
}

// Рабочий график команды — раньше каждый сотрудник настраивал себе сам,
// теперь это централизованная настройка: видит и редактирует только
// владелец/админ, за всю команду сразу (переключение между сотрудниками
// внутри одной карточки). Используется методом распределения "по графику".
export function SchedulePanel({ members }: { members: Member[] }) {
  const { t, locale } = useLocale()
  const DAYS = { ru: DAYS_RU, kk: DAYS_KK, en: DAYS_EN }[locale]
  const [selectedId, setSelectedId] = useState(members[0]?.id ?? '')
  const [allSlots, setAllSlots] = useState<Slot[]>([])
  const [days, setDays] = useState<Record<number, { on: boolean; start: string; end: string }>>(emptyWeek())
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    fetch('/api/schedule').then((r) => r.ok && r.json()).then((data) => setAllSlots(data?.schedule ?? []))
  }, [])

  useEffect(() => {
    if (!selectedId) return
    const mine = allSlots.filter((s) => s.userId === selectedId)
    const next = emptyWeek()
    for (const d of Object.keys(next).map(Number)) next[d] = { ...next[d], on: false }
    for (const s of mine) next[s.dayOfWeek] = { on: true, start: toTime(s.startMinute), end: toTime(s.endMinute) }
    setDays(next)
  }, [selectedId, allSlots])

  async function save() {
    if (!selectedId) return
    const slots = Object.entries(days)
      .filter(([, v]) => v.on)
      .map(([d, v]) => ({ dayOfWeek: Number(d), startMinute: fromTime(v.start), endMinute: fromTime(v.end) }))
    await fetch('/api/schedule', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: selectedId, slots }) })
    setAllSlots((prev) => [...prev.filter((s) => s.userId !== selectedId), ...slots.map((s) => ({ userId: selectedId, ...s }))])
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  if (members.length === 0) return null

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <h3 className="font-display text-lg font-semibold">{t('schedule.title')}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{t('schedule.desc')}</p>
      <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} className="mt-3 h-9 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary">
        {members.map((m) => <option key={m.id} value={m.id}>{m.name || m.email}</option>)}
      </select>
      <div className="mt-4 flex flex-col gap-2">
        {DAYS.map((label, i) => (
          <div key={i} className="flex items-center gap-2 text-sm">
            <label className="flex w-20 items-center gap-1.5">
              <input type="checkbox" checked={days[i].on} onChange={(e) => setDays({ ...days, [i]: { ...days[i], on: e.target.checked } })} />
              {label}
            </label>
            <input type="time" value={days[i].start} disabled={!days[i].on} onChange={(e) => setDays({ ...days, [i]: { ...days[i], start: e.target.value } })} className="h-8 flex-1 rounded-lg border border-border bg-background px-2 text-xs outline-none disabled:opacity-40" />
            <span className="text-muted-foreground">—</span>
            <input type="time" value={days[i].end} disabled={!days[i].on} onChange={(e) => setDays({ ...days, [i]: { ...days[i], end: e.target.value } })} className="h-8 flex-1 rounded-lg border border-border bg-background px-2 text-xs outline-none disabled:opacity-40" />
          </div>
        ))}
      </div>
      <button onClick={save} className="mt-4 h-9 w-full rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition active:scale-[0.98]">
        {saved ? t('schedule.saved') : t('common.save')}
      </button>
    </div>
  )
}
