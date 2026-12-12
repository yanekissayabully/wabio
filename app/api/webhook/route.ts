import { NextRequest, after } from 'next/server'
import crypto from 'crypto'
import { db } from '@/lib/db'
import { notifyInboundMessage } from '@/lib/push'
import { pickAssignee } from '@/lib/distribution'
import { evaluateMessageTriggers } from '@/lib/automations-engine'
import { evaluateFlowMessage } from '@/lib/flows-engine'
import { markWaitingClient } from '@/lib/chat-status'
import { dispatchStageEvent, referralData } from '@/lib/capi'
import { signByMessage } from '@/lib/documents'
import { processInboundReceipt } from '@/lib/payments'
import { scheduleAgentReply } from '@/lib/ai-agent'
import { firstStageFor } from '@/lib/pipelines'
import { handleWaOrder } from '@/lib/wa-catalog'
import { onDealCreated } from '@/lib/deal-events'

export const runtime = 'nodejs'
// AI-продавец отвечает после ответа мессенджеру (after): пауза перед ответом + запрос к AI.
export const maxDuration = 120

// Фиксированный wa_id официального системного аккаунта Meta "WhatsApp Business",
// который шлёт новым номерам подсказки по настройке — не реальный клиент.
const META_SYSTEM_WA_ID = '16465894168'

// --- GET: Meta вызывает это один раз при настройке вебхука в кабинете,
// чтобы убедиться, что мы владеем этим URL. Должны вернуть ровно hub.challenge.
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const mode = searchParams.get('hub.mode')
  const token = searchParams.get('hub.verify_token')
  const challenge = searchParams.get('hub.challenge')

  if (mode === 'subscribe' && token === process.env.WABIO_VERIFY_TOKEN) {
    return new Response(challenge ?? '', { status: 200 })
  }
  return new Response('Forbidden', { status: 403 })
}

// --- POST: сюда прилетают реальные события — входящие сообщения,
// статусы доставки, изменения статуса шаблонов и т.д.
//
// Стратегия: сначала всегда пишем сырой payload в WebhookEvent (это наш
// журнал истины, из него можно пересобрать проекции заново, если логика
// обработки поменяется). Потом best-effort раскладываем событие по
// Contact/Message/Template — но только если найдём подключённый
// WhatsAppAccount с таким phone_number_id/waba id. Пока в базе нет ни
// одного реального клиента (Embedded Signup ещё не подключён), события
// просто останутся в логе — это нормально и ожидаемо на этом этапе.
export async function POST(req: NextRequest) {
  const raw = await req.text()

  const signature = req.headers.get('x-hub-signature-256')
  const appSecret = process.env.META_APP_SECRET
  if (appSecret) {
    // Если секрет настроен, подпись обязательна: раньше запрос БЕЗ заголовка проходил
    // непроверенным, и любой мог подсунуть выдуманную переписку любой компании.
    const expected = 'sha256=' + crypto.createHmac('sha256', appSecret).update(raw).digest('hex')
    const valid =
      !!signature &&
      expected.length === signature.length &&
      crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
    if (!valid) {
      console.warn('Webhook: invalid signature, ignoring payload')
      return new Response('EVENT_RECEIVED', { status: 200 })
    }
  }

  let payload: any
  try {
    payload = JSON.parse(raw)
  } catch {
    return new Response('EVENT_RECEIVED', { status: 200 })
  }

  const entries: any[] = payload.entry ?? []
  const event = await db.webhookEvent.create({
    data: {
      wabaId: entries[0]?.id ?? null,
      field: entries[0]?.changes?.[0]?.field ?? null,
      payload,
    },
  })

  try {
    for (const entry of entries) await processEntry(entry)
    await db.webhookEvent.update({ where: { id: event.id }, data: { processedAt: new Date() } })
  } catch (err) {
    console.error('Webhook processing error:', err)
    await db.webhookEvent.update({ where: { id: event.id }, data: { error: String(err) } })
  }

  return new Response('EVENT_RECEIVED', { status: 200 })
}

async function processEntry(entry: any) {
  const wabaId: string | undefined = entry.id
  for (const change of entry.changes ?? []) {
    if (change.field === 'messages') {
      await processMessages(change.value)
    } else if (change.field === 'message_template_status_update') {
      await processTemplateStatus(wabaId, change.value)
    } else if (change.field === 'smb_message_echoes') {
      await processMessageEchoes(change.value)
    } else if (change.field === 'history') {
      await processHistorySync(change.value)
    } else if (change.field === 'smb_app_state_sync') {
      await processStateSync(change.value)
    }
  }
}

