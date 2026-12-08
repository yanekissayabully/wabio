import { PRESETS, TRIAL_DAYS, YEARLY_DISCOUNT, basketPrice, type AddonKey } from '@/lib/billing-catalog'

// Тексты цен для сайта: опции, готовые наборы, блок тарифов на главной, FAQ. Числа — только из lib/billing-catalog.ts.

export const ADDON_TEXT: Record<AddonKey, { ru: [string, string]; kk: [string, string]; en: [string, string] }> = {
  broadcasts: { ru: ['Рассылки', 'Массовые сообщения по базе клиентов'], kk: ['Таратпалар', 'Клиенттер базасына жаппай хабарламалар'], en: ['Broadcasts', 'Bulk messages to your customer base'] },
  bots: { ru: ['Боты и цепочки', 'Автоответы и сценарии диалога'], kk: ['Боттар мен тізбектер', 'Автожауаптар мен диалог сценарийлері'], en: ['Bots and flows', 'Auto-replies and chat scenarios'] },
  automation: { ru: ['Автоматизации', 'Напоминания, смена этапов, задачи сами'], kk: ['Автоматтандыру', 'Еске салулар, кезеңдер мен тапсырмалар өздігінен'], en: ['Automations', 'Reminders, stage changes and tasks on autopilot'] },
  analytics: { ru: ['Аналитика', 'Скорость ответа, конверсия, нагрузка команды'], kk: ['Аналитика', 'Жауап жылдамдығы, конверсия, команда жүктемесі'], en: ['Analytics', 'Response speed, conversion, team workload'] },
  distribution: { ru: ['Распределение чатов', 'Новые чаты автоматически по менеджерам'], kk: ['Чаттарды бөлу', 'Жаңа чаттар менеджерлерге автоматты түрде'], en: ['Chat routing', 'New chats assigned to managers automatically'] },
  activityLog: { ru: ['Журнал действий', 'Кто, что и когда изменил'], kk: ['Әрекеттер журналы', 'Кім, нені және қашан өзгертті'], en: ['Activity log', 'Who changed what, and when'] },
  ads: { ru: ['Meta Ads (CAPI)', 'Продажи из чатов обратно в рекламу Meta'], kk: ['Meta Ads (CAPI)', 'Чаттағы сатылымдар Meta жарнамасына'], en: ['Meta Ads (CAPI)', 'Sales from chats sent back to Meta ads'] },
  loyalty: { ru: ['Лояльность', 'Бонусы и статусы клиентов'], kk: ['Адалдық', 'Клиенттердің бонустары мен мәртебелері'], en: ['Loyalty', 'Customer bonuses and tiers'] },
  support: { ru: ['Приоритетная поддержка', 'Ответ вне очереди и помощь с настройкой'], kk: ['Басым қолдау', 'Кезексіз жауап және баптауға көмек'], en: ['Priority support', 'Front-of-queue answers and setup help'] },
  storage: { ru: ['+10 ГБ файлов', 'Дополнительное место под вложения'], kk: ['+10 ГБ файл', 'Тіркемелерге қосымша орын'], en: ['+10 GB of files', 'Extra space for attachments'] },
}

export const PRESET_TEXT = {
  start: { ru: ['Старт', 'Один менеджер, все мессенджеры в одном окне'], kk: ['Старт', 'Бір менеджер, барлық мессенджер бір терезеде'], en: ['Start', 'One manager, every messenger in one inbox'] },
  sales: { ru: ['Продажи', 'Небольшой отдел: рассылки, автоматизации, аналитика'], kk: ['Сатылым', 'Шағын бөлім: таратпа, автоматтандыру, аналитика'], en: ['Sales', 'A small team: broadcasts, automations, analytics'] },
  team: { ru: ['Команда', 'Отдел продаж с ботами и распределением чатов'], kk: ['Команда', 'Боттар мен чат бөлуі бар сату бөлімі'], en: ['Team', 'A sales team with bots and chat routing'] },
} as const

export function plural(n: number, forms: [string, string, string]) {
  const a = Math.abs(n) % 100
  const b = a % 10
  if (a > 10 && a < 20) return forms[2]
  if (b > 1 && b < 5) return forms[1]
  if (b === 1) return forms[0]
  return forms[2]
}

