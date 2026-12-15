import { BASE_PRICE, BASE_STORAGE_GB, EXTRA_SEAT_PRICE, ITEMS, ITEM_KEYS, PRESETS, SETUP_PRICE, TRIAL_DAYS, YEARLY_DISCOUNT, basketPrice, selectedKeys, type ItemKey } from '@/lib/billing-catalog'

// Тексты цен для сайта: агенты и каналы, состав базы, примеры сборки, блок тарифов на главной, FAQ.
// Числа — только из lib/billing-catalog.ts. Описания — только то, что продукт действительно делает.

type Pair = [string, string]
type Text3 = { ru: Pair; kk: Pair; en: Pair }

export const ITEM_TEXT: Record<ItemKey, Text3> = {
  seller: {
    ru: ['Продавец', 'AI сам ведёт покупателя 24/7: отвечает на вопросы, подбирает товар из каталога, собирает заказ. Сложное передаёт менеджеру.'],
    kk: ['Сатушы', 'AI сатып алушыны тәулік бойы өзі жүргізеді: сұраққа жауап береді, каталогтан тауар таңдайды, тапсырыс жинайды. Күрделісін менеджерге береді.'],
    en: ['Sales agent', 'AI handles the buyer 24/7: answers questions, picks items from your catalog and collects the order. Hands complex cases to a manager.'],
  },
  repeat: {
    ru: ['Агент повторных продаж', 'Рассылки по сегментам базы и сообщения клиентам, которые замолчали. Размер базы не ограничен, сообщения Meta оплачиваются отдельно.'],
    kk: ['Қайта сату агенті', 'База сегменттері бойынша таратпалар және үндемей қалған клиенттерге хабарламалар. База көлемі шектелмейді, Meta хабарламалары бөлек төленеді.'],
    en: ['Repeat sales agent', 'Broadcasts to segments of your base and messages to customers who went quiet. No limit on base size; Meta messages are paid separately.'],
  },
  assistant: {
    ru: ['Ассистент менеджера', 'AI подсказывает готовый ответ и коротко пересказывает длинную переписку. До 1 000 подсказок в месяц.'],
    kk: ['Менеджер ассистенті', 'AI дайын жауап ұсынады және ұзақ хат алмасуды қысқаша баяндайды. Айына 1 000 кеңеске дейін.'],
    en: ['Manager’s assistant', 'AI drafts replies and sums up long chats. Up to 1,000 suggestions a month.'],
  },
  cashier: {
    ru: ['Кассир', 'Проверяет PDF-чек Kaspi от клиента: сумму, получателя и повторы. Сам отмечает оплату в сделке. До 300 чеков в месяц.'],
    kk: ['Кассир', 'Клиент жіберген Kaspi PDF-чегін тексереді: сомасын, алушысын және қайталанбауын. Төлемді мәмілеге өзі белгілейді. Айына 300 чекке дейін.'],
    en: ['Cashier', 'Checks the customer’s Kaspi PDF receipt: amount, recipient and duplicates. Marks the deal as paid. Up to 300 receipts a month.'],
  },
  kaspi: {
    ru: ['Kaspi-приёмщик', 'Забирает заказы из Kaspi Магазина в CRM и следит за их статусами.'],
    kk: ['Kaspi қабылдаушысы', 'Kaspi Дүкенінен тапсырыстарды CRM-ге алып, мәртебелерін қадағалайды.'],
    en: ['Kaspi order agent', 'Brings Kaspi Store orders into the CRM and keeps track of their statuses.'],
  },
  targetolog: {
    ru: ['Таргетолог', 'Сообщает Meta, какие чаты из рекламы закончились оплатой, чтобы реклама искала покупателей (Meta CAPI).'],
    kk: ['Таргетолог', 'Жарнамадан келген қай чат төлеммен аяқталғанын Meta-ға хабарлайды, сонда жарнама сатып алушыларды іздейді (Meta CAPI).'],
    en: ['Ads agent', 'Tells Meta which ad chats ended in a payment, so your ads look for buyers (Meta CAPI).'],
  },
  coach: {
    ru: ['Наставник', 'AI читает переписки менеджеров, ставит оценку и показывает, что исправить.'],
    kk: ['Тәлімгер', 'AI менеджерлердің хат алмасуын оқып, баға қояды және нені түзету керегін көрсетеді.'],
    en: ['Coach', 'AI reads your managers’ chats, scores them and shows what to fix.'],
  },
  instagram: { ru: ['Instagram', 'Директ в общем окне. Цена за аккаунт.'], kk: ['Instagram', 'Direct ортақ терезеде. Баға бір аккаунтқа.'], en: ['Instagram', 'Direct messages in the shared inbox. Price per account.'] },
  telegram: { ru: ['Telegram', 'Чаты в том же окне и в той же воронке.'], kk: ['Telegram', 'Чаттар сол терезеде және сол воронкада.'], en: ['Telegram', 'Chats in the same inbox and the same pipeline.'] },
  waNumber: { ru: ['Ещё один номер WhatsApp', 'Для филиала или второго направления. Цена за номер.'], kk: ['Тағы бір WhatsApp нөмірі', 'Филиал немесе екінші бағыт үшін. Баға бір нөмірге.'], en: ['Extra WhatsApp number', 'For a branch or a second line of business. Price per number.'] },
  manager: { ru: ['Персональный менеджер WABIO', 'Вопросы без очереди и помощь с настройкой агентов.'], kk: ['WABIO жеке менеджері', 'Сұрақтарға кезексіз жауап және агенттерді баптауға көмек.'], en: ['Personal WABIO manager', 'Front-of-queue answers and help setting up your agents.'] },
  files: { ru: ['+10 ГБ для фото и видео', 'Если часто отправляете и получаете фото.'], kk: ['Фото мен видеоға +10 ГБ', 'Фотоны жиі жіберіп, қабылдасаңыз.'], en: ['+10 GB for photos and videos', 'If you send and receive a lot of photos.'] },
}