async function processMessages(value: any) {
  const phoneNumberId: string | undefined = value?.metadata?.phone_number_id
  if (!phoneNumberId) return
  const account = await db.whatsAppAccount.findUnique({
    where: { phoneNumberId },
    include: { company: { select: { dealAutoCreateMode: true } } },
  })
  if (!account) return // клиент с этим номером ещё не подключён — оставляем только в логе

  for (const msg of value.messages ?? []) {
    const waId: string = msg.from
    const profileName = value.contacts?.find((c: any) => c.wa_id === waId)?.profile?.name

    // Meta сама шлёт новым бизнес-номерам служебные сообщения от системного
    // аккаунта "WhatsApp Business" (советы по настройке и т.п.) — это не
    // клиент, отфильтровываем, чтобы не засорять инбокс и не плодить сделки в CRM.
    if (waId === META_SYSTEM_WA_ID || profileName === 'WhatsApp Business') continue

    const contact = await db.contact.upsert({
      where: { companyId_waId: { companyId: account.companyId, waId } },
      update: { lastMessageAt: new Date(Number(msg.timestamp) * 1000), ...(profileName ? { name: profileName } : {}) },
      create: { companyId: account.companyId, waId, name: profileName, lastMessageAt: new Date(Number(msg.timestamp) * 1000) },
    })
    // Клиент пришёл с рекламы Click-to-WhatsApp — запоминаем клик (ctwa_clid) и
    // рекламу, чтобы потом отправить событие в Meta Conversions API (lib/capi.ts).
    const ad = referralData(msg.referral, Number(msg.timestamp))
    if (ad) await db.contact.update({ where: { id: contact.id }, data: ad })
    const media = extractMedia(msg)
    // Meta иногда присылает одно и то же сообщение повторно — уведомление
    // нужно только о действительно новом.
    const isNewMessage = !(await db.message.findUnique({ where: { waMessageId: msg.id }, select: { id: true } }))
    const message = await db.message.upsert({
      where: { waMessageId: msg.id },
      update: {},
      create: {
        companyId: account.companyId,
        whatsappAccountId: account.id,
        contactId: contact.id,
        direction: 'INBOUND',
        waMessageId: msg.id,
        type: msg.type ?? 'unknown',
        body: msg.text?.body ?? media?.caption ?? null,
        mediaId: media?.id ?? null,
        mediaMimeType: media?.mimeType ?? null,
        mediaFilename: media?.filename ?? null,
        isVoiceNote: media?.isVoiceNote ?? false,
        replyToWaId: typeof msg.context?.id === 'string' ? msg.context.id : null,
      },
    })

    // Push в мобильное приложение. Ошибка здесь не должна ломать приём
    // вебхука, поэтому всё в try/catch и после ответа Meta (after).
    if (isNewMessage) {
      const push = () =>
        notifyInboundMessage({
          companyId: account.companyId,
          contactId: contact.id,
          contactName: contact.name,
          waId,
          type: message.type,
          body: message.body,
        }).catch((e) => console.error('push notify failed:', e))
      try {
        after(push)
      } catch {
        void push()
      }
    }

    // Автосоздание сделки на входящее обращение (ТЗ: "На этом этапе
    // автоматически создаются сделки по входящим обращениям клиентов") —
    // правило настраивается в Настройках (Company.dealAutoCreateMode),
    // ONLY_IF_NO_OPEN — прежнее поведение по умолчанию.
    const mode = account.company.dealAutoCreateMode
    const openDeal = mode !== 'ALWAYS'
      ? await db.deal.findFirst({ where: { contactId: contact.id, pipelineStage: { isWon: false, isLost: false } } })
      : null
    const shouldCreate = mode === 'ALWAYS'
      ? true
      : mode === 'NEVER_IF_ANY'
        ? (await db.deal.count({ where: { contactId: contact.id } })) === 0
        : !openDeal // ONLY_IF_NO_OPEN

    if (shouldCreate) {
      // Воронка по номеру, на который написал клиент (Pipeline.sources), иначе основная.
      const firstStage = await firstStageFor(account.companyId, account.id)
      if (firstStage) {
        const assigneeId = await pickAssignee(account.companyId)
        const createdDeal = await db.deal.create({
          data: {
            companyId: account.companyId,
            contactId: contact.id,
            title: profileName || `+${waId}`,
            stageId: firstStage.id,
            assigneeId,
            assignedAt: assigneeId ? new Date() : null,
            source: ad ? 'Meta Ads (Click-to-WhatsApp)' : undefined,
          },
        })
        // Первый этап может быть привязан к событию (например LeadSubmitted).
        const sendCapi = () => dispatchStageEvent(createdDeal.id)
        try {
          after(sendCapi)
        } catch {
          void sendCapi()
        }
        onDealCreated(createdDeal.id)
      }
    } else if (openDeal) {
      // Клиент написал сам — чат снова "в работе", даже если до этого стоял
      // "ожидание ответа клиента" (или был на паузе).
      await db.deal.update({ where: { id: openDeal.id }, data: { chatStatus: 'IN_PROGRESS' } })
    }

    // Пользовательские автоматизации ("боты") — ключевые слова / первое
    // сообщение от контакта / вне рабочих часов. Считаем контакт новым, если
    // это его первое входящее сообщение вообще — надёжнее, чем сверяться с
    // upsert (contact мог быть создан секунду назад тем же запросом).
    // Подпись документа фразой с кодом (lib/documents.ts) — до автоматизаций; ошибка не ломает приём сообщения.
    await signByMessage({ companyId: account.companyId, contactId: contact.id, body: message.body, messageId: message.id, channel: 'WhatsApp', peer: `+${waId}` }).catch((e) =>
      console.error('signByMessage failed:', e),
    )

    // Корзина из каталога WhatsApp: позиции в сделку и понятный текст в переписке (lib/wa-catalog.ts).
    if (isNewMessage && msg.type === 'order' && msg.order) {
      await handleWaOrder(account.companyId, contact.id, message.id, msg.order).catch((e) => console.error('wa order failed:', e))
    }

    // PDF в чате может быть чеком Kaspi — разбираем после ответа Meta, чтобы не задерживать вебхук (lib/payments.ts).
    if (message.type === 'document') {
      const companyId = account.companyId
      const check = () => processInboundReceipt(companyId, message.id).catch((e) => console.error('kaspi receipt check failed:', e))
      try {
        after(check)
      } catch {
        void check()
      }
    }

    const inboundCount = await db.message.count({ where: { contactId: contact.id, direction: 'INBOUND' } })
    const triggerCtx = {
      companyId: account.companyId,
      contactId: contact.id,
      waId,
      messageId: message.id,
      messageBody: message.body,
      isNewContact: inboundCount === 1,
      occurredAt: message.createdAt,
      whatsappAccountId: account.id,
    }
    await evaluateMessageTriggers(triggerCtx)
    // Визуальные цепочки (фаза 2) — независимо от плоских правил выше: могут
    // продолжить прогон, ждущий ответа этого контакта, либо запустить новый.
    await evaluateFlowMessage(triggerCtx)
    // AI-продавец (lib/ai-agent.ts): ответит сам, если включён и по расписанию; правила и цепочки выше — в приоритете
    // (если они уже ответили, AI промолчит). Только на действительно новое сообщение, не на повторную доставку.
    if (isNewMessage) scheduleAgentReply(account.companyId, contact.id, message.id)
  }

  // Статусы доставки исходящих сообщений (sent/delivered/read/failed) —
  // приходят в этом же поле "messages", отдельным массивом. Раньше это
  // просто оседало в WebhookEvent и терялось — теперь дописываем в саму
  // запись Message, чтобы в инбоксе было видно, что доставка провалилась и почему.
  for (const st of value.statuses ?? []) {
    const errorMsg = st.errors?.[0]?.error_data?.details || st.errors?.[0]?.message
    await db.message.updateMany({
      where: { waMessageId: st.id },
      data: { status: st.status, error: errorMsg ?? null },
    })
  }
}

