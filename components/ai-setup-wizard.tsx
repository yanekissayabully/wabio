'use client'

import { useEffect, useState } from 'react'
import { Wand2, Loader2, Check } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'
import { defaultStageMapping } from '@/lib/stage-mapping'

// Заглушка вроде «[название филиала 1]»: применять такое как варианты списка нельзя.
const PLACEHOLDER = /\[[^\]]{2,}\]/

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
type Report = { stagesMode: 'replaced' | 'created' | 'skipped'; pipelineName: string; stages: number; movedDeals: number; dealFields: number; dealFieldsUpdated: number; tags: number; quickReplies: number }
type OldStage = { id: string; name: string; isWon: boolean; isLost: boolean; pipelineId: string }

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
    hasDeals: (c: number) => `сделок: ${c} — перенесём их на новые этапы`,
    mapTitle: 'Куда перенести сделки со старых этапов',
    fieldsNote: 'Теги и быстрые ответы добавятся, только если таких названий ещё нет. Поле с тем же названием не дублируется: текстовое станет списком, варианты списка дополнятся.',
    apply: 'Применить выбранное',
    brand: 'Как вы представляетесь клиентам (необязательно)',
    brandPh: 'Например, Arena Flowers — попадёт в приветствие и быстрые ответы',
    placeholderWarn: 'Замените заглушки в [скобках] настоящими вариантами через запятую — или снимите галочку «Поля»',
    applying: 'Применяю…',
    done: (r: Report) => `Готово: ${r.stagesMode === 'created' ? `создана воронка «${r.pipelineName}» (${r.stages} этапов)` : r.stagesMode === 'replaced' ? `этапы воронки «${r.pipelineName}» заменены (${r.stages})${r.movedDeals ? `, перенесено сделок ${r.movedDeals}` : ''}` : 'этапы не трогали'}, полей ${r.dealFields}${r.dealFieldsUpdated ? ` (+ обновлено ${r.dealFieldsUpdated})` : ''}, тегов ${r.tags}, быстрых ответов ${r.quickReplies}. Воронки — во вкладке «Сделки».`,
    again: 'Собрать заново',
    failed: 'Не получилось, попробуйте ещё раз',
    types: { TEXT: 'текст', NUMBER: 'число', DATE: 'дата', SELECT: 'список', BOOLEAN: 'да/нет', PHONE: 'телефон', TIME: 'время' } as Record<string, string>,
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
    hasDeals: (c: number) => `мәмілелер: ${c} — жаңа кезеңдерге көшіреміз`,
    mapTitle: 'Ескі кезеңдердегі мәмілелерді қайда көшіру керек',
    fieldsNote: 'Тегтер мен жылдам жауаптар мұндай атаулар жоқ болса ғана қосылады. Аты бірдей өріс қайталанбайды: мәтін тізімге айналады, тізім нұсқалары толықтырылады.',
    apply: 'Таңдалғанды қолдану',
    brand: 'Клиенттерге өзіңізді қалай таныстырасыз (міндетті емес)',
    brandPh: 'Мысалы, Arena Flowers — сәлемдесу мен жылдам жауаптарға қосылады',
    placeholderWarn: '[Жақшадағы] толтырғыштарды үтір арқылы нақты нұсқалармен ауыстырыңыз — немесе «Өрістер» белгісін алыңыз',
    applying: 'Қолдануда…',
    done: (r: Report) => `Дайын: ${r.stagesMode === 'created' ? `«${r.pipelineName}» воронкасы құрылды (${r.stages} кезең)` : r.stagesMode === 'replaced' ? `«${r.pipelineName}» кезеңдері ауыстырылды (${r.stages})${r.movedDeals ? `, ${r.movedDeals} мәміле көшірілді` : ''}` : 'кезеңдерге тимедік'}, өрістер ${r.dealFields}${r.dealFieldsUpdated ? ` (+ ${r.dealFieldsUpdated} жаңартылды)` : ''}, тегтер ${r.tags}, жылдам жауаптар ${r.quickReplies}. Воронкалар — «Мәмілелер» қойындысында.`,
    again: 'Қайта жинау',
    failed: 'Болмады, қайталап көріңіз',
    types: { TEXT: 'мәтін', NUMBER: 'сан', DATE: 'күн', SELECT: 'тізім', BOOLEAN: 'иә/жоқ', PHONE: 'телефон', TIME: 'уақыт' } as Record<string, string>,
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
    hasDeals: (c: number) => `${c} deals — we’ll move them to the new stages`,
    mapTitle: 'Where to move deals from the old stages',
    fieldsNote: 'Tags and quick replies are only added if they don’t already exist. A field with the same name isn’t duplicated: a text field becomes a list and list options are merged.',
    apply: 'Apply selected',
    brand: 'How you introduce yourself to customers (optional)',
    brandPh: 'For example, Arena Flowers: used in the greeting and quick replies',
    placeholderWarn: 'Replace the [bracketed] placeholders with real options, separated by commas, or untick “Fields”',
    applying: 'Applying…',
    done: (r: Report) => `Done: ${r.stagesMode === 'created' ? `created pipeline “${r.pipelineName}” (${r.stages} stages)` : r.stagesMode === 'replaced' ? `replaced stages in pipeline “${r.pipelineName}” (${r.stages})${r.movedDeals ? `, moved ${r.movedDeals} deals` : ''}` : 'stages unchanged'}, ${r.dealFields} fields${r.dealFieldsUpdated ? ` (+${r.dealFieldsUpdated} updated)` : ''}, ${r.tags} tags, ${r.quickReplies} quick replies. Find pipelines under “Deals”.`,
    again: 'Build again',
    failed: 'Something went wrong. Try again',
    types: { TEXT: 'text', NUMBER: 'number', DATE: 'date', SELECT: 'list', BOOLEAN: 'yes/no', PHONE: 'phone', TIME: 'time' } as Record<string, string>,
  },
}

