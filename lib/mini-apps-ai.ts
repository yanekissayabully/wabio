import type { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { AiError, TEXT_MODEL, aiClient, guard, record, textCost } from '@/lib/ai'
import { MAX_HTML, newSlug, normalizeManifest, saveVersion } from '@/lib/mini-apps'

// AI собирает приложение по словам пользователя («запись к барберу», «учёт остатков») или правит готовое.
// Запрос идёт в фоне у OpenAI (background mode): большая страница пишется минуту-две, дольше функции Vercel —
// поэтому экран опрашивает задание (pollJob), а результат сохраняется, когда ответ готов.

const APP_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'icon', 'description', 'summary', 'html', 'publicRead', 'publicWrite', 'leads'],
  properties: {
    name: { type: 'string', description: 'Короткое название приложения по-русски, 1–3 слова' },
    icon: { type: 'string', description: 'Один эмодзи' },
    description: { type: 'string', description: 'Что делает приложение, одно предложение по-русски' },
    summary: { type: 'string', description: 'Что сделано или изменено в этой версии, 1–3 предложения по-русски для пользователя' },
    html: { type: 'string', description: 'Полный HTML-документ приложения' },
    publicRead: {
      type: 'array',
      description: 'Какие поля каких коллекций видны посетителям публичной страницы. Пусто, если публичной страницы нет',
      items: { type: 'object', additionalProperties: false, required: ['collection', 'fields'], properties: { collection: { type: 'string' }, fields: { type: 'array', items: { type: 'string' } } } },
    },
    publicWrite: { type: 'array', items: { type: 'string' }, description: 'В какие коллекции посетители публичной страницы могут добавлять записи' },
    leads: { type: 'boolean', description: 'Создаёт ли публичная страница заявки в CRM через wabio.crm.lead' },
  },
} as const