// Достаём media_id/mime_type/имя файла из сообщения image/video/audio/document/sticker.
// Своё хранилище не заводим — id используем потом, чтобы проксировать файл из Meta.
const MEDIA_TYPES = ['image', 'video', 'audio', 'document', 'sticker'] as const
function extractMedia(msg: any) {
  const type = MEDIA_TYPES.find((t) => t === msg.type)
  if (!type) return null
  const node = msg[type]
  if (!node?.id) return null
  return {
    id: node.id as string,
    mimeType: node.mime_type as string | undefined,
    filename: node.filename as string | undefined,
    caption: node.caption as string | undefined,
    isVoiceNote: type === 'audio' && node.voice === true,
  }
}

// --- Coexistence (WhatsApp Business App + Cloud API) — три новых поля
// вебхука, приходят только для номеров, подключённых через coexistence
// (WhatsAppAccount.isCoexistence). См. запрос синхронизации в
// app/api/whatsapp/connect/route.ts (POST .../smb_app_data сразу после подключения).

// Эхо сообщений, отправленных прямо из приложения на телефоне (не через
// Wabio) — показываем их в переписке так же, как обычную исходящую
// отправку, только без привязки к менеджеру (senderId: null — ушло не из
// нашего интерфейса).
async function processMessageEchoes(value: any) {
  const phoneNumberId: string | undefined = value?.metadata?.phone_number_id
  if (!phoneNumberId) return
  const account = await db.whatsAppAccount.findUnique({ where: { phoneNumberId } })
  if (!account) return

  for (const echo of value.message_echoes ?? []) {
    const waId: string | undefined = echo.to
    if (!waId) continue
    const contact = await db.contact.upsert({
      where: { companyId_waId: { companyId: account.companyId, waId } },
      update: { lastMessageAt: new Date(Number(echo.timestamp) * 1000) },
      create: { companyId: account.companyId, waId, lastMessageAt: new Date(Number(echo.timestamp) * 1000) },
    })
    const media = extractMedia(echo)
    await db.message.upsert({
      where: { waMessageId: echo.id },
      update: {},
      create: {
        companyId: account.companyId,
        whatsappAccountId: account.id,
        contactId: contact.id,
        direction: 'OUTBOUND',
        waMessageId: echo.id,
        type: echo.type ?? 'unknown',
        body: echo.text?.body ?? media?.caption ?? null,
        mediaId: media?.id ?? null,
        mediaMimeType: media?.mimeType ?? null,
        mediaFilename: media?.filename ?? null,
        isVoiceNote: media?.isVoiceNote ?? false,
        status: 'sent',
      },
    })
    // Менеджер ответил (пусть и с телефона, а не из Wabio) — чат снова "ждёт клиента".
    await markWaitingClient(contact.id)
  }
}

