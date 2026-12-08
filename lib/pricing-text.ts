import { LIMITS_PER_SEAT, PRESETS, TRIAL_DAYS, YEARLY_DISCOUNT, basketPrice, type AddonKey } from '@/lib/billing-catalog'

// Тексты цен для сайта: опции, готовые наборы, полный список возможностей, блок тарифов на главной, FAQ.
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

export const PRESET_TEXT = {
  start: { ru: ['Старт', 'Один менеджер, все мессенджеры, CRM, AI, документы и Kaspi'], kk: ['Старт', 'Бір менеджер, барлық мессенджер, CRM, AI, құжаттар және Kaspi'], en: ['Start', 'One manager, every messenger, CRM, AI, documents & Kaspi'] },
  sales: { ru: ['Продажи', 'Небольшой отдел: база + рассылки, автоматизации, аналитика'], kk: ['Сатылым', 'Шағын бөлім: база + таратпа, автоматтандыру, аналитика'], en: ['Sales', 'Small team: base + broadcasts, automations, analytics'] },
  team: { ru: ['Команда', 'Отдел продаж с ботами, распределением чатов и журналом'], kk: ['Команда', 'Боттар, чат бөлу және журналы бар сату бөлімі'], en: ['Team', 'Sales team with bots, chat routing & activity log'] },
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
  const baseLine = {
    ru: 'Все мессенджеры, CRM, AI, документы и Kaspi',
    kk: 'Барлық мессенджер, CRM, AI, құжаттар және Kaspi',
    en: 'All messengers, CRM, AI, documents & Kaspi',
  }[locale]

  return PRESETS.map((p) => ({
    key: p.key,
    name: PRESET_TEXT[p.key][locale][0],
    desc: PRESET_TEXT[p.key][locale][1],
    price: money(basketPrice(p.seats, p.addons)),
    rec: p.key === 'sales',
    features: [
      { ru: `${p.seats} ${plural(p.seats, ['сотрудник', 'сотрудника', 'сотрудников'])}`, kk: `${p.seats} орын`, en: `${p.seats} ${p.seats === 1 ? 'seat' : 'seats'}` }[locale],
      baseLine,
      ...p.addons.map((a: AddonKey) => ADDON_TEXT[a][locale][0]),
    ],
  }))
}

export type BaseFeatureGroup = {
  id: 'channels' | 'crm' | 'ai' | 'sales' | 'team'
  title: string
  subtitle: string
  items: string[]
}

const fmtNum = (n: number, locale: SiteLocale) => n.toLocaleString(locale === 'en' ? 'en-US' : 'ru-RU')