// Агенты, которые уже входят в базовую команду.
export const BASE_AGENTS: Text3[] = [
  {
    ru: ['Консультант', 'Бот первым отвечает каждому по вашему сценарию: вопросы кнопками, адрес, время доставки'],
    kk: ['Кеңесші', 'Бот әркімге сіздің сценариймен бірінші жауап береді: батырмалы сұрақтар, мекенжай, жеткізу уақыты'],
    en: ['Consultant', 'A bot greets everyone first using your script: button questions, address, delivery time'],
  },
  {
    ru: ['Автоматизатор', 'Заполняет сделку из переписки, двигает её по этапам и ставит задачи'],
    kk: ['Автоматтандырушы', 'Мәмілені хат алмасудан толтырады, кезеңдермен жылжытады және тапсырма қояды'],
    en: ['Automator', 'Fills in the deal from the chat, moves it through stages and creates tasks'],
  },
  {
    ru: ['Диспетчер', 'Раздаёт новые заявки менеджерам: по очереди, сменам и нагрузке'],
    kk: ['Диспетчер', 'Жаңа өтінімдерді менеджерлерге бөледі: кезек, ауысым және жүктеме бойынша'],
    en: ['Dispatcher', 'Assigns new leads to managers by turn, shift and workload'],
  },
  {
    ru: ['Аналитик', 'Выручка, конверсия и скорость ответа по каждому менеджеру'],
    kk: ['Аналитик', 'Әр менеджер бойынша түсім, конверсия және жауап жылдамдығы'],
    en: ['Analyst', 'Revenue, conversion and response speed for every manager'],
  },
  {
    ru: ['Ревизор', 'Записывает, кто и что менял в сделках и контактах'],
    kk: ['Ревизор', 'Мәмілелер мен контактілерде кім нені өзгерткенін жазып отырады'],
    en: ['Auditor', 'Keeps a record of who changed what in deals and contacts'],
  },
  {
    ru: ['Витрина', 'Каталог с фото и ценами прямо в профиле WhatsApp'],
    kk: ['Витрина', 'Фотосы мен бағасы бар каталог тікелей WhatsApp профилінде'],
    en: ['Storefront', 'A catalog with photos and prices right in your WhatsApp profile'],
  },
]