const INSTRUCTIONS = `You are a senior front-end engineer and product designer. You build small business web apps ("mini-apps")
that run inside Wabio — a WhatsApp/Instagram/Telegram CRM for small businesses in Kazakhstan.
The user (a business owner) describes what they need in plain words; you return ONE complete, self-contained HTML document.

RUNTIME (strict, the page runs in a sandboxed iframe with an opaque origin):
- No network access at all: fetch/XMLHttpRequest/WebSocket/forms posting are blocked. localStorage/sessionStorage/cookies/IndexedDB
  THROW — never use them. All persistence goes through window.wabio (below).
- Allowed <script src> hosts: cdn.tailwindcss.com, cdn.jsdelivr.net, unpkg.com, cdnjs.cloudflare.com. Fonts: fonts.googleapis.com.
  Prefer plain CSS or the Tailwind CDN (<script src="https://cdn.tailwindcss.com"></script>). Keep dependencies minimal.
- Images: only inline SVG, emoji or data: URIs in internal mode; in public mode https images are allowed but avoid them unless needed.
- No alert()/confirm() for normal UX — use inline messages. Never ask for passwords, bank card data, IIN/ID numbers.

THE SAME HTML RUNS IN TWO MODES — check window.wabio.mode at startup:
- "internal": a staff member inside the CRM (admin/manager view: lists, calendars, editing, deleting, stats).
- "public": an anonymous client opened the public link (e.g. booking form, order form, price calculator). Only if the app needs
  a client-facing page. If the app is internal-only, in public mode just show a short neutral message.

window.wabio API (available immediately, all methods return Promises, errors are Error with a Russian message — show it to the user):
- wabio.mode → "internal" | "public"
- await wabio.context() → { mode, app: { name }, company: { name }, user: { name } | null }
- await wabio.db.list(collection, { where?: { field: value }, limit?: 1..500 (default 100), order?: "asc" | "desc" })
    → [{ id, data, createdAt }] — newest first by default. where = exact equality on top-level fields of data (string/number/boolean).
- await wabio.db.add(collection, data) → { id }      data = plain JSON object, max 8 KB
- await wabio.db.get(id) / wabio.db.update(id, patch) (shallow merge) / wabio.db.remove(id) — internal mode only
- await wabio.crm.lead({ phone, name?, title?, note? }) → creates/updates the client and a deal in the CRM; managers get a notification.
    In internal mode returns { ok, contactId, dealId }; in public mode { ok }. Use it whenever a client leaves a request/booking/order,
    put the details (date, time, service, master, sum) into note so the manager sees them in the deal.
    For an order, also pass items: [{ productId, qty }] with products from wabio.catalog.list — they become the deal's line items
    with catalog prices and the deal sum is calculated automatically (prices sent by the page are ignored).
- await wabio.catalog.list({ category?, search?, limit? }) → [{ id, name, description, price, unit, category, imageUrl }] — the company's
    product catalog (Wabio Settings → Catalog), works in both modes. It is the ONLY place for goods, products, menu items, bouquets and
    prices: never create your own products/goods/menu collection and never add a product editor — in internal mode, if the catalog is
    empty, tell the owner to add products in «Настройки → Каталог». Services/masters/schedules that are not goods may still live in collections.
- wabio.openChat(contactId) — internal only: opens the WhatsApp/Instagram chat with that client in Wabio (store contactId from crm.lead).
Collections are created implicitly; names: latin letters/digits/_ (e.g. "bookings", "services", "masters").

PUBLIC DATA RULES (security, enforced by the server):
- In public mode db.list works ONLY for collections listed in publicRead and returns ONLY the listed fields; where may only use those fields.
  So design data so clients never need private fields: e.g. a booking form reads bookings with fields ["date","time","masterId"] to hide
  taken slots, while name/phone stay private. Settings that clients must see (services, prices, working hours, masters) live in their own
  collections that are fully listed in publicRead.
- In public mode db.add works only for collections in publicWrite. Set leads=true if the public page calls wabio.crm.lead.
- If there is no public page: publicRead = [], publicWrite = [], leads = false.

PRODUCT QUALITY:
- All UI text in Russian (simple, friendly, for a small business). Dates/times for Asia/Almaty (UTC+5), formats like «25 ноября, 14:30»,
  money in tenge: «15 000 ₸». Phone input with +7 mask hint.
- Mobile-first, works at 360px width, looks clean and modern: generous spacing, rounded cards, one accent color, clear empty states,
  loading states, success screens. Internal view: useful at a glance (today first, counters, search/filter).
- Make the app actually configurable by the owner in internal mode (e.g. services, prices, staff, working hours stored in collections),
  seed nothing fake into the database; if settings are empty show a friendly setup prompt in internal mode.
- Robust code: handle errors of every wabio call, disable buttons while saving, re-load lists after changes, prevent double booking
  (re-check right before saving). Plain modern JS, no build step, no frameworks requiring compilation.
- Keep the document compact (ideally under 40 KB), no comments, no lorem ipsum.

When EDITING an existing app you get its current HTML and access rules: return the FULL updated document (not a diff), keep existing
data structures compatible (same collection and field names) unless the user asks otherwise, and change only what was asked.`

type Current = { name: string; html: string; manifest: unknown }

export async function startGeneration(opts: { companyId: string; userId: string; prompt: string; appId?: string }) {
  const prompt = opts.prompt.trim().slice(0, 4000)
  if (prompt.length < 5) throw new AiError('empty', 'Опишите, что должно делать приложение')
  const { client, settings } = await guard(opts.companyId)
  let current: Current | null = null
  if (opts.appId) {
    const app = await db.miniApp.findUnique({ where: { id: opts.appId } })
    if (!app || app.companyId !== opts.companyId) throw new AiError('not_found', 'Приложение не найдено')
    current = { name: app.name, html: app.html, manifest: app.manifest }
  }
  const company = await db.company.findUnique({ where: { id: opts.companyId }, select: { name: true } })
  const about = [`Компания: «${company?.name ?? ''}».`, settings.knowledge ? `О компании (услуги, цены, условия):\n${settings.knowledge}` : ''].filter(Boolean).join('\n')
  const input = current
    ? `${about}\n\nТекущее приложение «${current.name}».\nПравила доступа: ${JSON.stringify(normalizeManifest(current.manifest))}\nТекущий HTML:\n${current.html}\n\nЧто изменить:\n${prompt}`
    : `${about}\n\nЧто нужно сделать:\n${prompt}`

  const res = await client.responses.create({
    model: TEXT_MODEL,
    instructions: INSTRUCTIONS,
    input,
    reasoning: { effort: 'medium' },
    max_output_tokens: 64_000,
    background: true,
    store: true, // фоновый режим требует хранения ответа у OpenAI; здесь только описание приложения, без переписок клиентов
    text: { format: { type: 'json_schema', name: 'mini_app', schema: APP_SCHEMA as unknown as Record<string, unknown>, strict: true } },
  })
  return db.miniAppJob.create({ data: { companyId: opts.companyId, appId: opts.appId ?? null, responseId: res.id, prompt, createdById: opts.userId } })
}