// Полный список возможностей базового тарифа (включено в каждое оплаченное место).
export function baseFeatureGroups(locale: SiteLocale): BaseFeatureGroup[] {
  const contacts = fmtNum(LIMITS_PER_SEAT.contacts, locale)
  const deals = fmtNum(LIMITS_PER_SEAT.openDeals, locale)
  const fields = fmtNum(LIMITS_PER_SEAT.customFields, locale)

  if (locale === 'kk') {
    return [
      {
        id: 'channels',
        title: 'Каналдар және бірыңғай инбокс',
        subtitle: 'Барлық мессенджерлер бір команда терезесінде',
        items: [
          'Ресми WhatsApp Business API (Meta Embedded Signup, Tech Provider мәртебесі, нөмірді автотіркеу)',
          'WhatsApp Coexistence режимі — телефондағы WhatsApp Business қолданбасымен қатар жұмыс істеу',
          'Бір компанияға бірнеше WhatsApp нөмірін қосу',
          'Instagram Direct (Business / Creator аккаунттары: мәтін, фото, видео, PDF)',
          'Telegram-бот (@BotFather арқылы) және Telegram для бизнеса арқылы жеке аккаунт',
          'Чат мәртебелері («Жұмыста», «Клиентті күтуде», «Кідірісте», «Жабық», «Мұрағат») және 7 күн үнсіздіктен кейін автожабу',
          '«Клиент жауап күтіп отыр» SLA-еске салуы (12 минуттан асса менеджерге хабарлама)',
          'Чат қалталары, бекіту (пин), клиенттер мен жұмыс чаттарын бөлу, чаттар мен хабарламалар бойынша іздеу',
          'Фото, видео, құжаттар, дауыстық хабарлама жазу және жіберу, қайта жіберу, дәйексөз, жеткізу/оқу мәртебелері, жабық медиа мұрағат',
          'Meta хабарлама үлгілері (айнымалылар, модерация мәртебесі) және «/» арқылы жылдам жауаптар-дайындамалар',
        ],
      },
      {
        id: 'crm',
        title: 'CRM: мәмілелер, контактілер, тапсырмалар',
        subtitle: 'Бірінші хабарламадан қайталама сатылымға дейін',
        items: [
          'Бірнеше сату воронкасы, drag-and-drop канбан тақтасы және тізімдік/кестелік көрініс',
          'Кіріс хабарламаға мәмілені автоқұру (3 режим: ашық мәміле болмаса / әрқашан / бұрын болмаса)',
          'Мәмілелермен жаппай әрекеттер (кезеңді, жауаптыны ауыстыру, жою)',
          'Мәміле карточкасы: каталог тауарлары мен соманы автоесептеу, ішкі жазбалар, өзгерістер тарихы, тегтер, бас тарту себептері, төлем мен жеткізу',
          'Контакт карточкасы: барлық мәмілелер мен хат алмасу тарихы, сатып алулар саны, тегтер',
          `Мәмілелер мен контактілерге арналған өз өрістері мен өріс топтары (мәтін, сан, күн, тізім) — әр орынға ${fields} өріске дейін`,
          'Чек-парақтары, мерзімдері, орындаушылары және нәтижесі бар тапсырмалар (мәміледе және «Менің тапсырмаларым» тізімінде)',
          '«Бүгін» экраны: жауап күтетіндер, еске салу (2+ күн үнсіз), бүгінгі тапсырмалар, тұрып қалған мәмілелер (7+ күн), расталмаған Kaspi чектері',
          'Кіріктірілген күнделікті еске салулар: төлемді тексеру (>24 сағ), пікір сұрау (жеңістен 2 сағ кейін), қайталама сату (30 күн үнсіздік)',
          `Әр төленген орынға лимит: ${contacts} контакт, ${deals} ашық мәміле, ${fields} пайдаланушы өрісі`,
        ],
      },
      {
        id: 'ai',
        title: 'AI-құралдар және мини-қосымшалар',
        subtitle: 'Компанияңыздың OpenAI API кілтімен, Wabio үстемесіз',
        items: [
          'Чаттағы AI-көмекші: жауап жобасын жазу, хат алмасудың қысқаша түйіні (клиент не қалайды, келесі қадам, тәуекелдер) және дауыстық хабарламаларды мәтінге аудару',
          'AI-сатушы: клиенттерге тәулік бойы, жұмыстан тыс уақытта немесе кесте бойынша өздігінен жауап береді',
          'AI-сатушы каталог бағаларын, дайындамаларды және компания ережелерін қолданады; қатар келген хабарламаларды біріктіреді; «ыстық» клиентті немесе шағымды менеджерге тапсырмамен береді',
          'AI-сатушыға арналған кіріктірілген сынақ чаты, стоп-сөздер және тәуліктік жауап лимиті',
          'Менеджер диалогтарын AI-бағалау: 6 критерий бойынша түнгі және қолмен талдау (сәлемдесу, жылдамдық, қажеттілік, баға, келесі қадам, сыпайылық) + апталық ұсыныстар',
          'AI арқылы CRM баптау: бизнес сипаттамасы бойынша воронка, кезеңдер, өрістер, тегтер және жылдам жауаптарды жинау',
          'AI мини-қосымшалар: сөзбен онлайн-жазылу, сауалнама, калькулятор немесе есеп беттерін жасау, клиентке сілтеме жіберу және өтінімдерді Wabio-да жинау',
        ],
      },
      {
        id: 'sales',
        title: 'Каталог, құжаттар, төлемдер және Kaspi',
        subtitle: 'Чаттан шықпай сату және төлем қабылдау',
        items: [
          'Тауарлар мен қызметтер каталогы (баға, артикул, санат, өлшем бірлігі, фото, уақытша жасыру) — мәмілелерде, құжаттарда және AI жауаптарында қолданылады',
          'WhatsApp профиліндегі каталогпен синхрондау: тауарларды жүктеу, әр тауарға авто-бет, чатқа карточка жіберу, WhatsApp себетінен тапсырыс қабылдау',
          'Чаттан құжаттар жасау: коммерциялық ұсыныс, төлем шоты, шарт және акт (ЖШС/ЖК деректемелері, соманы жазбаша шығару, PDF/басып шығару, Kaspi төлем батырмасы)',
          'ЭЦҚ-сыз чатта құжатқа қол қою: клиенттің нөмірінен жіберілетін бір реттік 6 таңбалы код арқылы растау',
          'Мәміле бойынша төлемдер мен берешек есебі + чаттағы PDF Kaspi чектерін автоматты тану (қайталанудан қорғаныс және менеджер растауы)',
          'Kaspi Магазин интеграциясы: тапсырыстарды мәмілеге автоимпорттау, мәртебелерді синхрондау (берілді/бас тартылды), автоқабылдау және сатып алушыға үлгі хабарлама жіберу',
        ],
      },
      {
        id: 'team',
        title: 'Команда, мобильді қосымша және қауіпсіздік',
        subtitle: 'Кез келген құрылғыдан бақылау және деректерді қорғау',
        items: [
          'Рөлдер мен қолжетімділік құқықтары: Иесі, Әкімші, Команда жетекшісі, Менеджер (менеджер тек өзінің және бөлінбеген чаттарды көреді)',
          'Email және сілтеме арқылы қызметкерлерді шақыру, профильдер, апталық жұмыс кестелері',
          'iOS және Android мобильді қосымшасы: жаңа хабарламалар туралы push-хабарламалар, оқылмаған белгісі, камера және дауыстық жазу',
          'Контактілер мен мәмілелерді импорттау және экспорттау (CSV / Excel)',
          'Нақты уақыттағы хабарламалар орталығы, іске қосу чек-парағы және Wabio қолдауымен кіріктірілген команда чаты',
          '3 тілдегі интерфейс (қазақша, орысша, ағылшынша)',
          'Компания деректерін толық оқшаулау, канал токендері мен OpenAI кілтін шифрлау, аккаунтты өз бетінше жою (14 күн қалпына келтіру мерзімі)',
        ],
      },
    ]
  }

  if (locale === 'en') {
    return [
      {
        id: 'channels',
        title: 'Channels & unified team inbox',
        subtitle: 'Every messenger in one workspace',
        items: [
          'Official WhatsApp Business API (Meta Embedded Signup, Tech Provider status, automatic number registration)',
          'WhatsApp Coexistence mode — keep using the WhatsApp Business mobile app alongside Wabio',
          'Connect multiple WhatsApp numbers to a single company workspace',
          'Instagram Direct (Business & Creator accounts: text, photos, videos, PDFs)',
          'Telegram bot (via @BotFather) and personal Telegram account via Telegram Business',
          'Conversation statuses (In progress, Waiting for client, Paused, Closed, Archived) with auto-close after 7 days of silence',
          'SLA reminder when a customer waits over 12 minutes for a reply',
          'Chat folders, pinned chats, Clients vs. Work chats split, full search across chats and messages',
          'Media & attachments: photos, videos, files, voice message recording & sending, forwarding, replies, delivery/read ticks, private media archive',
          'Meta message templates (custom variables, approval status) and quick-reply snippets via “/”',
        ],
      },
      {
        id: 'crm',
        title: 'CRM: deals, contacts & tasks',
        subtitle: 'From first message to repeat purchase',
        items: [
          'Multiple sales pipelines, drag-and-drop Kanban board, and table/list views with stage field hints',
          'Automatic deal creation on incoming messages (3 modes: if no open deal / always / first time only)',
          'Bulk deal actions (change stage, reassign manager, delete)',
          'Deal card: catalog line items with auto-totals, internal notes, change history, tags, loss reasons, payment & delivery info',
          'Contact card: full deal & conversation history, purchase count, tags',
          `Custom fields & field groups for deals and contacts (text, number, date, select) — up to ${fields} fields per seat`,
          'Tasks with checklists, due dates, assignees, and outcome notes (inside deals and in “My tasks”)',
          '“Today” view: waiting for reply, follow-ups (2+ days silent), tasks due today, stalled deals (7+ days), unconfirmed Kaspi receipts',
          'Built-in daily reminders: check payment (>24h), ask for review (2h after win), repeat sale follow-up (30 days silent)',
          `Per paid seat limits: up to ${contacts} contacts, ${deals} open deals, and ${fields} custom fields`,
        ],
      },
      {
        id: 'ai',
        title: 'AI tools & mini-apps',
        subtitle: 'Powered by your company’s OpenAI API key with zero Wabio markup',
        items: [
          'In-chat AI assistant: reply drafts, conversation summary (intent, current state, next step, risks), and voice-to-text transcription',
          'AI sales agent: replies autonomously 24/7, after hours, or on a custom schedule',
          'Uses your product catalog, snippets, and sales rules; batches consecutive messages; hands off hot leads or complaints to a manager with a task & note',
          'Built-in test chat for the AI agent, stop-words, and daily per-chat reply limits',
          'AI conversation scoring: nightly & on-demand evaluation across 6 criteria (greeting, speed, discovery, pricing, next step, politeness) + weekly team insights',
          'AI CRM setup wizard: generates pipeline stages, deal fields, tags, and quick replies from a plain-text description of your business',
          'AI mini-apps: generate public web pages from text (online booking, forms, calculators, trackers), share links in chat, and collect submissions inside Wabio',
        ],
      },
      {
        id: 'sales',
        title: 'Catalog, documents, payments & Kaspi',
        subtitle: 'Sell, invoice, and collect payments right in chat',
        items: [
          'Product & service catalog (prices, SKUs, categories, units, photos, visibility toggle) synced across deals, documents, and AI replies',
          'WhatsApp profile catalog sync: publish products, auto-generated public product pages, send product cards in chat, receive WhatsApp cart orders',
          'Documents from chat: quotes, invoices, contracts, and acts with company legal details, auto line items, amount in words, print/PDF, and Kaspi pay button',
          'Paperless chat signing: customer confirms a document with a one-time 6-digit code sent from their own chat',
          'Deal payments & balance tracking + automatic recognition of Kaspi PDF receipts sent in chat (duplicate protection & manager confirmation)',
          'Kaspi Store integration: auto-import orders as deals, sync statuses (completed/cancelled), auto-accept orders, and send template messages to buyers',
        ],
      },
      {
        id: 'team',
        title: 'Team, mobile app & security',
        subtitle: 'Control from any device with isolated company data',
        items: [
          'Roles & permissions: Owner, Admin, Team Lead, Manager (managers only see their own and unassigned chats/deals)',
          'Email & link team invitations, employee profiles, and weekly work schedules',
          'Wabio mobile app (iOS & Android) with push notifications, unread badge, camera, and voice recording',
          'Import & export of contacts and deals (CSV / Excel)',
          'Real-time notification center, onboarding checklist, and built-in team support chat with Wabio',
          'Multi-language interface: Russian, Kazakh, and English',
          'Strict multi-tenant data isolation, encrypted channel tokens & OpenAI key, self-service account deletion (14-day recovery window)',
        ],
      },
    ]
  }

  return [
    {
      id: 'channels',
      title: 'Каналы и единый инбокс',
      subtitle: 'Все мессенджеры в одном рабочем окне команды',
      items: [
        'Официальный WhatsApp Business API (Meta Embedded Signup, статус Tech Provider, авторегистрация номера)',
        'Режим WhatsApp Coexistence — работа параллельно с приложением WhatsApp Business на телефоне',
        'Подключение нескольких номеров WhatsApp в одно рабочее пространство',
        'Instagram Direct (Business / Creator аккаунты: текст, фото, видео, PDF)',
        'Telegram-бот (через @BotFather) и личный аккаунт через Telegram для бизнеса',
        'Статусы чатов («В работе», «Ждём клиента», «На паузе», «Закрыт», «В архиве») и автозакрытие через 7 дней тишины',
        'SLA-напоминание «клиент ждёт ответа», если нет ответа больше 12 минут',
        'Папки чатов, закрепление (пины), разделение «Клиенты / Рабочие чаты», поиск по чатам и сообщениям',
        'Фото, видео, файлы, запись и отправка голосовых, пересылка, ответы-цитаты, статусы доставки и прочтения, закрытый архив медиа',
        'Шаблоны сообщений Meta (переменные, статусы модерации) и быстрые ответы-заготовки через «/»',
      ],
    },
    {
      id: 'crm',
      title: 'CRM: сделки, контакты, задачи',
      subtitle: 'От первого обращения до повторной продажи',
      items: [
        'Несколько воронок продаж, канбан-доска с drag-and-drop, списочный/табличный вид и подсказки полей на этапах',
        'Автосоздание сделок при входящем сообщении (3 режима: если нет открытой / всегда / если раньше не было)',
        'Массовые действия со сделками (смена этапа, ответственного, удаление)',
        'Карточка сделки: позиции из каталога и авторасчёт суммы, внутренние заметки, история изменений, теги, причины отказа, оплата и доставка',
        'Карточка контакта: история всех сделок и переписок, счётчик покупок, теги',
        `Свои поля и группы полей для сделок и контактов (текст, число, дата, список) — до ${fields} полей на место`,
        'Задачи с чек-листами, сроками, исполнителями и фиксацией результата (в сделке и в списке «Мои задачи»)',
        'Экран «Сегодня»: ждут ответа, напомнить о себе (2+ дня тишины), задачи на сегодня, застрявшие сделки (7+ дней), чеки Kaspi на проверке',
        'Встроенные ежедневные напоминания: проверить оплату (>24 ч), попросить отзыв (через 2 ч после выигрыша), повторная продажа (через 30 дней тишины)',
        `Лимиты на каждое оплаченное место: до ${contacts} контактов, ${deals} открытых сделок и ${fields} пользовательских полей`,
      ],
    },
    {
      id: 'ai',
      title: 'AI-инструменты и мини-приложения',
      subtitle: 'Работают на OpenAI API-ключе вашей компании без наценки Wabio',
      items: [
        'AI-помощник в чате: генерация черновиков ответа, AI-сводка переписки (запрос, статус, следующий шаг, риски) и расшифровка голосовых в текст',
        'AI-продавец: автономно отвечает клиентам 24/7, только в нерабочее время или по расписанию',
        'Берёт цены из каталога, факты из заготовок и правила компании; объединяет сообщения подряд; передаёт «горячих» клиентов и жалобы менеджеру с задачей и заметкой',
        'Встроенный тестовый чат для проверки AI-продавца, стоп-слова и суточный лимит ответов на чат',
        'AI-оценка диалогов менеджеров: ночной и ручной разбор по 6 критериям (приветствие, скорость, потребность, цена, следующий шаг, вежливость) + советы на неделю',
        'AI-настройка CRM: собирает воронку, этапы, поля сделки, теги и быстрые ответы по описанию бизнеса словами',
        'Мини-приложения на AI: генерация страниц словами (онлайн-запись, анкеты, калькуляторы, учёт) с публичной ссылкой, сохранением заявок в Wabio и отправкой клиенту',
      ],
    },
    {
      id: 'sales',
      title: 'Каталог, документы, оплаты и Kaspi',
      subtitle: 'Продажи, счета и контроль оплат прямо в переписке',
      items: [
        'Каталог товаров и услуг (цены, артикулы, категории, единицы, фото, скрытие позиций) — подставляется в сделки, документы и ответы AI',
        'Каталог в профиле WhatsApp: выгрузка товаров, автосоздание публичных страниц товаров, отправка карточек в чат и приём заказов из корзины',
        'Документы из чата: КП, счета на оплату, договоры и акты с реквизитами ТОО/ИП, автоподстановкой позиций, суммой прописью, PDF/печатью и кнопкой оплаты Kaspi',
        'Подпись документов в чате без ЭЦП — подтверждение одноразовым 6-значным кодом из чата клиента',
        'Учёт оплат и долга по сделке + автоматическое распознавание PDF-чеков Kaspi в чате (защита от дублей и подтверждение менеджером)',
        'Интеграция с Kaspi Магазином: автоимпорт заказов в сделки, синхронизация статусов (выдан/отменён), автопринятие заказов и шаблонное сообщение покупателю',
      ],
    },
    {
      id: 'team',
      title: 'Команда, мобильное приложение и безопасность',
      subtitle: 'Работа с любого устройства и защита данных компании',
      items: [
        'Роли и права доступа: Владелец, Администратор, Руководитель команды, Менеджер (менеджер видит только свои и неразобранные чаты/сделки)',
        'Приглашения сотрудников по email и по ссылке, профили команды, недельные графики работы',
        'Мобильное приложение Wabio (iOS и Android): push-уведомления о новых сообщениях, бейдж непрочитанных, камера и запись голосовых',
        'Импорт и экспорт контактов и сделок (CSV / Excel)',
        'Центр уведомлений в реальном времени, чек-лист запуска и встроенный чат команды с поддержкой Wabio',
        'Интерфейс на 3 языках: русский, казахский, английский',
        'Полная изоляция данных компаний, шифрование токенов каналов и ключа OpenAI, самостоятельное удаление аккаунта (14 дней на отмену)',
      ],
    },
  ]
}