export const money = (n: number) => `${Math.round(n).toLocaleString('ru-RU').replace(/,/g, ' ')} ₸`

// Блок «Тарифы» на главной: те же готовые наборы, что в калькуляторе.
export type SiteLocale = 'ru' | 'kk' | 'en'

export function homeTiers(locale: SiteLocale) {
  return PRESETS.map((p) => ({
    key: p.key,
    name: PRESET_TEXT[p.key][locale][0],
    desc: PRESET_TEXT[p.key][locale][1],
    price: money(basketPrice(p.seats, p.addons)),
    rec: p.key === 'sales',
    features: [
      { ru: `${p.seats} ${plural(p.seats, ['сотрудник', 'сотрудника', 'сотрудников'])}`, kk: `${p.seats} орын`, en: `${p.seats} ${p.seats === 1 ? 'seat' : 'seats'}` }[locale],
      ...(p.addons.length ? p.addons.slice(0, 3).map((a: AddonKey) => ADDON_TEXT[a][locale][0]) : [{ ru: 'Все мессенджеры в одном окне', kk: 'Барлық мессенджерлер бір терезеде', en: 'Every messenger in one inbox' }[locale], 'CRM']),
    ],
  }))
}

// Вопросы и ответы под калькулятором на /pricing (и в разметке FAQ для поисковиков). Числа — из каталога цен.
const pct = Math.round(YEARLY_DISCOUNT * 100)
const days = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 'день' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'дня' : 'дней')

export const PRICING_FAQ: Record<SiteLocale, [string, string][]> = {
  ru: [
    ['Есть ли бесплатный период?', `Да, ${TRIAL_DAYS} ${days(TRIAL_DAYS)} полного доступа ко всем опциям. Карта не нужна.`],
    ['Как оплатить?', `По счёту. После пробного периода напишите нам — выставим счёт на нужное число сотрудников и опций. Можно платить помесячно или сразу за год со скидкой ${pct}%.`],
    ['Можно ли менять число сотрудников и опции?', 'Да, в любой момент: добавить сотрудника, подключить или отключить опцию. Напишите в поддержку — пересчитаем счёт.'],
    ['Что Meta берёт отдельно?', 'Отвечать клиентам, которые написали вам сами, — бесплатно. Шаблонные сообщения (рассылки, первое сообщение клиенту) Meta тарифицирует по своему прайсу, эти деньги идут Meta, не нам.'],
  ],
  kk: [
    ['Тегін кезең бар ма?', `Иә, барлық опцияларға ${TRIAL_DAYS} күн толық қолжетімділік. Карта қажет емес.`],
    ['Қалай төлеймін?', `Шот бойынша. Тегін кезеңнен кейін бізге жазыңыз — қажетті қызметкерлер мен опциялар санына шот жібереміз. Ай сайын немесе бірден бір жылға ${pct}% жеңілдікпен төлеуге болады.`],
    ['Қызметкерлер мен опцияларды өзгертуге бола ма?', 'Иә, кез келген уақытта: қызметкер қосу, опцияны қосу немесе өшіру. Қолдауға жазыңыз — шотты қайта есептейміз.'],
    ['Meta бөлек не алады?', 'Өзі жазған клиенттерге жауап беру — тегін. Шаблон хабарламаларды (таратпалар, клиентке алғашқы хабарлама) Meta өз прайсы бойынша есептейді, бұл ақша бізге емес, Meta-ға түседі.'],
  ],
  en: [
    ['Is there a free trial?', `Yes — ${TRIAL_DAYS} days of full access to every add-on. No card required.`],
    ['How do I pay?', `By invoice. After the trial, message us and we will invoice your company for the seats and add-ons you need. Pay monthly, or yearly with a ${pct}% discount.`],
    ['Can I change seats and add-ons?', 'Yes, any time: add a teammate, switch an add-on on or off. Message support and we will adjust the invoice.'],
    ['What does Meta charge separately?', 'Replying to customers who messaged you first is free. Template messages (broadcasts, the first message to a customer) are billed by Meta at its own rates — that money goes to Meta, not to us.'],
  ],
}