type Generated = { name: string; icon: string; description: string; summary: string; html: string; publicRead: { collection: string; fields: string[] }[]; publicWrite: string[]; leads: boolean }

export type JobState = { status: 'pending' } | { status: 'done'; appId: string; summary: string } | { status: 'failed'; error: string }

export async function pollJob(companyId: string, jobId: string): Promise<JobState> {
  const job = await db.miniAppJob.findUnique({ where: { id: jobId } })
  if (!job || job.companyId !== companyId) return { status: 'failed', error: 'Задание не найдено' }
  if (job.status === 'done') return { status: 'done', appId: job.resultAppId ?? '', summary: job.error }
  if (job.status === 'failed') return { status: 'failed', error: job.error || 'Не получилось' }
  if (job.status === 'saving') return { status: 'pending' }
  if (Date.now() - job.createdAt.getTime() > 20 * 60_000) return fail(job.id, 'AI не успел собрать приложение — попробуйте описать проще')

  const client = await aiClient(companyId)
  const res = await client.responses.retrieve(job.responseId)
  if (res.status === 'queued' || res.status === 'in_progress') return { status: 'pending' }
  // Один опрос сохраняет результат, параллельные ждут.
  const lock = await db.miniAppJob.updateMany({ where: { id: job.id, status: 'pending' }, data: { status: 'saving' } })
  if (lock.count === 0) return { status: 'pending' }

  await record(companyId, textCost(TEXT_MODEL, res.usage?.input_tokens ?? 0, res.usage?.output_tokens ?? 0)).catch(() => null)
  if (res.status !== 'completed') {
    const tooBig = res.status === 'incomplete' && res.incomplete_details?.reason === 'max_output_tokens'
    return fail(job.id, tooBig ? 'Приложение получилось слишком большим — попросите сделать проще или по частям' : 'AI не смог собрать приложение, попробуйте ещё раз')
  }
  let g: Generated
  try {
    g = JSON.parse(res.output_text) as Generated
  } catch {
    return fail(job.id, 'AI вернул неполный ответ, попробуйте ещё раз')
  }
  const html = String(g.html ?? '')
  if (html.length < 200) return fail(job.id, 'AI вернул пустую страницу, попробуйте описать подробнее')
  if (html.length > MAX_HTML) return fail(job.id, 'Приложение получилось слишком большим — попросите сделать проще')
  const manifest = normalizeManifest({ publicRead: g.publicRead, publicWrite: g.publicWrite, leads: g.leads })
  const summary = String(g.summary ?? '').slice(0, 500)

  let appId: string
  if (job.appId) {
    const app = await db.miniApp.findUnique({ where: { id: job.appId } })
    if (!app) return fail(job.id, 'Приложение удалено')
    await saveVersion(app, { html, manifest }, job.prompt)
    appId = app.id
  } else {
    const app = await db.miniApp.create({
      data: {
        companyId,
        slug: newSlug(),
        name: String(g.name || 'Приложение').slice(0, 60),
        icon: String(g.icon || '🧩').slice(0, 8),
        description: String(g.description ?? '').slice(0, 300),
        html,
        manifest: manifest as unknown as Prisma.InputJsonValue,
        createdById: job.createdById,
      },
    })
    appId = app.id
  }
  // В error у успешного задания храним summary — чтобы повторный опрос вернул то же сообщение.
  await db.miniAppJob.update({ where: { id: job.id }, data: { status: 'done', resultAppId: appId, error: summary } })
  return { status: 'done', appId, summary }
}

async function fail(jobId: string, error: string): Promise<JobState> {
  await db.miniAppJob.update({ where: { id: jobId }, data: { status: 'failed', error } })
  return { status: 'failed', error }
}