// Остальное, что входит в базовую команду.
export const BASE_FEATURES: Text3[] = [
  {
    ru: ['WhatsApp Business API', 'Официальное подключение одного номера, работает и Coexistence'],
    kk: ['WhatsApp Business API', 'Бір нөмірді ресми қосу, Coexistence те жұмыс істейді'],
    en: ['WhatsApp Business API', 'Official API for one number, Coexistence supported'],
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
    ru: ['Контакты и свои поля', 'Карточка клиента, теги, заметки и свои поля'],
    kk: ['Контактілер мен өз өрістері', 'Клиент карточкасы, тегтер, жазбалар және өз өрістеріңіз'],
    en: ['Contacts & custom fields', 'Client profiles, tags, notes and custom fields'],
  },
  {
    ru: ['Задачи и экран «Сегодня»', 'Чек-листы, сроки, кто ждёт ответа и напоминания'],
    kk: ['Тапсырмалар мен «Бүгін»', 'Чек-парақтар, мерзімдер, жауап күтетіндер және еске салулар'],
    en: ['Tasks & “Today” view', 'Checklists, due dates, waiting replies and daily reminders'],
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
    ru: ['Документы и подпись в чате', 'КП, счета, договоры и акты с подписью 6-значным кодом'],
    kk: ['Құжаттар және чатта қол қою', 'КҰ, шот, шарт және акт, 6 таңбалы кодпен растау'],
    en: ['Documents & chat signing', 'Quotes, invoices, contracts and acts signed via 6-digit code'],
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

export const PRESET_TEXT: Record<(typeof PRESETS)[number]['key'], Text3> = {
  shop: { ru: ['Небольшой магазин', '2 менеджера, WhatsApp и Instagram в одном окне'], kk: ['Шағын дүкен', '2 менеджер, WhatsApp пен Instagram бір терезеде'], en: ['Small shop', '2 managers, WhatsApp and Instagram in one inbox'] },
  flow: { ru: ['Магазин с потоком заявок', '5 менеджеров, AI-продавец и проверка оплат'], kk: ['Өтінімі көп дүкен', '5 менеджер, AI-сатушы және төлемді тексеру'], en: ['Busy shop', '5 managers, an AI sales agent and payment checks'] },
  network: { ru: ['Сеть из 3 филиалов', '10 менеджеров и отдельный номер у каждого филиала'], kk: ['3 филиалдан тұратын желі', '10 менеджер және әр филиалға бөлек нөмір'], en: ['3-branch network', '10 managers and a separate number for every branch'] },
}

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

export const seatsLabel = (n: number, locale: SiteLocale) => ({ ru: `${n} ${plural(n, ['место', 'места', 'мест'])}`, kk: `${n} орын`, en: `${n} ${n === 1 ? 'seat' : 'seats'}` })[locale]

// Подпись объёма: «500 диалогов», «до 1 000 сообщений», «без лимита».
export function tierLabel(unit: 'dialogs' | 'messages' | 'events', limit: number, locale: SiteLocale) {
  if (limit === 0) return { ru: 'Без лимита', kk: 'Шектеусіз', en: 'Unlimited' }[locale]
  const n = limit.toLocaleString(locale === 'en' ? 'en-US' : 'ru-RU')
  return {
    dialogs: { ru: `${n} диалогов`, kk: `${n} диалог`, en: `${n} chats` },
    messages: { ru: `${n} сообщений`, kk: `${n} хабарлама`, en: `${n} messages` },
    events: { ru: `${n} событий`, kk: `${n} оқиға`, en: `${n} events` },
  }[unit][locale]
}

// Строка состава: «Продавец · 500 диалогов», «Ещё один номер WhatsApp × 2».
export function choiceLabel(key: ItemKey, n: number, locale: SiteLocale) {
  const i = ITEMS[key]
  const name = ITEM_TEXT[key][locale][0]
  if (i.kind === 'tiers') return `${name} · ${tierLabel(i.unit, n, locale).toLowerCase()}`
  return i.kind === 'qty' && n > 1 ? `${name} × ${n}` : name
}

// Прайс-лист строками для статьи в Вабиопедии: у агентов с объёмами — строка на каждый объём.
export const priceRows = (locale: SiteLocale): [string, string][] => [
  [{ ru: 'Базовая команда, 1 место', kk: 'Базалық команда, 1 орын', en: 'Base team, 1 seat' }[locale], money(BASE_PRICE)],
  [{ ru: 'Каждое следующее место', kk: 'Әр келесі орын', en: 'Each extra seat' }[locale], money(EXTRA_SEAT_PRICE)],
  ...ITEM_KEYS.flatMap((k): [string, string][] => {
    const i = ITEMS[k]
    return i.kind === 'tiers' ? i.tiers.map((x) => [choiceLabel(k, x.limit, locale), money(x.price)]) : [[ITEM_TEXT[k][locale][0], money(i.price)]]
  }),
]

export function homeTiers(locale: SiteLocale) {
  return PRESETS.map((p) => ({
    key: p.key,
    name: PRESET_TEXT[p.key][locale][0],
    desc: PRESET_TEXT[p.key][locale][1],
    price: money(basketPrice(p.seats, p.items)),
    rec: p.key === 'flow',
    features: [
      { ru: `Базовая команда, всего ${seatsLabel(p.seats, 'ru')}`, kk: `Базалық команда, барлығы ${seatsLabel(p.seats, 'kk')}`, en: `Base team, ${seatsLabel(p.seats, 'en')} in total` }[locale],
      ...selectedKeys(p.items).map((k) => choiceLabel(k, p.items[k]!, locale)),
    ],
  }))
}

// Вводная фраза блока тарифов на главной.
export const HOME_PRICING_DESC: Record<SiteLocale, string> = {
  ru: `Базовая команда — ${money(BASE_PRICE)} в месяц: WhatsApp, CRM, шесть агентов и одно рабочее место. Остальных агентов и каналы добавляете сами.`,
  kk: `Базалық команда — айына ${money(BASE_PRICE)}: WhatsApp, CRM, алты агент және бір жұмыс орны. Қалған агенттер мен арналарды өзіңіз қосасыз.`,
  en: `The base team is ${money(BASE_PRICE)} a month: WhatsApp, CRM, six agents and one seat. You add the other agents and channels you need.`,
}

// Вопросы и ответы под калькулятором на /pricing (и в разметке FAQ для поисковиков). Числа — из каталога цен.
const pct = Math.round(YEARLY_DISCOUNT * 100)
const days = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 'день' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'дня' : 'дней')

export const PRICING_FAQ: Record<SiteLocale, [string, string][]> = {
  ru: [
    ['Есть ли бесплатный период?', `Да, ${TRIAL_DAYS} ${days(TRIAL_DAYS)} полного доступа ко всем агентам и каналам. Карта не нужна.`],
    ['Как оплатить?', `По счёту на ТОО или ИП либо через Kaspi. Помесячно — плюс подключение ${money(SETUP_PRICE)} один раз. За 3 месяца вперёд подключение бесплатно, за 12 месяцев — бесплатно и ещё скидка ${pct}% на всё. Цены без НДС.`],
    ['Что входит в базовую команду?', `Одно рабочее место, один номер WhatsApp Business, общее окно чатов, CRM, ${BASE_STORAGE_GB} ГБ для фото и видео, мобильное приложение и шесть агентов. Каждое следующее место — ${money(EXTRA_SEAT_PRICE)} в месяц.`],
    ['Что считается диалогом?', 'Вся переписка с одним покупателем за 24 часа, сколько бы сообщений в ней ни было.'],
    ['Нужен ли свой ключ OpenAI?', 'Да, для всего, что работает на AI: Продавец, Ассистент, Наставник, заполнение сделок из переписки, AI-настройка CRM и мини-приложения. Вы подключаете свой ключ, а расход по нему оплачиваете напрямую OpenAI. Бот, рассылки, аналитика и Kaspi работают без ключа.'],
    ['Можно ли менять состав команды?', 'Да, в любой момент: добавить место, подключить или отключить агента, сменить объём. Напишите в поддержку — пересчитаем счёт.'],
    ['Что Meta берёт отдельно?', 'Отвечать клиенту в течение 24 часов после его сообщения — бесплатно. Рассылки и уведомления, которые вы отправляете первыми, Meta считает по своему тарифу: рекламное сообщение ≈28 ₸, уведомление о заказе ≈8,5 ₸. Мы ничего сверху не берём.'],
  ],
  kk: [
    ['Тегін кезең бар ма?', `Иә, барлық агенттер мен арналарға ${TRIAL_DAYS} күн толық қолжетімділік. Карта қажет емес.`],
    ['Қалай төлеймін?', `ЖШС немесе ЖК атына шот бойынша не Kaspi арқылы. Ай сайын төлесеңіз, қосу бір рет ${money(SETUP_PRICE)}. 3 айға алдын ала төлесеңіз, қосу тегін, 12 айға төлесеңіз, қосу тегін және бәріне ${pct}% жеңілдік. Бағалар ҚҚС-сыз.`],
    ['Базалық командаға не кіреді?', `Бір жұмыс орны, бір WhatsApp Business нөмірі, ортақ чат терезесі, CRM, фото мен видеоға ${BASE_STORAGE_GB} ГБ, мобильді қосымша және алты агент. Әр келесі орын — айына ${money(EXTRA_SEAT_PRICE)}.`],
    ['Диалог деген не?', 'Бір сатып алушымен 24 сағат ішіндегі барлық хат алмасу, хабарлама саны маңызды емес.'],
    ['Жеке OpenAI кілті керек пе?', 'Иә, AI арқылы жұмыс істейтіннің бәріне: Сатушы, Ассистент, Тәлімгер, мәмілені хат алмасудан толтыру, CRM-ді AI арқылы баптау және мини-қосымшалар. Өз кілтіңізді қосасыз, ал оның шығынын тікелей OpenAI-ға төлейсіз. Бот, таратпалар, аналитика және Kaspi кілтсіз жұмыс істейді.'],
    ['Команда құрамын өзгертуге бола ма?', 'Иә, кез келген уақытта: орын қосу, агентті қосу немесе өшіру, көлемін ауыстыру. Қолдауға жазыңыз — шотты қайта есептейміз.'],
    ['Meta бөлек не алады?', 'Клиент жазғаннан кейін 24 сағат ішінде жауап беру — тегін. Өзіңіз бірінші жіберетін таратпалар мен хабарландыруларды Meta өз тарифімен есептейді: жарнамалық хабарлама ≈28 ₸, тапсырыс туралы хабарландыру ≈8,5 ₸. Біз үстіне ештеңе қоспаймыз.'],
  ],
  en: [
    ['Is there a free trial?', `Yes — ${TRIAL_DAYS} days of full access to every agent and channel. No card required.`],
    ['How do I pay?', `By invoice to your company or via Kaspi. Monthly billing adds a one-time ${money(SETUP_PRICE)} setup. Pay 3 months ahead and setup is free; pay 12 months ahead and you also get ${pct}% off everything. Prices exclude VAT.`],
    ['What is in the base team?', `One seat, one WhatsApp Business number, a shared inbox, CRM, ${BASE_STORAGE_GB} GB for photos and videos, the mobile app and six agents. Each extra seat is ${money(EXTRA_SEAT_PRICE)} a month.`],
    ['What counts as a chat?', 'All messages with one buyer within 24 hours, however many there are.'],
    ['Do I need my own OpenAI key?', 'Yes, for everything that runs on AI: Sales agent, Manager’s assistant, Coach, filling in deals from chats, AI CRM setup and mini-apps. You connect your own key and pay OpenAI directly for usage. The bot, broadcasts, analytics and Kaspi work without a key.'],
    ['Can I change my team later?', 'Yes, any time: add a seat, switch an agent on or off, or change its volume. Message support and we will adjust the invoice.'],
    ['What does Meta charge separately?', 'Replying within 24 hours of a customer’s message is free. Broadcasts and notifications you send first are billed by Meta at its own rates: about 28 ₸ for a marketing message and 8.5 ₸ for an order notification. We add nothing on top.'],
  ],
}

export const PRICE_NOTE: Record<SiteLocale, string> = {
  ru: 'Цены для первых клиентов на декабрь 2026 года, могут уточняться. Без НДС. Рассылки WhatsApp Meta считает отдельно, по своему тарифу.',
  kk: 'Бағалар 2026 жылғы желтоқсандағы алғашқы клиенттерге арналған, нақтылануы мүмкін. ҚҚС-сыз. WhatsApp таратпаларын Meta өз тарифімен бөлек есептейді.',
  en: 'Prices for our first customers as of December 2026, subject to change. VAT not included. Meta bills WhatsApp broadcasts separately, at its own rates.',
}
