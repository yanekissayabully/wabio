// Заявки с публичного сайта (форма на /contact и /partners) — последние 50, новые сверху.
type Lead = { id: string; kind: string; name: string; email: string | null; phone: string | null; company: string | null; message: string | null; page: string | null; createdAt: string }

export function AdminLeadsPanel({ leads }: { leads: Lead[] }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <h2 className="font-display text-lg font-semibold">Заявки с сайта</h2>
      {leads.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Пока нет — форма на /contact и /partners будет присылать их сюда и на почту команды.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {leads.map((l) => (
            <li key={l.id} className="flex flex-col gap-1 py-3 text-sm">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-semibold">{l.name}</span>
                {l.company && <span className="text-muted-foreground">{l.company}</span>}
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{l.kind === 'partner' ? 'партнёр' : 'клиент'}</span>
                <span className="ml-auto text-xs text-muted-foreground">{new Date(l.createdAt).toLocaleString('ru-RU', { timeZone: 'Asia/Almaty' })}</span>
              </div>
              <div className="flex flex-wrap gap-x-4 text-muted-foreground">
                {l.phone && <a className="hover:text-foreground" href={`https://wa.me/${l.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">{l.phone}</a>}
                {l.email && <a className="hover:text-foreground" href={`mailto:${l.email}`}>{l.email}</a>}
              </div>
              {l.message && <p className="whitespace-pre-wrap break-words">{l.message}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
