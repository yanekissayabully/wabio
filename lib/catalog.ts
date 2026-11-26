import type { Prisma } from '@prisma/client'
import { parseQty } from '@/lib/item-input'
import { db } from '@/lib/db'

// Каталог товаров и услуг компании и позиции сделки. Сумма сделки (Deal.budget) считается из позиций,
// если они есть; без позиций сумму, как и раньше, вводят руками.

export type ProductInput = { name: string; description: string; price: number; unit: string; sku: string; category: string; imageUrl: string | null; active: boolean }
export type ItemInput = { productId: string | null; name: string; qty: number; unit: string; price: number }

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export function sanitizeProduct(raw: Record<string, unknown>): ProductInput | string {
  const name = str(raw.name, 200)
  if (!name) return 'Укажите название'
  const price = Number(typeof raw.price === 'string' ? raw.price.replace(/\s/g, '') : raw.price)
  if (!Number.isFinite(price) || price < 0 || price > 10_000_000_000) return 'Укажите цену в тенге — число от 0'
  if (!Number.isInteger(price)) return 'Цена — целое число тенге, без копеек'
  const image = str(raw.imageUrl, 1000)
  return {
    name,
    description: str(raw.description, 5000),
    price,
    unit: str(raw.unit, 20) || 'шт',
    sku: str(raw.sku, 100).replace(/\s+/g, '-'),
    category: str(raw.category, 100),
    imageUrl: /^https:\/\//.test(image) ? image : null,
    active: raw.active !== false,
  }
}

export function sanitizeItems(raw: unknown): ItemInput[] | string {
  if (!Array.isArray(raw)) return 'Нужен список позиций'
  if (raw.length > 200) return 'Не больше 200 позиций'
  const items: ItemInput[] = []
  for (const r of raw as Record<string, unknown>[]) {
    const name = str(r?.name, 300)
    // Строка без названия: совсем пустую пропускаем, а с ценой или количеством — ошибка (раньше она молча терялась).
    if (!name) {
      const blank = !String(r?.price ?? '').trim() && [undefined, null, '', 1, '1'].includes(r?.qty as never)
      if (blank) continue
      return 'У позиции нет названия — заполните его или удалите строку'
    }
    const qty = parseQty(r.qty)
    const price = Number(r.price)
    if (!Number.isFinite(qty) || qty <= 0 || qty > 1_000_000) return `Проверьте количество у «${name}»`
    if (!Number.isFinite(price) || price < 0 || !Number.isInteger(price)) return `Цена у «${name}» — целое число тенге от 0`
    items.push({ productId: typeof r.productId === 'string' && r.productId ? r.productId : null, name, qty: Math.round(qty * 1000) / 1000, unit: str(r.unit, 20) || 'шт', price })
  }
  return items
}

export const itemsTotal = (items: { qty: number; price: number }[]) => items.reduce((s, i) => s + Math.round(i.qty * i.price), 0)

// Заменить позиции сделки целиком и пересчитать её сумму.
export async function setDealItems(companyId: string, dealId: string, items: ItemInput[]) {
  const productIds = [...new Set(items.map((i) => i.productId).filter((id): id is string => !!id))]
  const owned = new Set((await db.product.findMany({ where: { companyId, id: { in: productIds } }, select: { id: true } })).map((p) => p.id))
  const rows: Prisma.DealItemCreateManyInput[] = items.map((i, order) => ({ dealId, productId: i.productId && owned.has(i.productId) ? i.productId : null, name: i.name, qty: i.qty, unit: i.unit, price: i.price, order }))
  await db.$transaction([
    db.dealItem.deleteMany({ where: { dealId } }),
    ...(rows.length ? [db.dealItem.createMany({ data: rows })] : []),
    ...(rows.length ? [db.deal.update({ where: { id: dealId }, data: { budget: itemsTotal(items) } })] : []),
  ])
  return db.dealItem.findMany({ where: { dealId }, orderBy: { order: 'asc' } })
}

// Прайс для AI (продавец и черновики ответов): до 150 активных позиций, коротко.
export async function catalogForPrompt(companyId: string) {
  const products = await db.product.findMany({ where: { companyId, active: true }, orderBy: [{ category: 'asc' }, { name: 'asc' }], take: 150 })
  if (!products.length) return ''
  const lines = products.map((p) => `— ${p.category ? `${p.category} / ` : ''}${p.name}: ${p.price.toLocaleString('ru-RU')} ₸ за ${p.unit}${p.description ? `. ${p.description.replace(/\s+/g, ' ').slice(0, 160)}` : ''}`)
  return `Каталог товаров и услуг компании (цены актуальные, бери их отсюда; чего нет в каталоге — не обещай):\n${lines.join('\n')}`
}
