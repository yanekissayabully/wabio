'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { Shell } from '@/components/site'
import { signInPlatform } from './actions'

// Отдельный вход для внутренней команды Wabio (не клиентов CRM). Никакой
// ссылки сюда из клиентского /inbox нет — путь известен только сотрудникам.
export default function TeamLoginPage() {
  const [state, formAction, isPending] = useActionState(signInPlatform, null)

  return (
    <Shell>
      <main className="grid min-h-[calc(100vh-160px)] place-items-center px-5 py-16">
        <div className="w-full max-w-md rounded-[28px] border border-border bg-card p-7 shadow-xl">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-foreground text-background"><ShieldCheck /></div>
            <h1 className="text-3xl font-semibold">Команда Wabio</h1>
            <p className="mt-2 text-sm text-muted-foreground">Внутренний вход для сотрудников платформы.</p>
          </div>
          <form action={formAction} className="flex flex-col gap-4">
            <input name="email" type="email" placeholder="Email" required className="h-12 rounded-xl border border-border bg-background px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30" />
            <input name="password" type="password" placeholder="Пароль" required className="h-12 rounded-xl border border-border bg-background px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30" />
            {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
            <button type="submit" disabled={isPending} className="h-12 rounded-xl bg-foreground font-semibold text-background transition active:scale-[0.98] disabled:opacity-50">
              {isPending ? 'Входим…' : 'Войти'}
            </button>
          </form>
          <div className="mt-5 text-center text-sm text-muted-foreground">
            Есть приглашение? <Link className="font-semibold text-primary" href="/team/signup">Создать аккаунт</Link>
          </div>
        </div>
      </main>
    </Shell>
  )
}
