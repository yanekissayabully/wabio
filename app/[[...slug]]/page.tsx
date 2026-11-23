import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, BarChart3, Bot, BriefcaseBusiness, Check, Code2, FileText, MapPin, MessageCircle, Plug, Quote, Send, ShieldCheck, Users } from 'lucide-react'
import { Button, CTA, Eyebrow, FeatureCard, FAQ, Form, Mockup, SectionTitle, Shell, TextLink, checks } from '@/components/site'
import { MARKETING_SLUGS } from '@/lib/site-routes'
import { articleSchema, breadcrumbSchema, faqSchema, graph, pricingSchema } from '@/lib/schema'

// Тот же текст, что FAQ-компонент подставляет по умолчанию (components/site.tsx,
// defaultAnswer) — здесь нужен как строка для FAQPage-разметки, а не JSX.
const FAQ_DEFAULT_ANSWER = 'Wabio помогает подключить официальный WhatsApp Business API, распределить диалоги внутри команды и автоматизировать ответы. Точные условия зависят от вашего тарифа и сценария.'

const features = [{icon:Users,title:'Общий чат для команды',text:'Все диалоги в одном окне. Назначайте ответственных, оставляйте заметки и не теряйте контекст.'},{icon:Send,title:'Рассылки и шаблоны',text:'Отправляйте полезные сообщения по согласованным шаблонам и возвращайте клиентов в диалог.'},{icon:Bot,title:'Чат-боты и автоответы',text:'Автоматизируйте первые шаги клиента и передавайте разговор менеджеру в нужный момент.'},{icon:Plug,title:'Интеграции с CRM',text:'Синхронизируйте заявки с привычными системами продаж и собирайте историю коммуникаций.'},{icon:BarChart3,title:'Аналитика',text:'Понимайте, где команда отвечает быстрее, а какие сценарии приносят больше конверсий.'},{icon:ShieldCheck,title:'Официальное подключение',text:'Подключение через Embedded Signup с поддержкой статуса Tech Provider Meta.'}]
const faqs=['Что такое WhatsApp Business API?','Нужен ли отдельный номер телефона?','Сколько занимает подключение?','Можно ли подключить несколько менеджеров?','Поддерживает ли Wabio шаблоны сообщений?','Какие интеграции доступны?']
const posts=['Как бизнесу начать использовать WhatsApp официально','7 сценариев автоматизации клиентского сервиса','WhatsApp Business API: что изменилось в 2026','Как построить сильную команду поддержки','Гайд по шаблонам сообщений Meta','Кейс: от первого диалога до повторной покупки']
const bentoSpan = ['lg:col-span-2 lg:row-span-2','lg:col-span-2','lg:col-span-1','lg:col-span-1','lg:col-span-2','lg:col-span-2']