export function AiSetupWizard({ dealCount, onUsage }: { dealCount: number; onUsage?: () => void }) {
  const { locale } = useLocale()
  const tx = TEXT[locale]
  const [description, setDescription] = useState('')
  const [brand, setBrand] = useState('') // как компания представляется клиентам (бренд магазина, а не название аккаунта)
  const [plan, setPlan] = useState<Plan | null>(null)
  const [parts, setParts] = useState<Parts>({ stages: true, dealFields: true, tags: true, quickReplies: true })
  const [loading, setLoading] = useState(false)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [pipes, setPipes] = useState<Pipe[]>([])
  const [target, setTarget] = useState<string>('new') // 'new' или id воронки, где заменить этапы
  const [newName, setNewName] = useState('')
  const [oldStages, setOldStages] = useState<OldStage[]>([])
  const [mapping, setMapping] = useState<Record<string, number>>({})
  const targetPipe = pipes.find((p) => p.id === target)
  const needsMap = !!targetPipe && targetPipe.dealCount > 0 && parts.stages
  const targetStages = oldStages.filter((s) => s.pipelineId === target)
  // Варианты списков, поправленные вручную (по названию поля). Отдельно от plan: его смена перезапускает выбор воронки.
  const [optEdits, setOptEdits] = useState<Record<string, string[]>>({})
  const optionsOf = (f: Plan['dealFields'][number]) => optEdits[f.name] ?? f.options
  const placeholderFields = plan ? plan.dealFields.filter((f) => optionsOf(f).some((o) => PLACEHOLDER.test(o)) || f.options.some((o) => PLACEHOLDER.test(o))) : []
  const blockedByPlaceholders = !!parts.dealFields && placeholderFields.some((f) => optionsOf(f).some((o) => PLACEHOLDER.test(o)))

  // Воронка со сделками: предлагаем, куда переехать сделкам каждого старого этапа (то же название, «успешный» в
  // «успешный», остальные — по месту в воронке); человек может поправить.
  useEffect(() => {
    if (!plan || !targetPipe || targetPipe.dealCount === 0) return
    fetch('/api/stages').then((r) => (r.ok ? r.json() : null)).then((d) => {
      const list: OldStage[] = d?.stages ?? []
      setOldStages(list)
      setMapping(defaultStageMapping(list.filter((s) => s.pipelineId === targetPipe.id), plan.stages))
    }).catch(() => null)
  }, [plan, target, pipes])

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
      const res = await fetch('/api/ai/setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ description, brand }) })
      const data = await res.json().catch(() => ({}))
      if (res.ok) { setPlan(data.plan); setOptEdits({}); onUsage?.() }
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
      const res = await fetch('/api/ai/setup/apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plan: { ...plan, dealFields: plan.dealFields.map((f) => ({ ...f, options: optionsOf(f) })) }, parts, target: target === 'new' ? { newName } : { pipelineId: target, ...(needsMap ? { mapping } : {}) } }) })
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

  // Обычная функция, а не компонент внутри компонента: иначе каждый ввод пересоздаёт блок и поле теряет фокус.
  const section = (k: keyof Parts, title: string, children: React.ReactNode) => (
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
          <label className="mt-3 flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
            {tx.brand}
            <input value={brand} onChange={(e) => setBrand(e.target.value)} maxLength={80} placeholder={tx.brandPh}
              className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-normal text-foreground outline-none focus:border-primary" />
          </label>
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
          {section('stages', tx.stages, <>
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
                <label key={p.id} className="flex flex-wrap items-center gap-2">
                  <input type="radio" name="setup-target" checked={target === p.id} onChange={() => setTarget(p.id)} className="size-4" />
                  {tx.replaceIn(p.name)}
                  {p.dealCount > 0 && <span className="text-xs text-muted-foreground">· {tx.hasDeals(p.dealCount)}</span>}
                </label>
              ))}
            </div>
            {needsMap && targetStages.length > 0 && (
              <div className="mt-3 rounded-xl border border-primary/30 bg-primary/5 p-3">
                <p className="text-xs font-semibold">{tx.mapTitle}</p>
                <div className="mt-2 flex flex-col gap-1.5">
                  {targetStages.map((s) => (
                    <div key={s.id} className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="min-w-36 flex-1 truncate">{s.name}</span>
                      <span className="text-muted-foreground">→</span>
                      <select value={mapping[s.id] ?? 0} onChange={(e) => setMapping((m) => ({ ...m, [s.id]: Number(e.target.value) }))} className="h-8 min-w-0 flex-1 rounded-lg border border-border bg-background px-2 text-sm outline-none focus:border-primary">
                        {plan.stages.map((ns, i) => <option key={i} value={i}>{ns.name}</option>)}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>)}
          <p className="-mt-1 text-xs text-muted-foreground">{tx.fieldsNote}</p>
          {section('dealFields', `${tx.fields} (${plan.dealFields.length})`, <>
            <ul className="space-y-1 text-sm">
              {plan.dealFields.map((f) => (
                <li key={f.name}>
                  <span className="font-medium">{f.name}</span> <span className="text-xs text-muted-foreground">· {tx.types[f.type] ?? f.type}{f.options.length && !placeholderFields.includes(f) ? `: ${f.options.join(', ')}` : ''}</span>
                  {placeholderFields.includes(f) && (() => {
                    const bad = optionsOf(f).some((o) => PLACEHOLDER.test(o))
                    return (
                      <input defaultValue={optionsOf(f).join(', ')} aria-invalid={bad}
                        onBlur={(e) => { const v = e.target.value.split(',').map((x) => x.trim()).filter(Boolean); setOptEdits((m) => ({ ...m, [f.name]: v })) }}
                        className={`mt-1 h-9 w-full rounded-lg border bg-background px-3 text-xs outline-none focus:border-primary ${bad ? 'border-red-400' : 'border-border'}`} />
                    )
                  })()}
                </li>
              ))}
            </ul>
          </>)}
          {blockedByPlaceholders && <p className="-mt-2 text-xs text-red-600">{tx.placeholderWarn}</p>}
          {section('tags', `${tx.tags} (${plan.tags.length})`, <>
            <div className="flex flex-wrap gap-1.5">{plan.tags.map((t) => <span key={t.name} className="rounded-full border border-border px-2.5 py-0.5 text-xs">{t.name}</span>)}</div>
          </>)}
          {section('quickReplies', `${tx.replies} (${plan.quickReplies.length})`, <>
            <ul className="space-y-2 text-sm">
              {plan.quickReplies.map((q) => (
                <li key={q.title}><p className="font-medium">{q.title}</p><p className="whitespace-pre-wrap text-xs text-muted-foreground">{q.body}</p></li>
              ))}
            </ul>
          </>)}
          <div className="flex flex-wrap items-center gap-3">
            <button onClick={apply} disabled={applying || blockedByPlaceholders || !Object.values(parts).some(Boolean)} className="flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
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
