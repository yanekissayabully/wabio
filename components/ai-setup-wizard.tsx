'use client'

import { useEffect, useState } from 'react'
import { Wand2, Loader2, Check } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'

type Plan = {
  summary: string
  pipelineName: string
  stages: { name: string; kind: 'open' | 'won' | 'lost' }[]
  dealFields: { name: string; type: string; options: string[]; description: string }[]
  tags: { name: string }[]
  quickReplies: { title: string; body: string }[]
}
type Parts = { stages: boolean; dealFields: boolean; tags: boolean; quickReplies: boolean }
type Pipe = { id: string; name: string; isDefault: boolean; dealCount: number }
type Report = { stagesMode: 'replaced' | 'created' | 'skipped'; pipelineName: string; stages: number; dealFields: number; tags: number; quickReplies: number }

const TEXT = {
  ru: {
    title: 'AI соберёт CRM под ваш бизнес',
    subtitle: 'Опишите своими словами, чем занимаетесь и как продаёте. AI предложит воронку, поля сделки, теги и быстрые ответы — вы проверите и примените.',
    placeholder: 'Например: делаем мебель на заказ в Алматы. Заявки приходят из Instagram и WhatsApp, потом выезжаем на замер, считаем проект, подписываем договор и берём предоплату 50%, производство 3–4 недели, доставка и сборка.',
    build: 'Собрать',
    building: 'AI думает… это до минуты',
    stages: 'Этапы воронки',
    fields: 'Поля сделки',
    tags: 'Теги',
    replies: 'Быстрые ответы',
    where: 'Куда поставить этапы',
    newPipeline: 'Новая воронка',
    replaceIn: (n: string) => `Заменить этапы в «${n}»`,
    hasDeals: (c: number) => `есть сделки (${c}) — нельзя`,
    fieldsNote: 'Поля, теги и быстрые ответы добавятся, только если таких названий ещё нет.',
    apply: 'Применить выбранное',
    applying: 'Применяю…',
    done: (r: Report) => `Готово: ${r.stagesMode === 'created' ? `создана воронка «${r.pipelineName}» (${r.stages} этапов)` : r.stagesMode === 'replaced' ? `этапы воронки «${r.pipelineName}» заменены (${r.stages})` : 'этапы не трогали'}, полей ${r.dealFields}, тегов ${r.tags}, быстрых ответов ${r.quickReplies}. Воронки — во вкладке «Сделки».`,
    again: 'Собрать заново',
    failed: 'Не получилось, попробуйте ещё раз',
    types: { TEXT: 'текст', NUMBER: 'число', DATE: 'дата', SELECT: 'список' } as Record<string, string>,
  },
  kk: {
    title: 'AI CRM-ді бизнесіңізге қарай жинайды',
    subtitle: 'Немен айналысатыныңызды және қалай сататыныңызды өз сөзіңізбен жазыңыз. AI воронканы, мәміле өрістерін, тегтерді және жылдам жауаптарды ұсынады — сіз тексеріп, қолданасыз.',
    placeholder: 'Мысалы: Алматыда тапсырыс бойынша жиһаз жасаймыз. Өтінімдер Instagram мен WhatsApp-тан келеді, өлшеуге барамыз, жобаны есептейміз, шарт жасап 50% алдын ала төлем аламыз, өндіріс 3–4 апта, жеткізу және құрастыру.',
    build: 'Жинау',
    building: 'AI ойланып жатыр… бір минутқа дейін',
    stages: 'Воронка кезеңдері',
    fields: 'Мәміле өрістері',
    tags: 'Тегтер',
    replies: 'Жылдам жауаптар',
    where: 'Кезеңдерді қайда қою керек',
    newPipeline: 'Жаңа воронка',
    replaceIn: (n: string) => `«${n}» кезеңдерін ауыстыру`,
    hasDeals: (c: number) => `мәмілелер бар (${c}) — болмайды`,
    fieldsNote: 'Өрістер, тегтер және жылдам жауаптар мұндай атаулар жоқ болса ғана қосылады.',
    apply: 'Таңдалғанды қолдану',
    applying: 'Қолдануда…',
    done: (r: Report) => `Дайын: ${r.stagesMode === 'created' ? `«${r.pipelineName}» воронкасы құрылды (${r.stages} кезең)` : r.stagesMode === 'replaced' ? `«${r.pipelineName}» кезеңдері ауыстырылды (${r.stages})` : 'кезеңдерге тимедік'}, өрістер ${r.dealFields}, тегтер ${r.tags}, жылдам жауаптар ${r.quickReplies}. Воронкалар — «Мәмілелер» қойындысында.`,
    again: 'Қайта жинау',
    failed: 'Болмады, қайталап көріңіз',
    types: { TEXT: 'мәтін', NUMBER: 'сан', DATE: 'күн', SELECT: 'тізім' } as Record<string, string>,
  },
  en: {
    title: 'AI will set up your CRM for your business',
    subtitle: 'Describe what you do and how you sell in your own words. AI will suggest a pipeline, deal fields, tags, and quick replies for you to review and apply.',
    placeholder: 'For example: We make custom furniture in Almaty. Leads come from Instagram and WhatsApp. Then we visit to take measurements, price the project, sign a contract, and collect a 50% deposit. Production takes 3–4 weeks, followed by delivery and assembly.',
    build: 'Build',
    building: 'AI is thinking… this may take a minute',
    stages: 'Pipeline stages',
    fields: 'Deal fields',
    tags: 'Tags',
    replies: 'Quick replies',
    where: 'Where to add the stages',
    newPipeline: 'New pipeline',
    replaceIn: (n: string) => `Replace stages in “${n}”`,
    hasDeals: (c: number) => `has deals (${c}) — can’t replace`,
    fieldsNote: 'Fields, tags, and quick replies will only be added if they don’t already exist.',
    apply: 'Apply selected',
    applying: 'Applying…',
    done: (r: Report) => `Done: ${r.stagesMode === 'created' ? `created pipeline “${r.pipelineName}” (${r.stages} stages)` : r.stagesMode === 'replaced' ? `replaced stages in pipeline “${r.pipelineName}” (${r.stages})` : 'stages unchanged'}, ${r.dealFields} fields, ${r.tags} tags, ${r.quickReplies} quick replies. Find pipelines under “Deals”.`,
    again: 'Build again',
    failed: 'Something went wrong. Try again',
    types: { TEXT: 'text', NUMBER: 'number', DATE: 'date', SELECT: 'list' } as Record<string, string>,
  },
}

