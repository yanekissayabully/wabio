'use client'

import { useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { useSearchParams } from 'next/navigation'
import { User, Users, Plug, Zap, Megaphone, BarChart3, Database, CreditCard, Sparkles, FileSignature, Bot, Package, ShoppingBag } from 'lucide-react'
import { TeamPanel } from '@/components/team-panel'
import { SchedulePanel } from '@/components/schedule-panel'
import { DistributionSettings } from '@/components/distribution-settings'
import { DealAutoCreatePanel } from '@/components/deal-auto-create-panel'
import { DeleteAccountPanel } from '@/components/delete-account-panel'
import { InstagramPanel } from '@/components/instagram-panel'
import { TelegramPanel } from '@/components/telegram-panel'
import { CapiPanel } from '@/components/capi-panel'
import { WhatsAppAccountsPanel } from '@/components/whatsapp-accounts-panel'
import { TeamProfiles } from '@/components/team-profiles'
import { ImportExportPanel } from '@/components/import-export-panel'
import { AutomationsPanel } from '@/components/automations-panel'
import { FlowsPanel } from '@/components/flows-panel'
import { AnalyticsPanel } from '@/components/analytics-panel'
import { ActivityLogView } from '@/components/activity-log-view'
import { AddonGate, BillingPanel } from '@/components/billing-panel'
import { AiSettingsPanel } from '@/components/ai-settings-panel'
import { AiAgentPanel } from '@/components/ai-agent-panel'
import { CatalogPanel } from '@/components/catalog-panel'
import { WaCatalogPanel } from '@/components/wa-catalog-panel'
import { KaspiShopPanel } from '@/components/kaspi-shop-panel'
import { RequisitesPanel } from '@/components/requisites-panel'
import { AiScoringPanel } from '@/components/ai-scoring-panel'
import { AiAutomationWizard } from '@/components/ai-automation-wizard'
import { LanguageSwitcher } from '@/components/language-switcher'
import { SignOutButton } from '@/components/sign-out-button'
import { useLocale } from '@/lib/i18n/context'

type SectionKey = 'account' | 'team' | 'channels' | 'automation' | 'agent' | 'ai' | 'catalog' | 'kaspi' | 'documents' | 'ads' | 'analytics' | 'billing' | 'data'

type Props = {
  companyName: string
  companyCode: string
  email: string
  isAdmin: boolean
  isOwner: boolean
  canInvite: boolean
  userId: string
  teamMembers: { id: string; name: string | null; email: string }[]
  whatsappAccounts: { id: string; displayPhoneNumber: string; status: string; isCoexistence: boolean }[]
  instagramAccounts: { id: string; username: string | null; status: string }[]
  telegramAccounts: { id: string; username: string | null; status: string }[]
  telegramConnections: { id: string; ownerName: string | null; ownerUsername: string | null; canReply: boolean; isEnabled: boolean; botUsername: string | null }[]
}

// Настройки разбиты на разделы с боковым меню (на телефоне — полоса вкладок сверху),
// вместо одной длинной ленты панелей. Выбранный раздел хранится в адресе (?section=...),
// чтобы возврат из внешних окон (например, подключение Instagram) открывал нужный раздел.
export function SettingsView(p: Props) {
  const { t } = useLocale()
  const params = useSearchParams()

  const sections: { key: SectionKey; label: string; Icon: ComponentType<{ className?: string }>; adminOnly?: boolean; content: ReactNode }[] = [
    {
      key: 'account',
      label: t('settings.section.account'),
      Icon: User,
      content: (
        <>
          {/* Язык и выход — здесь, а не в шапке. */}
          <div className="rounded-[28px] border border-border bg-card p-6">
            <h3 className="font-display text-lg font-semibold">{t('inboxTabs.account')}</h3>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">{t('inboxTabs.interfaceLanguage')}</p>
                <p className="text-xs text-muted-foreground">{t('inboxTabs.savedInBrowser')}</p>
              </div>
              <LanguageSwitcher />
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-4">
              <p className="text-sm font-medium">{p.companyName} · <span className="font-mono">{p.companyCode}</span> · {p.email}</p>
              <SignOutButton />
            </div>
          </div>
          <DeleteAccountPanel email={p.email} />
        </>
      ),
    },
    {
      key: 'team',
      label: t('settings.section.team'),
      Icon: Users,
      content: (
        <>
          <TeamProfiles currentUserId={p.userId} />
          <TeamPanel canInvite={p.canInvite} isOwner={p.isOwner} currentUserId={p.userId} />
          {p.isAdmin && (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-start">
              <SchedulePanel members={p.teamMembers} />
              <DistributionSettings />
            </div>
          )}
        </>
      ),
    },
    {
      key: 'channels',
      label: t('settings.section.channels'),
      Icon: Plug,
      adminOnly: true,
      content: (
        <>
          <WhatsAppAccountsPanel accounts={p.whatsappAccounts} />
          <InstagramPanel accounts={p.instagramAccounts} />
          <TelegramPanel accounts={p.telegramAccounts} connections={p.telegramConnections} />
        </>
      ),
    },
    {
      key: 'automation',
      label: t('settings.section.automation'),
      Icon: Zap,
      adminOnly: true,
      content: (
        <>
          <DealAutoCreatePanel />
          <AddonGate addon="automation"><AiAutomationWizard /><AutomationsPanel /></AddonGate>
          <AddonGate addon="bots"><FlowsPanel /></AddonGate>
        </>
      ),
    },
    { key: 'agent', label: t('settings.section.agent'), Icon: Bot, adminOnly: true, content: <AiAgentPanel /> },
    { key: 'ai', label: t('settings.section.ai'), Icon: Sparkles, adminOnly: true, content: <AiSettingsPanel /> },
    { key: 'catalog', label: t('settings.section.catalog'), Icon: Package, adminOnly: true, content: <CatalogPanel><WaCatalogPanel /></CatalogPanel> },
    { key: 'kaspi', label: t('settings.section.kaspi'), Icon: ShoppingBag, adminOnly: true, content: <KaspiShopPanel /> },
    { key: 'documents', label: t('settings.section.documents'), Icon: FileSignature, adminOnly: true, content: <RequisitesPanel /> },
    { key: 'ads', label: t('settings.section.ads'), Icon: Megaphone, adminOnly: true, content: <AddonGate addon="ads"><CapiPanel /></AddonGate> },
    { key: 'analytics', label: t('settings.section.analytics'), Icon: BarChart3, adminOnly: true, content: <><AddonGate addon="analytics"><AnalyticsPanel /></AddonGate><AiScoringPanel /></> },
    { key: 'billing', label: t('settings.section.billing'), Icon: CreditCard, adminOnly: true, content: <BillingPanel /> },
    {
      key: 'data',
      label: t('settings.section.data'),
      Icon: Database,
      adminOnly: true,
      content: (
        <>
          <ImportExportPanel />
          <AddonGate addon="activityLog"><ActivityLogView scope="company" /></AddonGate>
        </>
      ),
    },
  ]

  const visible = sections.filter((s) => p.isAdmin || !s.adminOnly)
  const requested = params.get('section')
  const [active, setActive] = useState<SectionKey>(visible.some((s) => s.key === requested) ? (requested as SectionKey) : 'account')
  const current = visible.find((s) => s.key === active) ?? visible[0]
  // Раздел сменили через адрес (ссылка из другой панели, «Назад») — подсвечиваем и открываем его, а не прежний.
  useEffect(() => {
    if (requested && visible.some((s) => s.key === requested)) setActive(requested as SectionKey)
  }, [requested]) // eslint-disable-line react-hooks/exhaustive-deps

  function select(key: SectionKey) {
    setActive(key)
    // Обновляем адрес без перезагрузки страницы (серверные данные инбокса не перечитываем).
    try {
      const url = new URL(window.location.href)
      url.searchParams.set('tab', 'settings')
      url.searchParams.set('section', key)
      window.history.replaceState(null, '', url)
    } catch {
      // адрес не критичен
    }
  }

  return (
    <div className="p-5 md:p-10">
      <div className="mx-auto max-w-5xl xl:max-w-6xl 2xl:max-w-[1440px] lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-8">
        <nav className="-mx-5 mb-5 flex gap-2 overflow-x-auto px-5 pb-1 lg:sticky lg:top-0 lg:mx-0 lg:mb-0 lg:flex-col lg:self-start lg:overflow-visible lg:px-0" aria-label={t('settings.nav')}>
          {visible.map(({ key, label, Icon }) => (
            <button
              key={key}
              onClick={() => select(key)}
              className={`flex shrink-0 items-center gap-2.5 rounded-full px-4 py-2 text-sm font-semibold transition lg:rounded-xl lg:py-2.5 ${
                current.key === key ? 'bg-ink text-ink-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <Icon className="size-4 shrink-0" />
              <span className="whitespace-nowrap">{label}</span>
            </button>
          ))}
        </nav>
        <div className="flex min-w-0 flex-col gap-6">{current.content}</div>
      </div>
    </div>
  )
}
