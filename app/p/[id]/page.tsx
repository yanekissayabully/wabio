import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

async function getProduct(id: string) {
  const p = await db.product.findUnique({ where: { id }, include: { company: { select: { name: true } } } })
  return p?.active ? p : null
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const p = await getProduct((await params).id)
  return p ? { title: `${p.name} — ${p.company.name}`, description: p.description.slice(0, 160) || undefined, openGraph: p.imageUrl ? { images: [p.imageUrl] } : undefined } : { title: 'Товар' }
}

// Публичная страница товара: на неё ведёт ссылка из каталога WhatsApp (Meta требует ссылку у каждого товара).
export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const p = await getProduct((await params).id)
  if (!p) notFound()
  return (
    <main className="min-h-screen bg-neutral-100 px-4 py-8 text-neutral-900">
      <div className="mx-auto max-w-md overflow-hidden rounded-3xl bg-white shadow-sm">
        {p.imageUrl && <img src={p.imageUrl} alt={p.name} className="aspect-square w-full object-cover" />}
        <div className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">{p.company.name}{p.category ? ` · ${p.category}` : ''}</p>
          <h1 className="mt-1 text-xl font-semibold">{p.name}</h1>
          <p className="mt-2 text-2xl font-bold">{p.price.toLocaleString('ru-RU')} ₸<span className="text-base font-normal text-neutral-500"> / {p.unit}</span></p>
          {p.description && <p className="mt-3 whitespace-pre-wrap text-sm text-neutral-700">{p.description}</p>}
          <p className="mt-5 text-xs text-neutral-400">Чтобы заказать, напишите компании в WhatsApp.</p>
        </div>
      </div>
    </main>
  )
}