function Home(){return <Shell schema={graph(pricingSchema('ru'), faqSchema(faqs.map(q=>({question:q, answer:FAQ_DEFAULT_ANSWER}))))}><main>

<section className="container relative grid gap-14 py-16 md:grid-cols-[1.05fr_.95fr] md:items-center md:py-24">
  <div>
    <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-xs font-semibold"><span className="size-2 rounded-full bg-primary" />Официальный Tech Provider Meta</div>
    <h1 className="max-w-3xl text-balance text-5xl font-semibold tracking-tight md:text-7xl">WhatsApp для бизнеса, который <span className="relative inline-block text-primary">растёт<svg className="absolute -bottom-2 left-0 w-full text-primary/50" viewBox="0 0 200 12" fill="none" preserveAspectRatio="none"><path d="M2 9C40 2 100 2 198 9" stroke="currentColor" strokeWidth="4" strokeLinecap="round"/></svg></span></h1>
    <p className="mt-7 max-w-xl text-lg leading-8 text-muted-foreground">Подключите официальный WhatsApp Business API к команде, CRM и процессам — без сложной разработки.</p>
    <div className="mt-8 flex flex-wrap gap-3"><Button href="/signup">Подключить WhatsApp бесплатно</Button><Button href="/features" outline>Посмотреть возможности</Button></div>
    <div className="mt-9 flex items-center gap-4 text-sm text-muted-foreground">
      <div className="flex -space-x-2">
        <span className="grid size-9 place-items-center rounded-xl border-2 border-background bg-primary/25 text-xs font-bold text-primary">А</span>
        <span className="grid size-9 place-items-center rounded-xl border-2 border-background bg-muted text-xs font-bold">М</span>
        <span className="grid size-9 place-items-center rounded-xl border-2 border-background bg-primary/60 text-xs font-bold text-primary-foreground">Д</span>
      </div>
      Более 500 команд уже общаются с клиентами в Wabio
    </div>
  </div>
  <div className="relative overflow-hidden">
    <div className="pointer-events-none absolute -right-10 top-1/2 -z-10 size-[340px] -translate-y-1/2 rounded-full bg-primary/20 blur-[110px]" />
    <Image src="/wabio-hero.png" alt="Wabio — общий чат для команды с аналитикой и интеграциями" width={1448} height={1086} className="w-full md:-mr-6 md:mt-4" priority />
  </div>
</section>

<section className="border-y border-border/70 bg-card">
  <div className="container flex flex-wrap items-center justify-center gap-x-10 gap-y-4 py-7 text-sm font-semibold uppercase tracking-wider text-muted-foreground/70">
    <span>Интегрируется с</span>
    {['Bitrix24','amoCRM','Zapier','Google Sheets','Telegram'].map(x=><span key={x} className="text-foreground/60">{x}</span>)}
  </div>
</section>

<section className="container py-24">
  <SectionTitle eyebrow="Возможности" title="Один inbox. Вся сила WhatsApp." desc="Соберите общение, автоматизацию и аналитику в простом рабочем пространстве."/>
  <div className="grid auto-rows-[180px] grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
    {features.map((f,i)=><FeatureCard key={f.title} {...f} className={bentoSpan[i]}>
      {i===0 && <div className="relative mt-4 flex-1 overflow-hidden rounded-2xl">
        <Image src="/wabio-team-inbox.png" alt="Несколько сотрудников отвечают из одного защищённого чата" fill className="object-contain" />
      </div>}
    </FeatureCard>)}
  </div>
</section>

<section className="bg-card py-24">
  <div className="container">
    <SectionTitle eyebrow="Как это работает" title="От идеи до первого диалога за три шага"/>
    <Image src="/wabio-onboarding-flow.png" alt="Регистрация → безопасное подключение → командный чат" width={1672} height={940} className="mx-auto mb-14 w-full max-w-3xl" />
    <div className="relative grid grid-cols-1 gap-10 md:grid-cols-3">
      <div className="absolute left-0 right-0 top-6 hidden h-px bg-border md:block" />
      {[['01','Создайте аккаунт','Заполните короткую форму и добавьте рабочий номер.'],['02','Подключите WhatsApp','Пройдите официальный Embedded Signup от Meta.'],['03','Запустите команду','Пригласите коллег и начните отвечать клиентам.']].map(([n,t,d])=>
        <div key={n} className="relative">
          <span className="relative z-10 grid size-12 place-items-center rounded-full border border-border bg-background font-display text-sm font-semibold text-primary">{n}</span>
          <h3 className="mt-6 text-xl font-semibold">{t}</h3>
          <p className="mt-2 leading-6 text-muted-foreground">{d}</p>
        </div>)}
    </div>
  </div>
</section>

<section className="container py-24">
  <SectionTitle eyebrow="Тарифы" title="Начните с подходящего ритма" desc="Прозрачные условия для команды любого размера."/>
  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
    {[['Старт','₸19 900','Для небольшой команды',false],['Бизнес','₸49 900','Для стабильного потока',true],['Про','₸89 900','Для масштабных процессов',false]].map(([t,p,d,rec],i)=>
      <div key={t as string} className={rec ? 'noise relative overflow-hidden rounded-[28px] bg-ink p-7 text-ink-foreground shadow-[0_32px_64px_-24px_oklch(0.15_0.02_100_/_0.5)] md:-my-4 md:py-11' : 'rounded-[28px] border border-border bg-card p-7'}>
        {rec && <span className="mb-5 inline-block rounded-full bg-primary/20 px-3 py-1 text-xs font-semibold text-primary">Популярный</span>}
        <h3 className="text-xl font-semibold">{t}</h3>
        <p className={`mt-2 text-sm ${rec ? 'text-ink-foreground/55' : 'text-muted-foreground'}`}>{d}</p>
        <div className="my-6 font-display text-3xl font-semibold tabular-nums">{p}<span className={`text-sm font-normal ${rec ? 'text-ink-foreground/55' : 'text-muted-foreground'}`}> / мес.</span></div>
        <ul className="flex flex-col gap-3 text-sm">{['Общий inbox','Шаблоны сообщений','Базовая аналитика'].map(x=><li key={x} className="flex gap-2.5"><span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full ${rec?'bg-primary/25':'bg-primary/15'}`}><Check className="size-2.5 text-primary" strokeWidth={3} /></span><span className={rec ? 'text-ink-foreground/75' : 'text-muted-foreground'}>{x}</span></li>)}</ul>
        <div className="mt-7">{rec ? <Button href="/pricing" dark>Подробнее</Button> : <Button href="/pricing" outline>Подробнее</Button>}</div>
      </div>)}
  </div>
</section>

<section className="bg-card py-24">
  <div className="container">
    <SectionTitle eyebrow="Клиенты говорят" title="Коммуникация, которую замечают"/>
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {['«Раньше заявки терялись между чатами. Теперь у команды одна понятная очередь.»','«Подключились без отдельной разработки и сразу увидели, где растёт конверсия.»','«Wabio стал нашей операционной системой для поддержки в WhatsApp.»'].map((x,i)=>
        <div key={x} className={`rounded-[28px] border border-border bg-background p-7 ${i===1?'md:mt-8':''}`}>
          <Quote className="mb-4 size-7 text-primary/40" fill="currentColor" strokeWidth={0} />
          <p className="leading-7">{x}</p>
          <div className="mt-7 flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-primary/15 text-xs font-bold text-primary">{['А','М','Д'][i]}</span>
            <p className="text-sm text-muted-foreground">{['Анна, e-commerce','Марат, EdTech','Дина, сервисная компания'][i]}</p>
          </div>
        </div>)}
    </div>
  </div>
</section>

<section className="container py-24"><SectionTitle eyebrow="FAQ" title="Отвечаем на частые вопросы"/><FAQ items={faqs}/></section>
<CTA/>
</main></Shell>}

function Standard({title,desc,children,schema}:{title:string;desc:string;children:React.ReactNode;schema?:object}){return <Shell schema={schema}><main><section className="container py-20 md:py-28"><SectionTitle eyebrow="Wabio" title={title} desc={desc}/>{children}</section></main></Shell>}
function Features(){return <Standard title="Возможности для каждой точки контакта" desc="Соберите процессы продаж и поддержки вокруг официального WhatsApp." schema={breadcrumbSchema([{name:'Главная',url:'/'},{name:'Возможности',url:'/features'}])}><div className="flex flex-col gap-20">{features.map((f,i)=><div className={`grid grid-cols-1 gap-10 md:grid-cols-2 md:items-center ${i%2?'':'md:[&>div:first-child]:order-2'}`} key={f.title}><div className="grid-paper rounded-3xl p-6"><Mockup type={i===4?'analytics':'chat'}/></div><div><div className="mb-5 grid size-11 place-items-center rounded-2xl bg-primary/15 text-primary"><f.icon className="size-5"/></div><h2 className="text-3xl font-semibold">{f.title}</h2><p className="mt-4 leading-7 text-muted-foreground">Wabio помогает команде отвечать быстрее, сохранять контекст и выстраивать человеческую коммуникацию на каждом этапе пути клиента.</p><p className="mt-3 leading-7 text-muted-foreground">Настройте рабочий процесс под себя — от первого сообщения до аналитики результата.</p><div className="mt-6">{checks(['Гибкие роли и распределение диалогов','Готовые сценарии для команды','Понятная история взаимодействий'])}</div></div></div>)}</div><CTA/></Standard>}
function Pricing(){return <Standard title="Тарифы без скрытых условий" desc="Выберите пространство, в котором команда будет расти." schema={graph(breadcrumbSchema([{name:'Главная',url:'/'},{name:'Тарифы',url:'/pricing'}]), pricingSchema('ru'), faqSchema(['Есть ли бесплатный период?','Можно ли изменить тариф?','Что входит в стоимость подключения?'].map(q=>({question:q, answer:FAQ_DEFAULT_ANSWER}))))}><div className="mx-auto mb-10 flex w-fit rounded-full border border-border bg-card p-1"><button className="rounded-full bg-ink px-5 py-2 text-sm text-ink-foreground">Помесячно</button><button className="rounded-full px-5 py-2 text-sm transition hover:bg-muted">Ежегодно <span className="text-primary">−20%</span></button></div><div className="grid grid-cols-1 gap-4 lg:grid-cols-4">{[['Старт','₸19 900',false],['Бизнес','₸49 900',true],['Про','₸89 900',false],['Enterprise','По запросу',false]].map(([t,p,rec],i)=><div key={t as string} className={rec ? 'noise relative overflow-hidden rounded-[28px] bg-ink p-6 text-ink-foreground shadow-[0_32px_64px_-24px_oklch(0.15_0.02_100_/_0.5)] lg:-my-4 lg:py-10' : 'rounded-[28px] border border-border bg-card p-6'}><h3 className="text-xl font-semibold">{t}</h3><p className="mt-5 font-display text-3xl font-semibold tabular-nums">{p}</p><p className={`mt-1 text-sm ${rec?'text-ink-foreground/55':'text-muted-foreground'}`}>{p==='По запросу'?'для крупного бизнеса':'в месяц'}</p><div className="my-7"><ul className="flex flex-col gap-3 text-sm">{['Общий inbox','Командные роли','Шаблоны сообщений','Аналитика и отчёты'].map(x=><li key={x} className="flex gap-2.5"><span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full ${rec?'bg-primary/25':'bg-primary/15'}`}><Check className="size-2.5 text-primary" strokeWidth={3}/></span><span className={rec?'text-ink-foreground/75':'text-muted-foreground'}>{x}</span></li>)}</ul></div>{rec ? <Button href="/signup" dark>Выбрать тариф</Button> : <Button href="/signup" outline>Выбрать тариф</Button>}</div>)}</div><div className="mt-16 overflow-x-auto rounded-[28px] border border-border bg-card"><table className="w-full min-w-[700px] text-left text-sm"><thead><tr className="border-b border-border"><th className="p-5">Возможность</th><th>Старт</th><th>Бизнес</th><th>Про</th></tr></thead><tbody>{['Общие диалоги команды','Чат-боты','CRM-интеграции','Расширенная аналитика'].map(x=><tr className="border-b border-border last:border-0" key={x}><td className="p-5">{x}</td><td><Check className="size-4 text-primary"/></td><td><Check className="size-4 text-primary"/></td><td><Check className="size-4 text-primary"/></td></tr>)}</tbody></table></div><div className="mt-20"><SectionTitle eyebrow="FAQ по тарифам" title="Остались вопросы?"/><FAQ items={['Есть ли бесплатный период?','Можно ли изменить тариф?','Что входит в стоимость подключения?']}/></div></Standard>}
function Integrations(){return <Standard title="Интеграции, которые работают вместе" desc="Подключайте привычные инструменты и собирайте данные в одном процессе." schema={breadcrumbSchema([{name:'Главная',url:'/'},{name:'Интеграции',url:'/integrations'}])}><div className="grid grid-cols-1 gap-4 md:grid-cols-3">{['Bitrix24','amoCRM','Telegram','Google Sheets','Zapier','Salesforce','HubSpot','Notion','Webhook API'].map((x)=><div key={x} className="group flex flex-col rounded-[28px] border border-border bg-card p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_28px_60px_-28px_var(--primary)]"><div className="mb-5 grid size-12 place-items-center rounded-2xl bg-primary/15 text-primary"><Plug className="size-5"/></div><h3 className="font-semibold">{x}</h3><p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">Передавайте заявки, статусы и историю сообщений без лишних ручных действий.</p><div className="mt-6"><TextLink>Подробнее</TextLink></div></div>)}</div><div className="noise relative mt-16 overflow-hidden rounded-[28px] bg-ink p-8 text-ink-foreground md:p-12"><Code2 className="mb-5 text-primary"/><h2 className="text-3xl font-semibold">Открытое API и вебхуки</h2><p className="mt-3 max-w-xl leading-7 text-ink-foreground/55">Если готовой интеграции нет, соберите свой сценарий с помощью документации и событий вебхуков.</p><Button href="/docs" dark>Смотреть документацию</Button></div></Standard>}
function Blog(){return <Standard title="Блог Wabio" desc="Практика, идеи и новости о коммуникации бизнеса в WhatsApp." schema={graph(breadcrumbSchema([{name:'Главная',url:'/'},{name:'Блог',url:'/blog'}]), {'@type':'ItemList', itemListElement: posts.map((title,i)=>({'@type':'ListItem', position:i+1, name:title, url:`https://wabio.kz/blog/article-${i+1}`}))})}><div className="mb-8 flex flex-wrap gap-2">{['Все','Практика','Кейсы','Новости Meta'].map((x,i)=><button key={x} className={`rounded-full border border-border px-4 py-2 text-sm transition ${i===0?'bg-ink text-ink-foreground':'hover:bg-muted'}`}>{x}</button>)}</div><div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">{posts.map((x,i)=><Link href={`/blog/article-${i+1}`} className="group overflow-hidden rounded-[28px] border border-border bg-card transition-all duration-300 hover:-translate-y-1 hover:border-primary/30" key={x}><div className="grid-paper grid h-48 place-items-center bg-muted"><FileText className="size-8 text-primary/60"/></div><div className="p-6"><span className="text-xs font-semibold uppercase tracking-widest text-primary">{i%2?'Кейсы':'Практика'}</span><h3 className="mt-3 text-xl font-semibold transition-colors group-hover:text-primary">{x}</h3><p className="mt-3 text-sm leading-6 text-muted-foreground">Короткий разбор подходов, которые помогают командам общаться с клиентами эффективнее.</p><p className="mt-6 text-xs text-muted-foreground">21 августа 2026 · 6 мин</p></div></Link>)}</div></Standard>}
// slug приходит из Page() ниже — раньше Article() всегда рисовал один и тот
// же демо-текст независимо от того, какую статью открыли (заголовок в шапке
// не совпадал с тем, что показывает generateMetadata для конкретного
// /blog/article-N — плохо и для читателя, и для SEO, Google не любит, когда
// <title>/JSON-LD расходятся с видимым H1). Сам текст статьи пока общий
// демо-контент для всех — это отдельная по объёму задача (нужно 6 разных
// статей написать), не часть текущей просьбы про JSON-LD.
function Article({slug}:{slug:string[]}){const i=Number(slug[1]?.replace('article-',''))-1; const title=posts[i] ?? posts[0]; const url=`/blog/article-${i+1}`; return <Standard title={title} desc="21 августа 2026 · Автор Wabio · 6 минут чтения" schema={graph(breadcrumbSchema([{name:'Главная',url:'/'},{name:'Блог',url:'/blog'},{name:title,url}]), articleSchema({headline:title, description:`${title} — статья в блоге Wabio о коммуникации бизнеса в WhatsApp.`, url, datePublished:'2026-08-21'}))}><article className="mx-auto max-w-3xl text-lg leading-8"><div className="grid-paper mb-12 grid h-64 place-items-center rounded-3xl"><MessageCircle className="size-14 text-primary"/></div><p>WhatsApp давно стал привычным каналом общения. Но когда сообщений становится больше, бизнесу нужен процесс, который выдерживает рост и помогает команде работать согласованно.</p><h2 className="mt-12 text-3xl font-semibold">Почему официальный API важен</h2><p className="mt-4">Официальное подключение даёт прозрачную основу для общения, распределения диалогов и автоматизации клиентского пути.</p><blockquote className="my-10 rounded-2xl border-l-4 border-primary bg-primary/10 px-6 py-5 font-display text-xl font-medium italic">Хороший клиентский сервис начинается с того, что команда видит один и тот же контекст.</blockquote><h3 className="mt-10 text-2xl font-semibold">С чего начать</h3><ul className="mt-4 list-disc space-y-2 pl-6"><li>Определите роли и зоны ответственности.</li><li>Соберите частые вопросы в шаблоны.</li><li>Подключите аналитику качества ответов.</li></ul></article></Standard>}
function Partners(){return <Standard title="Растите вместе с Wabio" desc="Партнёрская программа для агентств, интеграторов и консультантов." schema={breadcrumbSchema([{name:'Главная',url:'/'},{name:'Партнёрам',url:'/partners'}])}><div className="grid grid-cols-1 gap-12 md:grid-cols-2"><div className="noise relative overflow-hidden rounded-[28px] bg-ink p-8 text-ink-foreground"><BriefcaseBusiness className="mb-8 text-primary"/><h2 className="text-3xl font-semibold">Делайте больше для своих клиентов</h2><p className="mt-4 leading-7 text-ink-foreground/55">Добавьте официальный WhatsApp к своим решениям и получайте регулярный доход с каждой подписки.</p><div className="mt-8">{checks(['Процент с подписки клиентов','Кабинет управления клиентами','Приоритетная поддержка'])}</div></div><Form partner/></div><div className="mt-20 grid grid-cols-1 gap-5 md:grid-cols-3">{['Оставьте заявку','Пройдите обучение','Запускайте проекты'].map((x,i)=><div className="rounded-[28px] border border-border p-7" key={x}><span className="font-display text-primary">0{i+1}</span><h3 className="mt-8 text-xl font-semibold">{x}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">Получите материалы, настройте процесс и подключайте клиентов с поддержкой Wabio.</p></div>)}</div></Standard>}
function Contact(){return <Standard title="Давайте обсудим задачу" desc="Расскажите, что хотите улучшить — команда Wabio подскажет следующий шаг." schema={breadcrumbSchema([{name:'Главная',url:'/'},{name:'Контакты',url:'/contact'}])}><div className="grid grid-cols-1 gap-10 md:grid-cols-2"><Form/><div className="flex flex-col gap-4"><div className="rounded-[28px] border border-border bg-card p-7"><h3 className="font-semibold">Контакты</h3><p className="mt-5 text-sm leading-8 text-muted-foreground">crmbolat@outlook.com<br/>+7 (777) 000-00-00<br/>Алматы, Казахстан</p></div><div className="grid min-h-64 place-items-center rounded-[28px] bg-muted"><MapPin className="size-10 text-primary"/></div></div></div></Standard>}
function Docs(){return <Standard title="Документация" desc="Основы подключения Wabio API и событий вебхуков." schema={breadcrumbSchema([{name:'Главная',url:'/'},{name:'Документация',url:'/docs'}])}><div className="grid grid-cols-1 gap-8 md:grid-cols-[220px_1fr]"><aside className="flex flex-col gap-2 text-sm">{['Начало работы','Аутентификация','Отправка сообщений','Вебхуки','Шаблоны'].map((x,i)=><div className={`rounded-xl px-4 py-3 ${i===0?'bg-primary/15 font-semibold text-primary':''}`} key={x}>{x}</div>)}</aside><div className="rounded-[28px] border border-border bg-card p-7"><h2 className="text-2xl font-semibold">Отправка первого сообщения</h2><p className="mt-4 leading-7 text-muted-foreground">Используйте этот пример как отправную точку для вашей интеграции.</p><pre className="mt-8 overflow-x-auto rounded-2xl bg-ink p-5 text-sm leading-7 text-ink-foreground"><code>{`curl -X POST https://api.wabio.ru/v1/messages\\
  -H "Authorization: Bearer YOUR_TOKEN"\\
  -d '{"to":"77000000000","text":"Здравствуйте!"}'`}</code></pre></div></div></Standard>}
const privacySections:[string,string[]][]=[['1. Кто мы',['Wabio ("мы", "сервис") — платформа, которая подключает WhatsApp Business API, Instagram Direct и Telegram к рабочему пространству компании-клиента. Настоящая политика описывает, какие данные мы обрабатываем и как, включая обработку в рамках интеграции с WhatsApp Business Platform (Meta Platforms, Inc.).']],['2. Какие данные мы собираем',['Данные аккаунта клиента: имя, email, название компании, роли сотрудников.','Данные, получаемые через WhatsApp Business API: номера телефонов контактов, содержание сообщений, статусы доставки и прочтения, метаданные шаблонов сообщений, идентификаторы WhatsApp Business Account (WABA) и номера телефона.','Данные, получаемые через Instagram API: идентификатор и имя пользователя подключённого Instagram-аккаунта компании, идентификаторы собеседников и их публичные имена пользователей, содержание сообщений и вложений в Direct. Токен доступа выдаёт сам владелец аккаунта при подключении.','Технические данные вебхуков: события от Meta о входящих сообщениях, статусах сообщений и изменениях шаблонов.']],['3. Как мы используем данные',['Для отображения переписки в едином рабочем пространстве команды клиента.','Для отправки шаблонных сообщений и рассылок от имени клиента.','Для работы чат-ботов и автоответов, настроенных клиентом.','Для аналитики переписок и качества обслуживания.','Для интеграции с CRM-системами клиента (Bitrix24, amoCRM и др.) по его запросу.']],['4. Роль в обработке данных',['В отношении сообщений и контактов конечных пользователей клиента Wabio выступает обработчиком данных (data processor) по поручению клиента — именно клиент определяет цели переписки со своими контактами. Wabio является технологическим поставщиком (Tech Provider) для WhatsApp Business Platform и обрабатывает данные в соответствии с требованиями Meta Platforms, Inc.']],['5. Передача данных третьим лицам',['Данные передаются Meta Platforms, Inc. в объёме, необходимом для работы WhatsApp Business API и Instagram API.','Когда сотрудник клиента пользуется AI-помощником (черновик ответа, сводка переписки, расшифровка голосового), фрагмент переписки этого чата и сведения о компании, которые клиент указал в настройках AI, передаются OpenAI для обработки. Запрос не сохраняется на стороне OpenAI для обучения моделей; AI ничего не отправляет конечным пользователям сам.','Данные могут передаваться в CRM-системы и другие сервисы, которые клиент самостоятельно подключает через интеграции.','Мы не продаём данные пользователей третьим лицам.']],['6. Хранение и защита данных',['Данные хранятся на серверах с ограниченным доступом и шифрованием при передаче. Токены доступа к WhatsApp Business API и Instagram хранятся в зашифрованном виде и не передаются третьим лицам.']],['7. Права пользователей',['Клиент вправе запросить доступ к своим данным, их исправление или удаление, написав на контактный email ниже. Конечные пользователи (контакты клиента) могут обратиться с такими запросами напрямую к соответствующему клиенту Wabio, который является оператором их данных.','Подключённый Instagram-аккаунт можно отключить в любой момент: в Настройках Wabio (раздел «Каналы») или в Instagram (Настройки — «Сайты и приложения»). После отключения мы перестаём получать сообщения и теряем доступ по токену.']],['8. Мобильное приложение',['Мобильное приложение Wabio (iOS и Android) показывает ту же рабочую область, что и сайт, и не собирает данных сверх тех, что описаны выше.','Токен уведомлений устройства — чтобы присылать push о новых сообщениях; удаляется при выходе из аккаунта. Число чатов, ждущих ответа, — для значка на иконке.','Камера, фото и микрофон — только когда сотрудник сам снимает или выбирает фото либо записывает голосовое сообщение, чтобы отправить его клиенту в чат. Запись идёт только пока удерживается кнопка записи. Мы не получаем доступа к другим фото, контактам или геолокации устройства.','В приложении нет рекламы и аналитики поведения. Для доставки уведомлений используется сервис Expo, для диагностики ошибок — Sentry; продавать данные третьим лицам мы не станем.']],['9. Контакты',['По вопросам обработки данных: crmbolat@outlook.com.']]]
const ofertaSections:[string,string[]][]=[['1. Общие положения',['Настоящая оферта регулирует предоставление доступа к платформе Wabio для подключения WhatsApp Business API к рабочему пространству компании.']],['2. Предмет договора',['Wabio предоставляет клиенту доступ к SaaS-платформе по подписке. Оплата сообщений в WhatsApp (per-conversation pricing) выставляется клиенту напрямую Meta Platforms, Inc.']],['3. Права и обязанности сторон',['Клиент обязуется использовать сервис в соответствии с политикой WhatsApp Business Platform и не рассылать незапрошенные сообщения (спам). Wabio обязуется обеспечивать доступность сервиса и техническую поддержку.']],['4. Обработка данных',['Обработка данных клиента и его контактов осуществляется в соответствии с Политикой конфиденциальности Wabio.']],['5. Заключительные положения',['Оферта вступает в силу с момента регистрации аккаунта клиентом и действует до момента отказа от подписки.']]]
function Legal({privacy=false}:{privacy?:boolean}){const sections=privacy?privacySections:ofertaSections;const title=privacy?'Политика конфиденциальности':'Публичная оферта';const url=privacy?'/privacy':'/terms';return <Standard title={title} desc="Дата обновления: 26 августа 2026" schema={breadcrumbSchema([{name:'Главная',url:'/'},{name:title,url}])}><article className="mx-auto max-w-3xl text-sm leading-7 text-muted-foreground">{sections.map(([title,paras])=><section className="mb-8" key={title}><h2 className="mb-2 text-xl font-semibold text-foreground">{title}</h2>{paras.map((p,i)=><p className={i?'mt-3':''} key={i}>{p}</p>)}</section>)}</article></Standard>}
function DataDeletion(){return <Standard title="Удаление данных пользователей" desc="Дата обновления: 26 августа 2026" schema={breadcrumbSchema([{name:'Главная',url:'/'},{name:'Удаление данных',url:'/data-deletion'}])}><article className="mx-auto max-w-3xl text-sm leading-7 text-muted-foreground"><section className="mb-8"><h2 className="mb-2 text-xl font-semibold text-foreground">Удаление аккаунта сотрудника</h2><p>Сотрудник компании может удалить свой аккаунт сам: в приложении Wabio или на сайте откройте Настройки, раздел «Удаление аккаунта», и подтвердите действие. Доступ закрывается сразу, владелец и администраторы компании получают уведомление, а данные аккаунта стираются окончательно через 14 дней. В течение этого срока удаление можно отменить, написав на <a className="font-semibold text-primary" href="mailto:crmbolat@outlook.com">crmbolat@outlook.com</a>.</p><p className="mt-3">Владелец, в компании которого есть другие сотрудники, сначала передаёт роль владельца. Если владелец единственный сотрудник, вместе с аккаунтом удаляется вся компания: переписка, сделки и подключённый номер WhatsApp.</p></section><section className="mb-8"><h2 className="mb-2 text-xl font-semibold text-foreground">Как удалить свои данные</h2><p>Если вы являетесь контактом клиента Wabio (то есть переписывались в WhatsApp с компанией, использующей Wabio), и хотите удалить свои данные из системы Wabio — обратитесь напрямую к этой компании: именно она является оператором ваших данных и может инициировать удаление.</p><p className="mt-3">Если вы являетесь клиентом Wabio (владельцем аккаунта компании) и хотите удалить данные своей компании — напишите нам на <a className="font-semibold text-primary" href="mailto:crmbolat@outlook.com">crmbolat@outlook.com</a> с темой "Удаление данных" и укажите название компании и email аккаунта.</p></section><section className="mb-8"><h2 className="mb-2 text-xl font-semibold text-foreground">Данные Instagram</h2><p>Если вы подключили Instagram-аккаунт к Wabio, вы можете удалить связанные с ним данные сами или запросом через Instagram. Отключить аккаунт можно в Настройках Wabio (раздел «Каналы»), а также в Instagram: Настройки — «Сайты и приложения» — удалить приложение WABIO. Если удалить приложение в Instagram и запросить удаление данных, мы автоматически и сразу удаляем подключение, токен доступа и всю переписку этого аккаунта, а в карточках контактов Instagram стираем имена и имена пользователей. Идентификатор сделки и служебный идентификатор собеседника остаются у компании-клиента как её учётные данные без личных сведений.</p><p className="mt-3">Запрос можно также отправить на <a className="font-semibold text-primary" href="mailto:crmbolat@outlook.com">crmbolat@outlook.com</a> с указанием имени пользователя Instagram.</p></section><section className="mb-8"><h2 className="mb-2 text-xl font-semibold text-foreground">Сроки обработки</h2><p>Мы удаляем данные в течение 30 дней с момента подтверждения запроса, включая данные, синхронизированные через WhatsApp Business API и подключённые CRM-интеграции.</p></section></article></Standard>}
// Маркетинговый сайт — чистый контент без cookies/сессии/live-данных, но без
// generateStaticParams Next по умолчанию рендерит catch-all роут заново на
// КАЖДЫЙ заход (проверили curl -I: Cache-Control: private, no-cache,
// X-Vercel-Cache: MISS — то есть 0% кеша, самая частая страница сайта
// не кешировалась вообще). Перечисляем все реальные адреса — Next соберёт их
// статикой на билде и отдаёт с CDN мгновенно; несуществующий путь всё равно
// попадёт в Page() и покажет кастомную 404 (dynamicParams по умолчанию true).
// title/description по каждому реальному пути сайта — раньше все страницы
// (включая /pricing, /blog/article-3 и т.д.) наследовали ровно один и тот же
// title из app/layout.tsx, поисковик и превью в мессенджерах показывали
// одинаковую надпись "Wabio — WhatsApp для бизнеса" для любой страницы.
const PAGE_META: Record<string, { title: string; description: string }> = {
  '/': { title: 'Wabio — WhatsApp для бизнеса, который растёт', description: 'Подключите официальный WhatsApp Business API к команде, CRM и процессам — без сложной разработки.' },
  '/features': { title: 'Возможности', description: 'Общий inbox для команды, автоматизация, боты-цепочки, интеграции с CRM и аналитика — все инструменты Wabio для работы с клиентами в WhatsApp.' },
  '/pricing': { title: 'Тарифы', description: 'Прозрачные тарифы Wabio для команды любого размера — от старта до масштабных процессов, без скрытых условий.' },
  '/integrations': { title: 'Интеграции', description: 'Подключите Bitrix24, amoCRM, Telegram, Google Sheets, Zapier и другие сервисы к Wabio — без лишних ручных действий.' },
  '/partners': { title: 'Партнёрская программа', description: 'Подключайте клиентов к официальному WhatsApp Business API вместе с Wabio и получайте регулярный доход с каждой подписки.' },
  '/contact': { title: 'Контакты', description: 'Свяжитесь с командой Wabio — расскажите о задаче, подскажем следующий шаг.' },
  '/docs': { title: 'Документация API', description: 'Основы подключения Wabio API и событий вебхуков для разработчиков.' },
  '/terms': { title: 'Публичная оферта', description: 'Условия предоставления доступа к платформе Wabio.' },
  '/privacy': { title: 'Политика конфиденциальности', description: 'Какие данные обрабатывает Wabio и как — включая интеграцию с WhatsApp Business Platform.' },
  '/data-deletion': { title: 'Удаление данных пользователей', description: 'Как удалить свои данные из системы Wabio.' },
  '/about': { title: 'О компании', description: 'Миссия Wabio — подключать бизнес к клиентам просто, официально и по-человечески.' },
  '/blog': { title: 'Блог', description: 'Практика, идеи и новости о коммуникации бизнеса в WhatsApp.' },
}

export async function generateMetadata({ params }: { params: Promise<{ slug?: string[] }> }): Promise<Metadata> {
  const { slug = [] } = await params
  const path = '/' + slug.join('/')

  if (slug[0] === 'blog' && slug.length > 1) {
    const i = Number(slug[1]?.replace('article-', '')) - 1
    const title = posts[i]
    if (title) return { title, description: `${title} — статья в блоге Wabio о коммуникации бизнеса в WhatsApp.`, alternates: { canonical: path } }
  }

  const meta = PAGE_META[path]
  if (!meta) return { title: 'Страница не найдена', robots: { index: false } }
  // Главная сама уже полный title с "Wabio —" в начале — title.absolute
  // обходит суффикс из layout.tsx, иначе получалось бы "...— Wabio — Wabio".
  return {
    title: path === '/' ? { absolute: meta.title } : meta.title,
    description: meta.description,
    alternates: { canonical: path === '/' ? '/' : path, languages: { kk: path === '/' ? '/kk' : `/kk${path}` } },
  }
}

export async function generateStaticParams() {
  return MARKETING_SLUGS.map((slug) => ({ slug }))
}
export const dynamic = 'force-static'

export default async function Page({params}:{params:Promise<{slug?:string[]}>}){const {slug=[]}=await params;const path='/'+slug.join('/'); if(path==='/') return <Home/>; if(path==='/features') return <Features/>; if(path==='/pricing') return <Pricing/>; if(path==='/integrations') return <Integrations/>; if(path==='/partners') return <Partners/>; if(path==='/contact') return <Contact/>; if(path==='/docs') return <Docs/>; if(path==='/terms') return <Legal/>; if(path==='/privacy') return <Legal privacy/>; if(path==='/data-deletion') return <DataDeletion/>; if(path==='/blog') return <Blog/>; if(path.startsWith('/blog/')) return <Article slug={slug}/>; if(path==='/about') return <Standard title="Мы делаем WhatsApp понятным" desc="Миссия Wabio — подключать бизнес к клиентам просто, официально и по-человечески." schema={breadcrumbSchema([{name:'Главная',url:'/'},{name:'О компании',url:'/about'}])}><div className="grid grid-cols-1 gap-4 md:grid-cols-2">{['Простота','Надёжность','Человечность','Рост'].map(x=><div className="rounded-[28px] border border-border bg-card p-8" key={x}><h3 className="text-2xl font-semibold">{x}</h3><p className="mt-3 leading-7 text-muted-foreground">Мы создаём инструменты, которые помогают командам сосредоточиться на клиентах и результате.</p></div>)}</div><CTA/></Standard>; return <Shell><main className="grid min-h-[65vh] place-items-center px-5 text-center"><div><p className="font-display text-8xl font-semibold text-primary">404</p><h1 className="mt-4 text-3xl font-semibold">Страница не найдена</h1><p className="mt-3 text-muted-foreground">Похоже, такой страницы пока нет.</p><div className="mt-7"><Button href="/">На главную</Button></div></div></main></Shell>}
