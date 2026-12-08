'use client'

import { useEffect, useState } from 'react'
import { UserPlus } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'

type Member = { id: string; email: string; name: string | null; role: string }
type PendingInvite = { id: string; email: string; role: string; token: string }

function roleLabels(t: (key: string) => string): Record<string, string> {
  return {
    OWNER: t('team.roleOwner'),
    ADMIN: t('team.roleAdmin'),
    ACCOUNTANT: t('platformTeam.roleAccountant'),
    DEVELOPER: t('platformTeam.roleDeveloper'),
    SUPPORT: t('platformTeam.roleSupport'),
  }
}

// Панель управления внутренней командой Wabio — отдельно от клиентской
// CRM-команды (TeamPanel). Видна только на /admin, только членам PlatformUser.
export function PlatformTeamPanel({ canInvite }: { canInvite: boolean }) {
  const { t, tr } = useLocale()
  const ROLE_LABELS = roleLabels(t)
  const [members, setMembers] = useState<Member[]>([])
  const [pending, setPending] = useState<PendingInvite[]>([])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('SUPPORT')
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState('')
  const [lastLink, setLastLink] = useState('')
  const [inviteSentTo, setInviteSentTo] = useState('')

  async function load() {
    const res = await fetch('/api/platform-team')
    if (res.ok) {
      const data = await res.json()
      setMembers(data.users)
      setPending(data.invites)
    }
  }

  useEffect(() => { load() }, [])

  async function invite() {
    if (!email.trim()) return
    setSending(true)
    setMessage('')
    setLastLink('')
    setInviteSentTo('')
    try {
      const res = await fetch('/api/platform-team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, role }),
      })
      const json = await res.json()
      if (!res.ok || !json.ok) {
        setMessage(tr(json.message || json.error) || t('team.inviteFailed'))
        return
      }
      if (json.emailSent) {
        setInviteSentTo(email)
      } else {
        setLastLink(json.inviteLink)
      }
      setEmail('')
      load()
    } catch {
      setMessage(t('inbox.networkError'))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <h3 className="font-display text-lg font-semibold">{t('platformTeam.title')}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{t('platformTeam.desc')}</p>
      <div className="mt-4 flex flex-col gap-2">
        {members.map((m) => (
          <div key={m.id} className="flex items-center justify-between gap-2 rounded-xl border border-border px-4 py-2.5 text-sm">
            <div className="min-w-0">
              <p className="truncate font-medium">{m.name || m.email}</p>
              <p className="truncate text-xs text-muted-foreground">{m.email}</p>
            </div>
            <span className="shrink-0 rounded-full bg-foreground/10 px-2.5 py-1 text-xs font-semibold">{ROLE_LABELS[m.role] ?? m.role}</span>
          </div>
        ))}
        {pending.map((i) => (
          <div key={i.id} className="flex items-center justify-between rounded-xl border border-dashed border-border px-4 py-2.5 text-sm text-muted-foreground">
            <p>{i.email} <span className="text-xs">({ROLE_LABELS[i.role] ?? i.role})</span></p>
            <span className="text-xs">{t('team.inviteSent')}</span>
          </div>
        ))}
      </div>

      {canInvite && (
        <div className="mt-5 border-t border-border pt-5">
          <div className="flex gap-2">
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && invite()}
              placeholder={t('platformTeam.emailPlaceholder')}
              className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-background px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="h-11 rounded-xl border border-border bg-background px-2 text-sm outline-none focus:border-primary"
            >
              {Object.entries(ROLE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
            <button onClick={invite} disabled={sending || !email.trim()} className="grid size-11 shrink-0 place-items-center rounded-xl bg-foreground text-background transition active:scale-[0.95] disabled:opacity-50">
              <UserPlus className="size-4" />
            </button>
          </div>
          {message && <p className="mt-2 text-xs text-red-600">{message}</p>}
          {inviteSentTo && <p className="mt-2 text-xs text-primary">{t('team.inviteEmailSent', { email: inviteSentTo })}</p>}
          {lastLink && (
            <div className="mt-3 rounded-xl bg-muted p-3 text-xs">
              <p className="mb-1 text-muted-foreground">{t('team.emailFailedManual')}</p>
              <p className="break-all font-mono text-foreground">{lastLink}</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