// Подробное описание каждой подключаемой опции (что именно открывает опция в продукте сейчас).
export const ADDON_DETAILS: Record<AddonKey, { ru: string[]; kk: string[]; en: string[] }> = {
  broadcasts: {
    ru: [
      'Массовая отправка одобренных шаблонов WhatsApp по выбранным контактам',
      'Подстановка переменных шаблона перед отправкой',
      'История всех рассылок со статусами доставки и экспорт отчёта',
    ],
    kk: [
      'Таңдалған контактілерге мақұлданған WhatsApp үлгілерін жаппай жіберу',
      'Жіберу алдында үлгі айнымалыларын толтыру',
      'Барлық таратпалар тарихы, жеткізу мәртебелері және есепті экспорттау',
    ],
    en: [
      'Bulk sending of approved WhatsApp templates to selected contacts',
      'Template variable substitution before dispatch',
      'Full broadcast history with delivery statuses and report export',
    ],
  },
  bots: {
    ru: [
      'Визуальный конструктор многошаговых ботов и цепочек диалога',
      'Условия, кнопки, сбор ответов клиента и ветвление сценариев',
      'Плавная передача диалога живому менеджеру в нужный момент',
    ],
    kk: [
      'Көпқадамды боттар мен диалог тізбектерінің визуалды конструкторы',
      'Шарттар, батырмалар, клиент жауаптарын жинау және тармақталу',
      'Қажет сәтте диалогты менеджерге тапсыру',
    ],
    en: [
      'Visual builder for multi-step chatbots and conversation flows',
      'Conditions, buttons, customer input collection, and branching',
      'Seamless handoff to a live manager at any step',
    ],
  },
  automation: {
    ru: [
      'Автоматические правила по событиям: входящее сообщение, смена этапа, тишина клиента, подтверждённая оплата',
      'Автодействия: отправка сообщений/шаблонов, постановка задач, смена этапа, теги, вебхуки',
      'AI-мастер автоматизаций: создавайте правила обычными словами, без ручной сборки',
    ],
    kk: [
      'Оқиғалар бойынша автоматты ережелер: кіріс хабарлама, кезең ауысуы, клиент үнсіздігі, расталған төлем',
      'Автоәрекеттер: хабарлама/үлгі жіберу, тапсырма қою, кезең ауыстыру, тегтер, webhook-тар',
      'Автоматтандыру AI-шебері: ережелерді қарапайым сөзбен құрастыру',
    ],
    en: [
      'Event-based rules: incoming message, stage change, customer silence, confirmed payment',
      'Auto-actions: send messages/templates, create tasks, change stages, add tags, call webhooks',
      'AI automation wizard: describe rules in plain language and apply in one click',
    ],
  },
  analytics: {
    ru: [
      'Скорость первого и среднего ответа по компании и каждому менеджеру',
      'Воронка и конверсия по этапам сделок, выручка и динамика обращений',
      'Нагрузка команды и сравнение эффективности сотрудников',
    ],
    kk: [
      'Компания және әр менеджер бойынша алғашқы және орташа жауап жылдамдығы',
      'Мәміле кезеңдері бойынша воронка мен конверсия, түсім және өтінімдер динамикасы',
      'Команда жүктемесі мен қызметкерлер тиімділігін салыстыру',
    ],
    en: [
      'First and average response speed across the team and per manager',
      'Pipeline conversion by stage, revenue, and conversation volume trends',
      'Team workload and per-manager performance breakdown',
    ],
  },
  distribution: {
    ru: [
      'Автоматическое назначение новых обращений на свободных менеджеров',
      'Жёсткий фильтр по рабочему графику смены — заявки идут тем, кто сейчас работает',
      'Выбор метода: по загруженности (активным чатам) или по процентным квотам (weighted round-robin)',
    ],
    kk: [
      'Жаңа өтінімдерді бос менеджерлерге автоматты түрде бөлу',
      'Ауысым кестесі бойынша сүзгі — өтінімдер тек жұмыстағы қызметкерлерге түседі',
      'Әдіс таңдау: жүктеме бойынша (белсенді чаттар) немесе пайыздық квота бойынша',
    ],
    en: [
      'Automatic assignment of new conversations to managers',
      'Shift schedule filter so leads only route to teammates currently on duty',
      'Routing modes: by active chat workload or weighted percentage quotas',
    ],
  },
  activityLog: {
    ru: [
      'Полный журнал действий сотрудников: кто, что и когда создал, изменил или удалил',
      'Отслеживание изменений в сделках, контактах, задачах и настройках компании',
      'Фильтрация по событиям без технического шума от входящих сообщений',
    ],
    kk: [
      'Қызметкерлер әрекеттерінің толық журналы: кім, нені және қашан құрды, өзгертті немесе жойды',
      'Мәмілелердегі, контактілердегі, тапсырмалардағы және баптаулардағы өзгерістерді бақылау',
      'Кіріс хабарламалардың техникалық шуынсыз оқиғалар бойынша сүзу',
    ],
    en: [
      'Complete employee audit trail: who created, edited, or deleted what and when',
      'Tracks changes across deals, contacts, tasks, and company settings',
      'Clean, readable log filtered from low-level message noise',
    ],
  },
  ads: {
    ru: [
      'Передача событий из воронки (лид, квалификация, покупка) обратно в Meta Conversions API',
      'Оптимизация рекламы Click-to-WhatsApp на реальных покупателей, а не просто на клики',
      'Журнал отправленных событий CAPI, проверка подключения и повторная отправка ошибок',
    ],
    kk: [
      'Воронка оқиғаларын (лид, біліктілік, сатып алу) Meta Conversions API-ге кері жіберу',
      'Click-to-WhatsApp жарнамасын жай басуларға емес, нақты сатып алушыларға оңтайландыру',
      'CAPI жіберу журналы, қосылымды тексеру және қателерді қайта жіберу',
    ],
    en: [
      'Send pipeline events (lead, qualified, purchase) back to Meta Conversions API',
      'Optimize Click-to-WhatsApp ads for real buyers instead of raw clicks',
      'Event delivery log, test connection tool, and one-click retry for failed events',
    ],
  },
  loyalty: {
    ru: [
      'Статусы и уровни клиентов на основе истории покупок',
      'Бонусная механика и учёт повторных обращений',
    ],
    kk: [
      'Сатып алу тарихына негізделген клиент мәртебелері мен деңгейлері',
      'Бонустық механика және қайталама өтінімдер есебі',
    ],
    en: [
      'Customer tiers and loyalty statuses based on purchase history',
      'Bonus mechanics and repeat-customer tracking',
    ],
  },
  support: {
    ru: [
      'Ответы команды Wabio вне общей очереди',
      'Персональная помощь с подключением каналов, воронок и автоматизаций',
    ],
    kk: [
      'Wabio командасынан кезектен тыс жауаптар',
      'Каналдарды, воронкаларды және автоматтандыруды баптауға жеке көмек',
    ],
    en: [
      'Front-of-queue responses from the Wabio team',
      'Hands-on assistance setting up channels, pipelines, and automations',
    ],
  },
  storage: {
    ru: [
      '+10 ГБ в закрытом облачном хранилище для вложений и медиафайлов',
      'Надёжное хранение фото, видео, голосовых, PDF-документов и чеков',
    ],
    kk: [
      'Тіркемелер мен медиафайлдар үшін жабық бұлттық қоймада +10 ГБ',
      'Фото, видео, дауыстық, PDF құжаттар мен чектерді сенімді сақтау',
    ],
    en: [
      '+10 GB of private cloud storage for attachments and media files',
      'Reliable storage for photos, videos, voice notes, PDF documents, and receipts',
    ],
  },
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
