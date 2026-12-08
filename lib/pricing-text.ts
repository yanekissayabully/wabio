import { PRESETS, TRIAL_DAYS, YEARLY_DISCOUNT, basketPrice, type AddonKey } from '@/lib/billing-catalog'

// Тексты цен для сайта: опции, базовые функции, готовые наборы, блок тарифов на главной, FAQ.
// Числа — только из lib/billing-catalog.ts.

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

// Все функции, уже включённые в базовый тариф (в каждое оплаченное место) — в том же формате, что и опции.
export const BASE_FEATURES: { ru: [string, string]; kk: [string, string]; en: [string, string] }[] = [
  {
    ru: ['WhatsApp Business API', 'Официальное подключение, несколько номеров и Coexistence'],
    kk: ['WhatsApp Business API', 'Ресми қосылу, бірнеше нөмір және Coexistence'],
    en: ['WhatsApp Business API', 'Official API, multiple numbers and Coexistence'],
  },
  {
    ru: ['Instagram Direct', 'Переписка, фото, видео и PDF из Instagram в общем окне'],
    kk: ['Instagram Direct', 'Instagram хаттары, фото, видео және PDF бір терезеде'],
    en: ['Instagram Direct', 'Instagram messages, photos, videos and PDFs in one inbox'],
  },
  {
    ru: ['Telegram-бот и Telegram Business', 'Сообщения от бота и с личного аккаунта в одном окне'],
    kk: ['Telegram-бот және Telegram Business', 'Бот пен жеке аккаунт хабарламалары бір терезеде'],
    en: ['Telegram bot & Business', 'Bot and personal Telegram Business chats in one inbox'],
  },
  {
    ru: ['Единый инбокс команды', 'Статусы чатов, папки, пины, поиск и SLA-напоминания'],
    kk: ['Бірыңғай команда инбоксы', 'Чат мәртебелері, қалталар, пиндер, іздеу және SLA'],
    en: ['Unified team inbox', 'Chat statuses, folders, pins, search and SLA alerts'],
  },
  {
    ru: ['Медиа и голосовые', 'Фото, видео, файлы, запись голосовых, пересылка и архив'],
    kk: ['Медиа және дауыстық', 'Фото, видео, файлдар, дауыстық жазу, қайта жіберу және мұрағат'],
    en: ['Media and voice notes', 'Photos, videos, files, voice recording, forwarding and archive'],
  },
  {
    ru: ['Шаблоны и быстрые ответы', 'Шаблоны Meta с переменными и заготовки через «/»'],
    kk: ['Үлгілер мен жылдам жауаптар', 'Айнымалылары бар Meta үлгілері және «/» дайындамалары'],
    en: ['Templates & quick replies', 'Meta templates with variables and “/” snippets'],
  },
  {
    ru: ['Воронки и сделки', 'Несколько воронок, канбан, список и автосоздание сделок'],
    kk: ['Воронкалар мен мәмілелер', 'Бірнеше воронка, канбан, тізім және автоқұру'],
    en: ['Pipelines and deals', 'Multiple pipelines, Kanban, list view and auto-created deals'],
  },
  {
    ru: ['Контакты и свои поля', 'Карточка клиента, теги, заметки и до 50 полей на место'],
    kk: ['Контактілер мен өз өрістері', 'Клиент карточкасы, тегтер, жазбалар және 50 өріске дейін'],
    en: ['Contacts & custom fields', 'Client profiles, tags, notes and up to 50 fields per seat'],
  },
  {
    ru: ['Задачи и экран «Сегодня»', 'Чек-листы, сроки, кто ждёт ответа и напоминания'],
    kk: ['Тапсырмалар мен «Бүгін»', 'Чек-парақтар, мерзімдер, жауап күтетіндер және еске салулар'],
    en: ['Tasks & “Today” view', 'Checklists, due dates, waiting replies and daily reminders'],
  },
  {
    ru: ['AI-помощник в чате', 'Черновики ответов, сводка переписки и расшифровка голосовых'],
    kk: ['Чаттағы AI-көмекші', 'Жауап жобасы, диалог түйіні және дауыстықты мәтінге аудару'],
    en: ['In-chat AI assistant', 'Reply drafts, chat summaries and voice transcription'],
  },
  {
    ru: ['AI-продавец 24/7', 'Сам отвечает по каталогу и правилам, передаёт менеджеру'],
    kk: ['AI-сатушы 24/7', 'Каталог пен ереже бойынша жауап беріп, менеджерге береді'],
    en: ['24/7 AI sales agent', 'Replies using catalog & rules, hands off hot leads to managers'],
  },
  {
    ru: ['AI-оценка диалогов', 'Разбор переписок менеджеров по 6 критериям и советы'],
    kk: ['Диалогтарды AI-бағалау', 'Менеджер хаттарын 6 критерий бойынша талдау және кеңестер'],
    en: ['AI conversation scoring', 'Evaluates manager chats across 6 criteria with weekly tips'],
  },
  {
    ru: ['AI-настройка CRM', 'Собирает воронку, поля, теги и ответы по описанию бизнеса'],
    kk: ['AI арқылы CRM баптау', 'Бизнес сипаттамасы бойынша воронка, өріс пен тег жинайды'],
    en: ['AI CRM setup', 'Generates pipeline, fields, tags and replies from text'],
  },
  {
    ru: ['Мини-приложения на AI', 'Онлайн-запись, анкеты и калькуляторы словами с ссылкой'],
    kk: ['AI мини-қосымшалар', 'Сөзбен онлайн-жазылу, сауалнама және калькулятор жасау'],
    en: ['AI mini-apps', 'Create booking pages, forms and calculators from plain text'],
  },
  {
    ru: ['Каталог товаров и услуг', 'Единый прайс для сделок, документов и ответов AI'],
    kk: ['Тауарлар мен қызметтер каталогы', 'Мәмілелер, құжаттар және AI үшін бірыңғай прайс'],
    en: ['Product & service catalog', 'Unified price list for deals, documents and AI replies'],
  },
  {
    ru: ['Каталог в профиле WhatsApp', 'Выгрузка товаров, карточки в чат и заказы из корзины'],
    kk: ['WhatsApp профиліндегі каталог', 'Тауар жүктеу, чатқа карточка және себеттен тапсырыстар'],
    en: ['WhatsApp profile catalog', 'Sync products, send cards in chat and receive cart orders'],
  },
  {
    ru: ['Документы и подпись в чате', 'КП, счета, договоры и акты с подписью 6-значным кодом'],
    kk: ['Құжаттар және чатта қол қою', 'КҰ, шот, шарт және акт, 6 таңбалы кодпен растау'],
    en: ['Documents & chat signing', 'Quotes, invoices, contracts and acts signed via 6-digit code'],
  },
  {
    ru: ['Оплаты и чеки Kaspi', 'Учёт оплат и долгов, распознавание PDF-чеков Kaspi'],
    kk: ['Төлемдер мен Kaspi чектері', 'Төлем мен берешек есебі, PDF Kaspi чектерін тану'],
    en: ['Payments & Kaspi receipts', 'Track payments and balances, auto-detect Kaspi PDF receipts'],
  },
  {
    ru: ['Kaspi Магазин', 'Заказы из Kaspi сразу в сделки, синхронизация статусов'],
    kk: ['Kaspi Магазин', 'Kaspi тапсырыстары бірден мәмілеге, мәртебе синхрондау'],
    en: ['Kaspi Store', 'Import Kaspi orders into deals with automatic status sync'],
  },
  {
    ru: ['Мобильное приложение', 'iOS и Android с push-уведомлениями, камерой и голосовыми'],
    kk: ['Мобильді қосымша', 'Push-хабарлама, камера және дауыстық жазуы бар iOS/Android'],
    en: ['Mobile app', 'iOS and Android app with push notifications, camera and voice'],
  },
  {
    ru: ['Команда и права доступа', 'Роли, приглашения по email и недельные графики работы'],
    kk: ['Команда және құқықтар', 'Рөлдер, email шақырулар және апталық жұмыс кестелері'],
    en: ['Team & permissions', 'Roles, email invites and weekly shift schedules'],
  },
  {
    ru: ['Импорт, экспорт и защита', 'CSV/Excel, 3 языка, шифрование токенов и чат поддержки'],
    kk: ['Импорт, экспорт және қорғаныс', 'CSV/Excel, 3 тіл, токен шифрлау және қолдау чаты'],
    en: ['Import, export & security', 'CSV/Excel, 3 languages, encrypted tokens and support chat'],
  },
]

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
