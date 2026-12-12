'use client'

import { useEffect, useState } from 'react'
import { UserPlus } from 'lucide-react'
import { useLocale } from '@/lib/i18n/context'
import { INTL_LOCALE } from '@/lib/i18n/translations'

type Member = { id: string; email: string; name: string | null; role: string; isTeamLead: boolean }
type PendingInvite = { id: string; email: string; role: string; token: string }
type SessionInfo = { email: string; ipAddress: string | null; userAgent: string | null; lastSeenAt: string }

function roleLabels(t: (key: string) => string): Record<string, string> {
  return { OWNER: t('team.roleOwner'), ADMIN: t('team.roleAdmin'), AGENT: t('team.roleAgent') }
}

// canInvite — OWNER или ADMIN: может приглашать и менять роли остальных.
// isOwner — только OWNER: может назначать/снимать роль "Владелец".
export function TeamPanel({ canInvite, isOwner, currentUserId }: { canInvite: boolean; isOwner?: boolean; currentUserId?: string }) {
  const { t, tr, locale } = useLocale()
  const roleLabel = roleLabels(t)
  const [members, setMembers] = useState<Member[]>([])
  const [pending, setPending] = useState<PendingInvite[]>([])
  const [sessions, setSessions] = useState<Record<string, SessionInfo>>({})
  const [email, setEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<'AGENT' | 'ADMIN' | 'OWNER'>('AGENT')
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState('')
  const [lastLink, setLastLink] = useState('')
  const [inviteSentTo, setInviteSentTo] = useState('')

  async function load() {
    const res = await fetch('/api/team')
    if (res.ok) {
      const data = await res.json()
      setMembers(data.users)
      setPending(data.invites)
    }
  }

  useEffect(() => { load() }, [])

  // IP/устройство последнего входа — только для тех, кто вообще видит эту
  // возможность менять роли (владелец/админ); рядовым видеть чужие IP незачем.
  useEffect(() => {
    if (!canInvite) return
    fetch('/api/team/sessions').then(async (res) => {
      if (!res.ok) return
      const data = await res.json()
      const map: Record<string, SessionInfo> = {}
      for (const s of data.sessions) map[s.email] = s
      setSessions(map)
    })
  }, [canInvite])

  async function invite() {
    if (!email.trim()) return
    setSending(true)
    setMessage('')
    setLastLink('')
    setInviteSentTo('')
    try {
      const res = await fetch('/api/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, role: inviteRole }),
      })
      const json = await res.json()
      if (!res.ok || !json.ok) {
        setMessage(tr(json.message || json.error) || t('team.inviteFailed'))
        return
      }
      if (json.emailSent) {
        setMessage('')
        setLastLink('')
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

  async function changeRole(userId: string, role: string) {
    setMembers((prev) => prev.map((m) => (m.id === userId ? { ...m, role } : m)))
    const res = await fetch(`/api/team/${userId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role }) })
    if (!res.ok) {
      const json = await res.json().catch(() => null)
      setMessage(tr(json?.message) || t('team.roleChangeFailed'))
    }
    load()
  }

  async function toggleTeamLead(userId: string, isTeamLead: boolean) {
    setMembers((prev) => prev.map((m) => (m.id === userId ? { ...m, isTeamLead } : m)))
    await fetch(`/api/team/${userId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isTeamLead }) })
    load()
  }

  return (
    <div className="rounded-[28px] border border-border bg-card p-6">
      <h3 className="font-display text-lg font-semibold">{t('team.title')}</h3>
      <div className="mt-4 flex flex-col gap-2">
        {members.map((m) => {
          const canEditThis = canInvite && m.id !== currentUserId && (m.role !== 'OWNER' || isOwner)
          return (
            <div key={m.id} className="flex items-center justify-between gap-2 rounded-xl border border-border px-4 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium">{m.name || m.email}{m.id === currentUserId && <span className="ml-1.5 text-xs font-normal text-muted-foreground">({t('team.you')})</span>}</p>
                <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                {canInvite && sessions[m.email] && (
                  <p className="truncate text-[11px] text-muted-foreground/70" title={[sessions[m.email].ipAddress, sessions[m.email].userAgent].filter(Boolean).join(' · ')}>
                    {t('team.lastSeenFrom', { ip: new Date(sessions[m.email].lastSeenAt).toLocaleString(INTL_LOCALE[locale], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) })}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {canEditThis && m.role !== 'OWNER' && (
                  <label className="flex items-center gap-1.5 text-xs text-muted-foreground" title={t('team.teamLeadHint')}>
                    <input type="checkbox" checked={m.isTeamLead} onChange={(e) => toggleTeamLead(m.id, e.target.checked)} />
                    {t('team.teamLead')}
                  </label>
                )}
                {!canEditThis && m.isTeamLead && (
                  <span className="rounded-full bg-muted px-2 py-1 text-[10px] font-semibold text-muted-foreground">{t('team.teamLead')}</span>
                )}
                {canEditThis ? (
                  <select
                    value={m.role}
                    onChange={(e) => changeRole(m.id, e.target.value)}
                    className="h-8 shrink-0 rounded-full border border-primary/30 bg-primary/10 px-2.5 text-xs font-semibold text-primary outline-none"
                  >
                    <option value="AGENT">{t('team.roleAgent')}</option>
                    <option value="ADMIN">{t('team.roleAdmin')}</option>
                    {isOwner && <option value="OWNER">{t('team.roleOwner')}</option>}
                  </select>
                ) : (
                  <span className="rounded-full bg-primary/15 px-2.5 py-1 text-xs font-semibold text-primary">{roleLabel[m.role] ?? m.role}</span>
                )}
              </div>
            </div>
          )
        })}
        {pending.map((i) => (
          <div key={i.id} className="flex items-center justify-between rounded-xl border border-dashed border-border px-4 py-2.5 text-sm text-muted-foreground">
            <p>{i.email}</p>
            <span className="text-xs">{t('team.inviteSent')} · {roleLabel[i.role] ?? i.role}</span>
          </div>
        ))}
      </div>

      {canInvite && (
        <div className="mt-5 border-t border-border pt-5">
          <div className="flex flex-wrap gap-2">
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && invite()}
              placeholder={t('team.emailPlaceholder')}
              className="h-11 min-w-[200px] flex-1 rounded-xl border border-border bg-background px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as typeof inviteRole)}
              className="h-11 rounded-xl border border-border bg-background px-2 text-sm outline-none focus:border-primary"
            >
              <option value="AGENT">{t('team.roleAgent')}</option>
              <option value="ADMIN">{t('team.roleAdmin')}</option>
              {isOwner && <option value="OWNER">{t('team.roleOwner')}</option>}
            </select>
            <button onClick={invite} disabled={sending || !email.trim()} className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition active:scale-[0.95] disabled:opacity-50">
              <UserPlus className="size-4" />{tr("Пригласить")}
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
