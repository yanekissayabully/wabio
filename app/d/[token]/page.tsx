import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { DOC_LABELS, amountInWords, formatKzt, signPhrase, type DocItem } from '@/lib/documents'
import { PrintButton } from './print-button'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Документ', robots: { index: false, follow: false } }

type Req = { legalName: string; bin: string; address: string; bankName: string; iik: string; bik: string; kbe: string; director: string; directorTitle: string; phone: string; email: string; vatPayer: boolean; vatRate: number }
type Proof = { channel: string; peer: string; messageId: string; at: string }

const dateRu = (d: Date) => d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Almaty' })

// Публичная страница документа по неугадываемой ссылке /d/<token>: клиент читает, печатает или сохраняет в PDF
// и подписывает, отправив фразу с кодом в свой чат с компанией (обработка — lib/documents.ts → signByMessage).
export default async function DocumentPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const doc = await db.document.findUnique({ where: { token } })
  if (!doc || doc.status === 'CANCELLED') notFound()

  const req = doc.requisites as unknown as Req
  const items = doc.items as unknown as DocItem[]
  const proof = doc.signProof as unknown as Proof | null
  const title = `${DOC_LABELS[doc.type]} № ${doc.number}`

  // Куда писать для подписи: номер WhatsApp, на который клиент писал последним (кнопка wa.me с готовой фразой).
  const contact = doc.contactId ? await db.contact.findUnique({ where: { id: doc.contactId }, select: { channel: true } }) : null
  let waLink: string | null = null
  if (contact?.channel === 'WHATSAPP' && doc.contactId && doc.signCode) {
    const last = await db.message.findFirst({ where: { contactId: doc.contactId, whatsappAccountId: { not: null } }, orderBy: { createdAt: 'desc' }, select: { whatsappAccountId: true } })
    const acc = last?.whatsappAccountId ? await db.whatsAppAccount.findUnique({ where: { id: last.whatsappAccountId }, select: { displayPhoneNumber: true } }) : null
    const digits = acc?.displayPhoneNumber?.replace(/\D/g, '')
    if (digits) waLink = `https://wa.me/${digits}?text=${encodeURIComponent(signPhrase(doc))}`
  }
  const channelName = contact?.channel === 'TELEGRAM' ? 'Telegram' : contact?.channel === 'INSTAGRAM' ? 'Instagram' : 'WhatsApp'
  const kaspiLink = doc.type === 'INVOICE' ? (await db.companyRequisites.findUnique({ where: { companyId: doc.companyId }, select: { kaspiPayLink: true } }))?.kaspiPayLink : null
  const kaspiSafe = kaspiLink && /^https:\/\/([a-z0-9-]+\.)*kaspi\.kz\//i.test(kaspiLink) ? kaspiLink : null

  const party = (label: string, lines: (string | false | null | undefined)[]) => (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">{label}</p>
      {lines.filter(Boolean).map((l, i) => <p key={i} className={i === 0 ? 'font-semibold' : 'text-sm'}>{l}</p>)}
    </div>
  )
  const executor = party(doc.type === 'INVOICE' ? 'Поставщик' : 'Исполнитель', [req.legalName, req.bin && `БИН/ИИН ${req.bin}`, req.address, req.phone && `Тел.: ${req.phone}`, req.email])
  const client = party(doc.type === 'INVOICE' ? 'Покупатель' : 'Заказчик', [doc.clientName || '—', doc.clientBin && `БИН/ИИН ${doc.clientBin}`, doc.clientAddress])

  return (
    <main className="min-h-screen bg-neutral-100 px-4 py-8 text-neutral-900 print:bg-white print:p-0">
      <article className="mx-auto max-w-3xl rounded-2xl bg-white p-6 shadow-sm sm:p-10 print:max-w-none print:rounded-none print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 pb-5">
          <div>
            <h1 className="text-2xl font-bold">{title}</h1>
            <p className="text-sm text-neutral-500">от {dateRu(doc.createdAt)}</p>
          </div>
          <PrintButton />
        </header>

        {doc.type === 'INVOICE' && (
          <section className="mt-5 rounded-xl border border-neutral-200 p-4 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Бенефициар</p>
            <p className="font-semibold">{req.legalName}</p>
            <div className="mt-1 grid grid-cols-1 gap-x-6 gap-y-0.5 sm:grid-cols-2">
              <p>БИН/ИИН: {req.bin || '—'}</p>
              <p>ИИК: {req.iik || '—'}</p>
              <p>Банк: {req.bankName || '—'}</p>
              <p>БИК: {req.bik || '—'}</p>
              <p>Кбе: {req.kbe || '—'}</p>
              <p>Код назначения платежа: 710</p>
            </div>
          </section>
        )}

        <section className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
          {executor}
          {client}
        </section>

        {doc.type === 'QUOTE' && doc.note && <p className="mt-5 whitespace-pre-wrap text-sm leading-6">{doc.note}</p>}

        {doc.type === 'CONTRACT' && <div className="mt-6 whitespace-pre-wrap text-sm leading-6">{doc.terms}</div>}

        <section className="mt-6">
          <p className="mb-2 text-sm font-semibold">{doc.type === 'CONTRACT' ? 'Состав и стоимость' : doc.type === 'ACT' ? 'Выполненные работы (услуги)' : 'Товары и услуги'}</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-neutral-300 text-left text-xs text-neutral-500">
                  <th className="py-2 pr-2">№</th><th className="py-2 pr-2">Наименование</th><th className="py-2 pr-2 text-right">Кол-во</th><th className="py-2 pr-2">Ед.</th><th className="py-2 pr-2 text-right">Цена</th><th className="py-2 text-right">Сумма</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it, i) => (
                  <tr key={i} className="border-b border-neutral-100">
                    <td className="py-2 pr-2">{i + 1}</td><td className="py-2 pr-2">{it.name}</td><td className="py-2 pr-2 text-right tabular-nums">{it.qty}</td><td className="py-2 pr-2">{it.unit}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{formatKzt(it.price)}</td><td className="py-2 text-right tabular-nums">{formatKzt(Math.round(it.qty * it.price))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 text-right text-sm">
            <p className="text-base font-bold">Итого: {formatKzt(doc.total)}</p>
            {doc.vatAmount > 0 ? <p>в том числе НДС {req.vatRate}%: {formatKzt(doc.vatAmount)}</p> : <p className="text-neutral-500">Без НДС</p>}
            <p className="mt-1 text-neutral-600">{amountInWords(doc.total)}</p>
          </div>
        </section>

        {kaspiSafe && (
          <section className="mt-6 rounded-2xl bg-red-50 p-5 text-sm print:hidden">
            <p className="font-semibold">Оплатить через Kaspi</p>
            <p className="mt-1 text-neutral-600">После оплаты пришлите чек из приложения Kaspi («Поделиться» → PDF) в чат с нами — мы подтвердим оплату.</p>
            <a href={kaspiSafe} className="mt-3 inline-flex h-11 items-center rounded-xl bg-red-600 px-5 font-semibold text-white">Оплатить {formatKzt(doc.total)}</a>
          </section>
        )}

        {doc.type === 'ACT' && <p className="mt-5 text-sm">Работы (услуги) выполнены полностью и в срок. Заказчик претензий по объёму, качеству и срокам не имеет.</p>}

        <section className="mt-8 grid grid-cols-1 gap-6 border-t border-neutral-200 pt-5 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">{doc.type === 'INVOICE' ? 'Поставщик' : 'Исполнитель'}</p>
            <p className="mt-6 border-b border-neutral-400" />
            <p className="mt-1 text-neutral-600">{req.directorTitle} {req.director}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">{doc.type === 'INVOICE' ? 'Покупатель' : 'Заказчик'}</p>
            {doc.status === 'SIGNED' && proof ? (
              <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
                <p className="font-semibold">✓ Подписано через {proof.channel}</p>
                <p>{proof.peer}</p>
                <p>{new Date(proof.at).toLocaleString('ru-RU', { timeZone: 'Asia/Almaty' })} (Алматы)</p>
                <p className="break-all text-xs text-emerald-800/70">ID сообщения: {proof.messageId}</p>
              </div>
            ) : (
              <p className="mt-6 border-b border-neutral-400" />
            )}
          </div>
        </section>

        {doc.status !== 'SIGNED' && doc.signCode && (
          <section className="mt-8 rounded-2xl bg-neutral-50 p-5 text-sm print:hidden">
            <p className="font-semibold">Как подписать</p>
            <p className="mt-1 text-neutral-600">Отправьте нам в {channelName} эту фразу — со своего номера (аккаунта), с которого вы с нами переписываетесь:</p>
            <p className="mt-3 rounded-xl border border-neutral-200 bg-white p-3 font-mono text-base">{signPhrase(doc)}</p>
            {waLink && (
              <a href={waLink} className="mt-3 inline-flex h-11 items-center rounded-xl bg-emerald-600 px-5 font-semibold text-white">Подписать через WhatsApp</a>
            )}
            <p className="mt-3 text-xs text-neutral-500">Подтверждение с вашего номера мы сохраняем как подпись: канал, номер, время и ID сообщения появятся в этом документе.</p>
          </section>
        )}
      </article>
    </main>
  )
}