export function AiSetupWizard({ dealCount }: { dealCount: number }) {
  const { locale } = useLocale()
  const tx = TEXT[locale]
  const [description, setDescription] = useState('')
  const [plan, setPlan] = useState<Plan | null>(null)
  const [parts, setParts] = useState<Parts>({ stages: true, dealFields: true, tags: true, quickReplies: true })
  const [loading, setLoading] = useState(false)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [pipes, setPipes] = useState<Pipe[]>([])
  const [target, setTarget] = useState<string>('new') // 'new' или id воронки, где заменить этапы
  const [newName, setNewName] = useState('')

  // Воронки с числом сделок: заменить этапы можно только в пустой; по умолчанию — пустая основная или новая воронка.
  useEffect(() => {
    if (!plan) return
    setNewName(plan.pipelineName || '')
    fetch('/api/pipelines').then((r) => (r.ok ? r.json() : null)).then((d) => {
      const list: Pipe[] = d?.pipelines ?? []
      setPipes(list)
      const emptyDefault = list.find((p) => p.isDefault && p.dealCount === 0)
      setTarget(emptyDefault ? emptyDefault.id : 'new')
    }).catch(() => null)
  }, [plan])

  async function build() {
    setLoading(true)
    setError('')
    setDone('')
    try {
      const res = await fetch('/api/ai/setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ description }) })
      const data = await res.json().catch(() => ({}))
      if (res.ok) setPlan(data.plan)
      else setError(data.message || tx.failed)
    } catch {
      setError(tx.failed)
    }
    setLoading(false)
  }

  async function apply() {
    if (!plan) return
    setApplying(true)
    setError('')
    try {
      const res = await fetch('/api/ai/setup/apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plan, parts, target: target === 'new' ? { newName } : { pipelineId: target } }) })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        setDone(tx.done(data.report))
        setPlan(null)
      } else setError(data.message || tx.failed)
    } catch {
      setError(tx.failed)
    }
    setApplying(false)
  }

  const Section = ({ k, title, children }: { k: keyof Parts; title: string; children: React.ReactNode }) => (
    <div className="rounded-2xl border border-border p-4">
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={parts[k]} onChange={(e) => setParts((p) => ({ ...p, [k]: e.target.checked }))} className="size-4" />
        {title}
      </label>
      <div className={`mt-2 ${parts[k] ? '' : 'opacity-40'}`}>{children}</div>
    </div>
  )

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <h3 className="flex items-center gap-2 font-display text-lg font-semibold"><Wand2 className="size-5 text-primary" />{tx.title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{tx.subtitle}</p>

      {!plan && (
        <>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value.slice(0, 4000))}
            rows={5}
            placeholder={tx.placeholder}
            className="mt-4 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
          />
          <div className="mt-3 flex items-center gap-3">
            <button onClick={build} disabled={loading || description.trim().length < 15} className="flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {loading ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />}
              {loading ? tx.building : tx.build}
            </button>
          </div>
        </>
      )}

      {done && <p className="mt-4 flex items-start gap-2 rounded-xl bg-primary/10 p-3 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{done}</p>}
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

      {plan && (
        <div className="mt-4 flex flex-col gap-3">
          {plan.summary && <p className="text-sm text-muted-foreground">{plan.summary}</p>}
          <Section k="stages" title={tx.stages}>
            <div className="flex flex-wrap gap-1.5">
              {plan.stages.map((s) => (
                <span key={s.name} className={`rounded-full px-3 py-1 text-xs font-medium ${s.kind === 'won' ? 'bg-emerald-100 text-emerald-800' : s.kind === 'lost' ? 'bg-red-100 text-red-700' : 'bg-muted'}`}>{s.name}</span>
              ))}
            </div>
            <p className="mt-3 text-xs font-semibold text-muted-foreground">{tx.where}</p>
            <div className="mt-1.5 flex flex-col gap-1.5 text-sm">
              <label className="flex flex-wrap items-center gap-2">
                <input type="radio" name="setup-target" checked={target === 'new'} onChange={() => setTarget('new')} className="size-4" />
                {tx.newPipeline}
                <input value={newName} onChange={(e) => { setNewName(e.target.value.slice(0, 60)); setTarget('new') }} className="h-8 min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 text-sm outline-none focus:border-primary" />
              </label>
              {pipes.map((p) => (
                <label key={p.id} className={`flex items-center gap-2 ${p.dealCount ? 'text-muted-foreground' : ''}`}>
                  <input type="radio" name="setup-target" disabled={p.dealCount > 0} checked={target === p.id} onChange={() => setTarget(p.id)} className="size-4" />
                  {tx.replaceIn(p.name)}
                  {p.dealCount > 0 && <span className="text-xs">· {tx.hasDeals(p.dealCount)}</span>}
                </label>
              ))}
            </div>
          </Section>
          <p className="-mt-1 text-xs text-muted-foreground">{tx.fieldsNote}</p>
          <Section k="dealFields" title={`${tx.fields} (${plan.dealFields.length})`}>
            <ul className="space-y-1 text-sm">
              {plan.dealFields.map((f) => (
                <li key={f.name}>
                  <span className="font-medium">{f.name}</span> <span className="text-xs text-muted-foreground">· {tx.types[f.type] ?? f.type}{f.options.length ? `: ${f.options.join(', ')}` : ''}</span>
                </li>
              ))}
            </ul>
          </Section>
          <Section k="tags" title={`${tx.tags} (${plan.tags.length})`}>
            <div className="flex flex-wrap gap-1.5">{plan.tags.map((t) => <span key={t.name} className="rounded-full border border-border px-2.5 py-0.5 text-xs">{t.name}</span>)}</div>
          </Section>
          <Section k="quickReplies" title={`${tx.replies} (${plan.quickReplies.length})`}>
            <ul className="space-y-2 text-sm">
              {plan.quickReplies.map((q) => (
                <li key={q.title}><p className="font-medium">{q.title}</p><p className="whitespace-pre-wrap text-xs text-muted-foreground">{q.body}</p></li>
              ))}
            </ul>
          </Section>
          <div className="flex flex-wrap items-center gap-3">
            <button onClick={apply} disabled={applying || !Object.values(parts).some(Boolean)} className="flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {applying && <Loader2 className="size-4 animate-spin" />}
              {applying ? tx.applying : tx.apply}
            </button>
            <button onClick={() => setPlan(null)} disabled={applying} className="h-10 rounded-xl border border-border px-4 text-sm font-semibold">{tx.again}</button>
          </div>
        </div>
      )}
    </div>
  )
}