// Разовая подгрузка истории переписки из приложения — запрашивается сразу
// после подключения (см. connect/route.ts), но приходит сюда асинхронно,
// может занять время. Один вебхук способен описывать тысячи сообщений сразу,
// сгруппированных по диалогам (threads) — внутри каждого обычные сообщения
// в обе стороны, направление определяем по "from" относительно wa_id диалога.
// Сознательно НЕ создаём сделки на эти сообщения — это разбор уже прошедших
// переписок, а не новые обращения клиентов.
async function processHistorySync(value: any) {
  const phoneNumberId: string | undefined = value?.metadata?.phone_number_id
  if (!phoneNumberId) return
  const account = await db.whatsAppAccount.findUnique({ where: { phoneNumberId } })
  if (!account) return

  for (const chunk of value.history ?? []) {
    for (const thread of chunk.threads ?? []) {
      const waId: string | undefined = thread.id
      if (!waId) continue
      const contact = await db.contact.upsert({
        where: { companyId_waId: { companyId: account.companyId, waId } },
        update: {},
        create: { companyId: account.companyId, waId },
      })
      for (const msg of thread.messages ?? []) {
        const media = extractMedia(msg)
        const direction: 'INBOUND' | 'OUTBOUND' = msg.from === waId ? 'INBOUND' : 'OUTBOUND'
        await db.message.upsert({
          where: { waMessageId: msg.id },
          update: {},
          create: {
            companyId: account.companyId,
            whatsappAccountId: account.id,
            contactId: contact.id,
            direction,
            waMessageId: msg.id,
            type: msg.type ?? 'unknown',
            body: msg.text?.body ?? media?.caption ?? null,
            mediaId: media?.id ?? null,
            mediaMimeType: media?.mimeType ?? null,
            mediaFilename: media?.filename ?? null,
            isVoiceNote: media?.isVoiceNote ?? false,
            status: direction === 'OUTBOUND' ? 'sent' : null,
            createdAt: new Date(Number(msg.timestamp) * 1000),
          },
        })
      }
    }
  }
}

// Список контактов из адресной книги приложения на телефоне — заводим/
// обновляем имя контакта в CRM. Про сами сделки/переписку это событие
// ничего не говорит, не трогаем их. "remove" осознанно игнорируем — не
// удаляем контакт из CRM только потому, что его убрали из адресной книги
// на телефоне, на нём могут висеть реальные сделки.
async function processStateSync(value: any) {
  const phoneNumberId: string | undefined = value?.metadata?.phone_number_id
  if (!phoneNumberId) return
  const account = await db.whatsAppAccount.findUnique({ where: { phoneNumberId } })
  if (!account) return

  for (const item of value.state_sync ?? []) {
    if (item.type !== 'contact' || item.action === 'remove') continue
    const waId: string | undefined = item.contact?.phone_number?.replace(/[^0-9]/g, '')
    if (!waId) continue
    const name: string | undefined = item.contact?.full_name || item.contact?.first_name
    await db.contact.upsert({
      where: { companyId_waId: { companyId: account.companyId, waId } },
      update: name ? { name } : {},
      create: { companyId: account.companyId, waId, name: name ?? null },
    })
  }
}

const TEMPLATE_STATUSES = new Set(['PENDING', 'APPROVED', 'REJECTED', 'PAUSED'])

async function processTemplateStatus(wabaId: string | undefined, value: any) {
  if (!wabaId) return
  const account = await db.whatsAppAccount.findUnique({ where: { wabaId } })
  if (!account) return

  const status = TEMPLATE_STATUSES.has(value.event) ? value.event : undefined
  await db.template.updateMany({
    where: { metaTemplateId: String(value.message_template_id) },
    data: status ? { status } : {},
  })
}
