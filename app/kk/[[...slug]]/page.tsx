import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, BarChart3, Bot, BriefcaseBusiness, Check, Code2, FileText, MapPin, MessageCircle, Plug, Quote, Send, ShieldCheck, Users } from 'lucide-react'
import { Button, CTA, Eyebrow, FeatureCard, FAQ, Form, Mockup, SectionTitle, Shell, TextLink, checks } from '@/components/site'
import { MARKETING_SLUGS } from '@/lib/site-routes'
import { articleSchema, breadcrumbSchema, faqSchema, graph, pricingSchema } from '@/lib/schema'

const FAQ_DEFAULT_ANSWER = 'Wabio ресми WhatsApp Business API қосуға, диалогтарды команда ішінде бөлуге және жауаптарды автоматтандыруға көмектеседі. Нақты шарттар тарифіңіз бен сценарийіңізге байланысты.'

// Казахская версия маркетингового сайта — зеркалит app/[[...slug]]/page.tsx
// (та же структура, компоненты, стили — только контент переведён и ссылки
// ведут на /kk/...). Отдельное дерево страниц, а не runtime-переключение,
// потому что страницы статические (generateStaticParams) — так остаются
// быстрыми на обоих языках, без клиентского мигания текста после гидратации.
const features = [{icon:Users,title:'Команда үшін ортақ чат',text:'Барлық диалогтар бір терезеде. Жауаптыларды тағайындаңыз, ескертпелер қалдырыңыз және контекстті жоғалтпаңыз.'},{icon:Send,title:'Таратылымдар мен үлгілер',text:'Келісілген үлгілер бойынша пайдалы хабарламалар жіберіп, клиенттерді диалогқа қайтарыңыз.'},{icon:Bot,title:'Чат-боттар мен автожауаптар',text:'Клиенттің алғашқы қадамдарын автоматтандырыңыз және әңгімені керек сәтте менеджерге беріңіз.'},{icon:Plug,title:'CRM интеграциялары',text:'Өтінімдерді әдеттегі сату жүйелерімен синхрондаңыз және коммуникация тарихын жинаңыз.'},{icon:BarChart3,title:'Аналитика',text:'Команда қай жерде жылдам жауап беретінін және қандай сценарийлер көбірек конверсия әкелетінін біліңіз.'},{icon:ShieldCheck,title:'Ресми қосылу',text:'Meta-ның Tech Provider мәртебесін қолдайтын Embedded Signup арқылы қосылу.'}]
const faqs=['WhatsApp Business API дегеніміз не?','Бөлек телефон нөмірі керек пе?','Қосылу қанша уақыт алады?','Бірнеше менеджерді қосуға бола ма?','Wabio хабарлама үлгілерін қолдай ма?','Қандай интеграциялар қолжетімді?']
const posts=['Бизнеске WhatsApp-ты ресми пайдалануды қалай бастау керек','Клиенттік қызметті автоматтандырудың 7 сценарийі','WhatsApp Business API: 2026 жылы не өзгерді','Күшті қолдау көрсету командасын қалай құру керек','Meta хабарлама үлгілері бойынша нұсқаулық','Кейс: алғашқы диалогтан қайта сатып алуға дейін']
const bentoSpan = ['lg:col-span-2 lg:row-span-2','lg:col-span-2','lg:col-span-1','lg:col-span-1','lg:col-span-2','lg:col-span-2']

function Home(){return <Shell locale="kk" schema={graph(pricingSchema('kk'), faqSchema(faqs.map(q=>({question:q, answer:FAQ_DEFAULT_ANSWER}))))}><main>

<section className="container relative grid gap-14 py-16 md:grid-cols-[1.05fr_.95fr] md:items-center md:py-24">
  <div>
    <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-xs font-semibold"><span className="size-2 rounded-full bg-primary" />Meta-ның ресми Tech Provider-і</div>
    <h1 className="max-w-3xl text-balance text-5xl font-semibold tracking-tight md:text-7xl">Бизнеске арналған WhatsApp, ол тынымсыз <span className="relative inline-block text-primary">өседі<svg className="absolute -bottom-2 left-0 w-full text-primary/50" viewBox="0 0 200 12" fill="none" preserveAspectRatio="none"><path d="M2 9C40 2 100 2 198 9" stroke="currentColor" strokeWidth="4" strokeLinecap="round"/></svg></span></h1>
    <p className="mt-7 max-w-xl text-lg leading-8 text-muted-foreground">Ресми WhatsApp Business API-ды командаңызға, CRM мен процестеріңізге қосыңыз — күрделі әзірлеусіз.</p>
    <div className="mt-8 flex flex-wrap gap-3"><Button href="/signup">WhatsApp-ты тегін қосу</Button><Button href="/kk/features" outline>Мүмкіндіктерді көру</Button></div>
    <div className="mt-9 flex items-center gap-4 text-sm text-muted-foreground">
      <div className="flex -space-x-2">
        <span className="grid size-9 place-items-center rounded-xl border-2 border-background bg-primary/25 text-xs font-bold text-primary">А</span>
        <span className="grid size-9 place-items-center rounded-xl border-2 border-background bg-muted text-xs font-bold">М</span>
        <span className="grid size-9 place-items-center rounded-xl border-2 border-background bg-primary/60 text-xs font-bold text-primary-foreground">Д</span>
      </div>
      500-ден астам команда Wabio арқылы клиенттермен байланысады
    </div>
  </div>
  <div className="relative overflow-hidden">
    <div className="pointer-events-none absolute -right-10 top-1/2 -z-10 size-[340px] -translate-y-1/2 rounded-full bg-primary/20 blur-[110px]" />
    <Image src="/wabio-hero.png" alt="Wabio — команда үшін аналитикасы мен интеграциялары бар ортақ чат" width={1448} height={1086} className="w-full md:-mr-6 md:mt-4" priority />
  </div>
</section>

<section className="border-y border-border/70 bg-card">
  <div className="container flex flex-wrap items-center justify-center gap-x-10 gap-y-4 py-7 text-sm font-semibold uppercase tracking-wider text-muted-foreground/70">
    <span>Интеграцияланады:</span>
    {['Bitrix24','amoCRM','Zapier','Google Sheets','Telegram'].map(x=><span key={x} className="text-foreground/60">{x}</span>)}
  </div>
</section>

<section className="container py-24">
  <SectionTitle eyebrow="Мүмкіндіктер" title="Бір inbox. WhatsApp-тың бүкіл күші." desc="Қарым-қатынасты, автоматтандыруды және аналитиканы қарапайым жұмыс кеңістігінде біріктіріңіз."/>
  <div className="grid auto-rows-[180px] grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
    {features.map((f,i)=><FeatureCard key={f.title} {...f} className={bentoSpan[i]}>
      {i===0 && <div className="relative mt-4 flex-1 overflow-hidden rounded-2xl">
        <Image src="/wabio-team-inbox.png" alt="Бірнеше қызметкер бір қорғалған чаттан жауап береді" fill className="object-contain" />
      </div>}
    </FeatureCard>)}
  </div>
</section>

<section className="bg-card py-24">
  <div className="container">
    <SectionTitle eyebrow="Бұл қалай жұмыс істейді" title="Идеядан алғашқы диалогқа дейін үш қадамда"/>
    <Image src="/wabio-onboarding-flow.png" alt="Тіркелу → қауіпсіз қосылу → командалық чат" width={1672} height={940} className="mx-auto mb-14 w-full max-w-3xl" />
    <div className="relative grid grid-cols-1 gap-10 md:grid-cols-3">
      <div className="absolute left-0 right-0 top-6 hidden h-px bg-border md:block" />
      {[['01','Аккаунт жасаңыз','Қысқа форманы толтырып, жұмыс нөмірін қосыңыз.'],['02','WhatsApp қосыңыз','Meta-ның ресми Embedded Signup процесінен өтіңіз.'],['03','Команданы іске қосыңыз','Әріптестеріңізді шақырып, клиенттерге жауап бере бастаңыз.']].map(([n,t,d])=>
        <div key={n} className="relative">
          <span className="relative z-10 grid size-12 place-items-center rounded-full border border-border bg-background font-display text-sm font-semibold text-primary">{n}</span>
          <h3 className="mt-6 text-xl font-semibold">{t}</h3>
          <p className="mt-2 leading-6 text-muted-foreground">{d}</p>
        </div>)}
    </div>
  </div>
</section>

<section className="container py-24">
  <SectionTitle eyebrow="Тарифтер" title="Өзіңізге қолайлы қарқыннан бастаңыз" desc="Кез келген көлемдегі команда үшін ашық шарттар."/>
  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
    {[['Старт','₸19 900','Шағын команда үшін',false],['Бизнес','₸49 900','Тұрақты ағын үшін',true],['Про','₸89 900','Ауқымды процестер үшін',false]].map(([t,p,d,rec],i)=>
      <div key={t as string} className={rec ? 'noise relative overflow-hidden rounded-[28px] bg-ink p-7 text-ink-foreground shadow-[0_32px_64px_-24px_oklch(0.15_0.02_100_/_0.5)] md:-my-4 md:py-11' : 'rounded-[28px] border border-border bg-card p-7'}>
        {rec && <span className="mb-5 inline-block rounded-full bg-primary/20 px-3 py-1 text-xs font-semibold text-primary">Танымал</span>}
        <h3 className="text-xl font-semibold">{t}</h3>
        <p className={`mt-2 text-sm ${rec ? 'text-ink-foreground/55' : 'text-muted-foreground'}`}>{d}</p>
        <div className="my-6 font-display text-3xl font-semibold tabular-nums">{p}<span className={`text-sm font-normal ${rec ? 'text-ink-foreground/55' : 'text-muted-foreground'}`}> / ай</span></div>
        <ul className="flex flex-col gap-3 text-sm">{['Ортақ inbox','Хабарлама үлгілері','Негізгі аналитика'].map(x=><li key={x} className="flex gap-2.5"><span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full ${rec?'bg-primary/25':'bg-primary/15'}`}><Check className="size-2.5 text-primary" strokeWidth={3} /></span><span className={rec ? 'text-ink-foreground/75' : 'text-muted-foreground'}>{x}</span></li>)}</ul>
        <div className="mt-7">{rec ? <Button href="/kk/pricing" dark>Толығырақ</Button> : <Button href="/kk/pricing" outline>Толығырақ</Button>}</div>
      </div>)}
  </div>
</section>

<section className="bg-card py-24">
  <div className="container">
    <SectionTitle eyebrow="Клиенттер пікірі" title="Байқалатын коммуникация"/>
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {['«Бұрын өтінімдер чаттар арасында жоғалып кететін. Енді командада бір түсінікті кезек бар.»','«Бөлек әзірлеусіз қосылдық және конверсияның қай жерде өсіп жатқанын бірден көрдік.»','«Wabio WhatsApp-тағы қолдау көрсету үшін біздің операциялық жүйемізге айналды.»'].map((x,i)=>
        <div key={x} className={`rounded-[28px] border border-border bg-background p-7 ${i===1?'md:mt-8':''}`}>
          <Quote className="mb-4 size-7 text-primary/40" fill="currentColor" strokeWidth={0} />
          <p className="leading-7">{x}</p>
          <div className="mt-7 flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-primary/15 text-xs font-bold text-primary">{['А','М','Д'][i]}</span>
            <p className="text-sm text-muted-foreground">{['Анна, e-commerce','Марат, EdTech','Дина, қызмет көрсету компаниясы'][i]}</p>
          </div>
        </div>)}
    </div>
  </div>
</section>

<section className="container py-24"><SectionTitle eyebrow="FAQ" title="Жиі қойылатын сұрақтарға жауап береміз"/><FAQ items={faqs} locale="kk"/></section>
<CTA locale="kk"/>
</main></Shell>}

function Standard({title,desc,children,schema}:{title:string;desc:string;children:React.ReactNode;schema?:object}){return <Shell locale="kk" schema={schema}><main><section className="container py-20 md:py-28"><SectionTitle eyebrow="Wabio" title={title} desc={desc}/>{children}</section></main></Shell>}
function Features(){return <Standard title="Әрбір байланыс нүктесі үшін мүмкіндіктер" desc="Сату мен қолдау процестерін ресми WhatsApp төңірегінде біріктіріңіз." schema={breadcrumbSchema([{name:'Басты бет',url:'/kk'},{name:'Мүмкіндіктер',url:'/kk/features'}])}><div className="flex flex-col gap-20">{features.map((f,i)=><div className={`grid grid-cols-1 gap-10 md:grid-cols-2 md:items-center ${i%2?'':'md:[&>div:first-child]:order-2'}`} key={f.title}><div className="grid-paper rounded-3xl p-6"><Mockup type={i===4?'analytics':'chat'} locale="kk"/></div><div><div className="mb-5 grid size-11 place-items-center rounded-2xl bg-primary/15 text-primary"><f.icon className="size-5"/></div><h2 className="text-3xl font-semibold">{f.title}</h2><p className="mt-4 leading-7 text-muted-foreground">Wabio командаға жылдамырақ жауап беруге, контекстті сақтауға және клиент жолының әрбір кезеңінде адами қарым-қатынас құруға көмектеседі.</p><p className="mt-3 leading-7 text-muted-foreground">Жұмыс процесін өзіңізге бейімдеңіз — алғашқы хабарламадан нәтиже аналитикасына дейін.</p><div className="mt-6">{checks(['Икемді рөлдер мен диалогтарды бөлу','Команда үшін дайын сценарийлер','Түсінікті өзара әрекеттесу тарихы'])}</div></div></div>)}</div><CTA locale="kk"/></Standard>}
function Pricing(){return <Standard title="Жасырын шарттарсыз тарифтер" desc="Команданыз өсетін кеңістікті таңдаңыз." schema={graph(breadcrumbSchema([{name:'Басты бет',url:'/kk'},{name:'Тарифтер',url:'/kk/pricing'}]), pricingSchema('kk'), faqSchema(['Тегін кезең бар ма?','Тарифті өзгертуге бола ма?','Қосылу құнына не кіреді?'].map(q=>({question:q, answer:FAQ_DEFAULT_ANSWER}))))}><div className="mx-auto mb-10 flex w-fit rounded-full border border-border bg-card p-1"><button className="rounded-full bg-ink px-5 py-2 text-sm text-ink-foreground">Айлық</button><button className="rounded-full px-5 py-2 text-sm transition hover:bg-muted">Жылдық <span className="text-primary">−20%</span></button></div><div className="grid grid-cols-1 gap-4 lg:grid-cols-4">{[['Старт','₸19 900',false],['Бизнес','₸49 900',true],['Про','₸89 900',false],['Enterprise','Сұраныс бойынша',false]].map(([t,p,rec],i)=><div key={t as string} className={rec ? 'noise relative overflow-hidden rounded-[28px] bg-ink p-6 text-ink-foreground shadow-[0_32px_64px_-24px_oklch(0.15_0.02_100_/_0.5)] lg:-my-4 lg:py-10' : 'rounded-[28px] border border-border bg-card p-6'}><h3 className="text-xl font-semibold">{t}</h3><p className="mt-5 font-display text-3xl font-semibold tabular-nums">{p}</p><p className={`mt-1 text-sm ${rec?'text-ink-foreground/55':'text-muted-foreground'}`}>{p==='Сұраныс бойынша'?'ірі бизнес үшін':'айына'}</p><div className="my-7"><ul className="flex flex-col gap-3 text-sm">{['Ортақ inbox','Командалық рөлдер','Хабарлама үлгілері','Аналитика және есептер'].map(x=><li key={x} className="flex gap-2.5"><span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full ${rec?'bg-primary/25':'bg-primary/15'}`}><Check className="size-2.5 text-primary" strokeWidth={3}/></span><span className={rec?'text-ink-foreground/75':'text-muted-foreground'}>{x}</span></li>)}</ul></div>{rec ? <Button href="/signup" dark>Тарифті таңдау</Button> : <Button href="/signup" outline>Тарифті таңдау</Button>}</div>)}</div><div className="mt-16 overflow-x-auto rounded-[28px] border border-border bg-card"><table className="w-full min-w-[700px] text-left text-sm"><thead><tr className="border-b border-border"><th className="p-5">Мүмкіндік</th><th>Старт</th><th>Бизнес</th><th>Про</th></tr></thead><tbody>{['Команданың ортақ диалогтары','Чат-боттар','CRM интеграциялары','Кеңейтілген аналитика'].map(x=><tr className="border-b border-border last:border-0" key={x}><td className="p-5">{x}</td><td><Check className="size-4 text-primary"/></td><td><Check className="size-4 text-primary"/></td><td><Check className="size-4 text-primary"/></td></tr>)}</tbody></table></div><div className="mt-20"><SectionTitle eyebrow="Тарифтер бойынша FAQ" title="Сұрақтарыңыз бар ма?"/><FAQ items={['Тегін кезең бар ма?','Тарифті өзгертуге бола ма?','Қосылу құнына не кіреді?']} locale="kk"/></div></Standard>}
function Integrations(){return <Standard title="Бірге жұмыс істейтін интеграциялар" desc="Әдеттегі құралдарды қосып, деректерді бір процесте жинаңыз." schema={breadcrumbSchema([{name:'Басты бет',url:'/kk'},{name:'Интеграциялар',url:'/kk/integrations'}])}><div className="grid grid-cols-1 gap-4 md:grid-cols-3">{['Bitrix24','amoCRM','Telegram','Google Sheets','Zapier','Salesforce','HubSpot','Notion','Webhook API'].map((x)=><div key={x} className="group flex flex-col rounded-[28px] border border-border bg-card p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_28px_60px_-28px_var(--primary)]"><div className="mb-5 grid size-12 place-items-center rounded-2xl bg-primary/15 text-primary"><Plug className="size-5"/></div><h3 className="font-semibold">{x}</h3><p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">Өтінімдерді, статустарды және хабарлама тарихын артық қолмен әрекетсіз тасымалдаңыз.</p><div className="mt-6"><TextLink>Толығырақ</TextLink></div></div>)}</div><div className="noise relative mt-16 overflow-hidden rounded-[28px] bg-ink p-8 text-ink-foreground md:p-12"><Code2 className="mb-5 text-primary"/><h2 className="text-3xl font-semibold">Ашық API және webhook-тар</h2><p className="mt-3 max-w-xl leading-7 text-ink-foreground/55">Дайын интеграция болмаса, құжаттама мен webhook оқиғалары арқылы өз сценарийіңізді құрастырыңыз.</p><Button href="/kk/docs" dark>Құжаттаманы қарау</Button></div></Standard>}
function Blog(){return <Standard title="Wabio блогы" desc="WhatsApp-тағы бизнес коммуникациясы туралы тәжірибе, идеялар және жаңалықтар." schema={graph(breadcrumbSchema([{name:'Басты бет',url:'/kk'},{name:'Блог',url:'/kk/blog'}]), {'@type':'ItemList', itemListElement: posts.map((title,i)=>({'@type':'ListItem', position:i+1, name:title, url:`https://wabio.kz/kk/blog/article-${i+1}`}))})}><div className="mb-8 flex flex-wrap gap-2">{['Барлығы','Тәжірибе','Кейстер','Meta жаңалықтары'].map((x,i)=><button key={x} className={`rounded-full border border-border px-4 py-2 text-sm transition ${i===0?'bg-ink text-ink-foreground':'hover:bg-muted'}`}>{x}</button>)}</div><div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">{posts.map((x,i)=><Link href={`/kk/blog/article-${i+1}`} className="group overflow-hidden rounded-[28px] border border-border bg-card transition-all duration-300 hover:-translate-y-1 hover:border-primary/30" key={x}><div className="grid-paper grid h-48 place-items-center bg-muted"><FileText className="size-8 text-primary/60"/></div><div className="p-6"><span className="text-xs font-semibold uppercase tracking-widest text-primary">{i%2?'Кейстер':'Тәжірибе'}</span><h3 className="mt-3 text-xl font-semibold transition-colors group-hover:text-primary">{x}</h3><p className="mt-3 text-sm leading-6 text-muted-foreground">Командаларға клиенттермен тиімдірек қарым-қатынас жасауға көмектесетін тәсілдердің қысқаша талдауы.</p><p className="mt-6 text-xs text-muted-foreground">2026 жылғы 21 тамыз · 6 мин</p></div></Link>)}</div></Standard>}
function Article({slug}:{slug:string[]}){const i=Number(slug[1]?.replace('article-',''))-1; const title=posts[i] ?? posts[0]; const url=`/kk/blog/article-${i+1}`; return <Standard title={title} desc="2026 жылғы 21 тамыз · Автор: Wabio · 6 минут оқу" schema={graph(breadcrumbSchema([{name:'Басты бет',url:'/kk'},{name:'Блог',url:'/kk/blog'},{name:title,url}]), articleSchema({headline:title, description:`${title} — Wabio блогындағы мақала.`, url, datePublished:'2026-08-21', inLanguage:'kk-KZ'}))}><article className="mx-auto max-w-3xl text-lg leading-8"><div className="grid-paper mb-12 grid h-64 place-items-center rounded-3xl"><MessageCircle className="size-14 text-primary"/></div><p>WhatsApp баяғыда әдеттегі байланыс арнасына айналды. Бірақ хабарламалар көбейген сайын бизнеске өсуге төтеп беретін және команданың келісілген жұмыс істеуіне көмектесетін процесс керек.</p><h2 className="mt-12 text-3xl font-semibold">Неге ресми API маңызды</h2><p className="mt-4">Ресми қосылу қарым-қатынас, диалогтарды бөлу және клиент жолын автоматтандыру үшін ашық негіз береді.</p><blockquote className="my-10 rounded-2xl border-l-4 border-primary bg-primary/10 px-6 py-5 font-display text-xl font-medium italic">Жақсы клиенттік қызмет команданың бірдей контекстті көруінен басталады.</blockquote><h3 className="mt-10 text-2xl font-semibold">Неден бастау керек</h3><ul className="mt-4 list-disc space-y-2 pl-6"><li>Рөлдер мен жауапкершілік аймақтарын анықтаңыз.</li><li>Жиі қойылатын сұрақтарды үлгілерге жинаңыз.</li><li>Жауап сапасының аналитикасын қосыңыз.</li></ul></article></Standard>}
function Partners(){return <Standard title="Wabio-мен бірге өсіңіз" desc="Агенттіктерге, интеграторларға және кеңесшілерге арналған серіктестік бағдарламасы." schema={breadcrumbSchema([{name:'Басты бет',url:'/kk'},{name:'Серіктестерге',url:'/kk/partners'}])}><div className="grid grid-cols-1 gap-12 md:grid-cols-2"><div className="noise relative overflow-hidden rounded-[28px] bg-ink p-8 text-ink-foreground"><BriefcaseBusiness className="mb-8 text-primary"/><h2 className="text-3xl font-semibold">Клиенттеріңіз үшін көбірек жасаңыз</h2><p className="mt-4 leading-7 text-ink-foreground/55">Шешімдеріңізге ресми WhatsApp қосыңыз және әрбір жазылымнан тұрақты табыс алыңыз.</p><div className="mt-8">{checks(['Клиент жазылымынан пайыз','Клиенттерді басқару кабинеті','Басым қолдау'])}</div></div><Form partner locale="kk"/></div><div className="mt-20 grid grid-cols-1 gap-5 md:grid-cols-3">{['Өтінім қалдырыңыз','Оқудан өтіңіз','Жобаларды іске қосыңыз'].map((x,i)=><div className="rounded-[28px] border border-border p-7" key={x}><span className="font-display text-primary">0{i+1}</span><h3 className="mt-8 text-xl font-semibold">{x}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">Материалдарды алыңыз, процесті баптаңыз және Wabio қолдауымен клиенттерді қосыңыз.</p></div>)}</div></Standard>}
function Contact(){return <Standard title="Міндетті бірге талқылайық" desc="Нені жақсартқыңыз келетінін айтыңыз — Wabio командасы келесі қадамды ұсынады." schema={breadcrumbSchema([{name:'Басты бет',url:'/kk'},{name:'Байланыс',url:'/kk/contact'}])}><div className="grid grid-cols-1 gap-10 md:grid-cols-2"><Form locale="kk"/><div className="flex flex-col gap-4"><div className="rounded-[28px] border border-border bg-card p-7"><h3 className="font-semibold">Байланыс</h3><p className="mt-5 text-sm leading-8 text-muted-foreground">crmbolat@outlook.com<br/>+7 (777) 000-00-00<br/>Алматы, Қазақстан</p></div><div className="grid min-h-64 place-items-center rounded-[28px] bg-muted"><MapPin className="size-10 text-primary"/></div></div></div></Standard>}
function Docs(){return <Standard title="Құжаттама" desc="Wabio API қосу және webhook оқиғаларының негіздері." schema={breadcrumbSchema([{name:'Басты бет',url:'/kk'},{name:'Құжаттама',url:'/kk/docs'}])}><div className="grid grid-cols-1 gap-8 md:grid-cols-[220px_1fr]"><aside className="flex flex-col gap-2 text-sm">{['Жұмысты бастау','Аутентификация','Хабарлама жіберу','Webhook-тар','Үлгілер'].map((x,i)=><div className={`rounded-xl px-4 py-3 ${i===0?'bg-primary/15 font-semibold text-primary':''}`} key={x}>{x}</div>)}</aside><div className="rounded-[28px] border border-border bg-card p-7"><h2 className="text-2xl font-semibold">Алғашқы хабарламаны жіберу</h2><p className="mt-4 leading-7 text-muted-foreground">Бұл мысалды интеграцияңыз үшін бастапқы нүкте ретінде пайдаланыңыз.</p><pre className="mt-8 overflow-x-auto rounded-2xl bg-ink p-5 text-sm leading-7 text-ink-foreground"><code>{`curl -X POST https://api.wabio.ru/v1/messages\\
  -H "Authorization: Bearer YOUR_TOKEN"\\
  -d '{"to":"77000000000","text":"Сәлеметсіз бе!"}'`}</code></pre></div></div></Standard>}
const privacySections:[string,string[]][]=[['1. Біз кімбіз',['Wabio ("біз", "сервис") — WhatsApp Business API-ды клиент-компанияның жұмыс кеңістігіне қосатын платформа. Осы саясат біздің қандай деректерді және қалай өңдейтінімізді сипаттайды, соның ішінде WhatsApp Business Platform (Meta Platforms, Inc.) интеграциясы аясындағы өңдеуді де қамтиды.']],['2. Біз қандай деректерді жинаймыз',['Клиент аккаунтының деректері: аты-жөні, email, компания атауы, қызметкерлердің рөлдері.','WhatsApp Business API арқылы алынатын деректер: контакт телефон нөмірлері, хабарлама мазмұны, жеткізілу және оқылу статустары, хабарлама үлгілерінің метадеректері, WhatsApp Business Account (WABA) идентификаторлары және телефон нөмірі.','Webhook техникалық деректері: Meta-дан келетін кіріс хабарламалар, хабарлама статустары және үлгі өзгерістері туралы оқиғалар.']],['3. Деректерді қалай пайдаланамыз',['Клиент командасының бірыңғай жұмыс кеңістігінде хат-хабарды көрсету үшін.','Клиент атынан үлгілік хабарламалар мен таратылымдар жіберу үшін.','Клиент баптаған чат-боттар мен автожауаптардың жұмысы үшін.','Хат-хабар аналитикасы және қызмет сапасы үшін.','Клиенттің сұрауы бойынша оның CRM жүйелерімен (Bitrix24, amoCRM және т.б.) интеграциялау үшін.']],['4. Деректерді өңдеудегі рөл',['Клиенттің соңғы пайдаланушыларының хабарламалары мен контактілеріне қатысты Wabio клиенттің тапсырмасы бойынша деректерді өңдеуші (data processor) болып табылады — өз контактілерімен хат-хабар алысу мақсаттарын дәл клиент анықтайды. Wabio WhatsApp Business Platform үшін технологиялық жеткізуші (Tech Provider) болып табылады және деректерді Meta Platforms, Inc. талаптарына сәйкес өңдейді.']],['5. Деректерді үшінші тұлғаларға беру',['Деректер WhatsApp Business API жұмысы үшін қажетті көлемде Meta Platforms, Inc.-ке беріледі.','Деректер клиент интеграциялар арқылы өз бетінше қосатын CRM жүйелеріне және басқа сервистерге берілуі мүмкін.','Біз пайдаланушылардың деректерін үшінші тұлғаларға сатпаймыз.']],['6. Деректерді сақтау және қорғау',['Деректер шектеулі қолжетімділігі бар және берілу кезінде шифрланатын серверлерде сақталады. WhatsApp Business API-ге қолжетімділік токендері қорғалған түрде сақталады және үшінші тұлғаларға берілмейді.']],['7. Пайдаланушылардың құқықтары',['Клиент төмендегі байланыс email-іне жазу арқылы өз деректеріне қолжетімділікті, оларды түзетуді немесе жоюды сұрауға құқылы. Соңғы пайдаланушылар (клиенттің контактілері) мұндай сұрауларды өз деректерінің операторы болып табылатын тиісті Wabio клиентіне тікелей жібере алады.']],['8. Мобильді қосымша',['Wabio мобильді қосымшасы (iOS және Android) сайттағыдай жұмыс аймағын көрсетеді және жоғарыда сипатталғаннан артық дерек жинамайды.','Құрылғының хабарландыру токені — жаңа хабарламалар туралы push жіберу үшін; аккаунттан шыққанда жойылады. Жауап күтіп тұрған чаттар саны — белгішедегі белгі үшін.','Камера мен фото — тек қызметкер чатқа клиентке жіберу үшін суретті өзі таңдағанда. Біз құрылғыдағы басқа фотоларға, контактілерге немесе геолокацияға қол жеткізбейміз.','Қосымшада жарнама және мінез-құлық аналитикасы жоқ. Хабарландыруларды жеткізу үшін Expo, қателерді диагностикалау үшін Sentry қолданылады; деректерді үшінші тұлғаларға сатпаймыз.']],['9. Байланыс',['Деректерді өңдеу мәселелері бойынша: crmbolat@outlook.com.']]]
const ofertaSections:[string,string[]][]=[['1. Жалпы ережелер',['Осы оферта компанияның жұмыс кеңістігіне WhatsApp Business API қосу үшін Wabio платформасына қолжетімділік беруді реттейді.']],['2. Шарттың мәні',['Wabio клиентке жазылым бойынша SaaS-платформаға қолжетімділік береді. WhatsApp-тағы хабарламалар үшін төлем (per-conversation pricing) клиентке Meta Platforms, Inc. тарапынан тікелей ұсынылады.']],['3. Тараптардың құқықтары мен міндеттері',['Клиент сервисті WhatsApp Business Platform саясатына сәйкес пайдалануға және сұратылмаған хабарламалар (спам) таратпауға міндеттенеді. Wabio сервистің қолжетімділігін және техникалық қолдауды қамтамасыз етуге міндеттенеді.']],['4. Деректерді өңдеу',['Клиенттің және оның контактілерінің деректерін өңдеу Wabio Құпиялылық саясатына сәйкес жүзеге асырылады.']],['5. Қорытынды ережелер',['Оферта клиент аккаунтты тіркеген сәттен бастап күшіне енеді және жазылымнан бас тартқанға дейін қолданылады.']]]
function Legal({privacy=false}:{privacy?:boolean}){const sections=privacy?privacySections:ofertaSections;const title=privacy?'Құпиялылық саясаты':'Жария оферта';const url=privacy?'/kk/privacy':'/kk/terms';return <Standard title={title} desc="Жаңарту күні: 2026 жылғы 26 тамыз" schema={breadcrumbSchema([{name:'Басты бет',url:'/kk'},{name:title,url}])}><article className="mx-auto max-w-3xl text-sm leading-7 text-muted-foreground">{sections.map(([title,paras])=><section className="mb-8" key={title}><h2 className="mb-2 text-xl font-semibold text-foreground">{title}</h2>{paras.map((p,i)=><p className={i?'mt-3':''} key={i}>{p}</p>)}</section>)}</article></Standard>}
function DataDeletion(){return <Standard title="Пайдаланушылар деректерін жою" desc="Жаңарту күні: 2026 жылғы 26 тамыз" schema={breadcrumbSchema([{name:'Басты бет',url:'/kk'},{name:'Деректерді жою',url:'/kk/data-deletion'}])}><article className="mx-auto max-w-3xl text-sm leading-7 text-muted-foreground"><section className="mb-8"><h2 className="mb-2 text-xl font-semibold text-foreground">Өз деректерімді қалай жоюға болады</h2><p>Егер сіз Wabio клиентінің контактісі болсаңыз (яғни Wabio пайдаланатын компаниямен WhatsApp арқылы хат алысқан болсаңыз) және деректеріңізді Wabio жүйесінен жойғыңыз келсе — тікелей осы компанияға хабарласыңыз: дәл осы компания сіздің деректеріңіздің операторы болып табылады және жоюды бастай алады.</p><p className="mt-3">Егер сіз Wabio клиенті болсаңыз (компания аккаунтының иесі) және өз компанияңыздың деректерін жойғыңыз келсе — бізге <a className="font-semibold text-primary" href="mailto:crmbolat@outlook.com">crmbolat@outlook.com</a> мекенжайына "Деректерді жою" тақырыбымен жазыңыз және компания атауы мен аккаунт email-ін көрсетіңіз.</p></section><section className="mb-8"><h2 className="mb-2 text-xl font-semibold text-foreground">Өңдеу мерзімдері</h2><p>Біз сұрау расталған сәттен бастап 30 күн ішінде деректерді жоямыз, соның ішінде WhatsApp Business API арқылы синхрондалған деректер мен қосылған CRM-интеграцияларды.</p></section></article></Standard>}
export default async function Page({params}:{params:Promise<{slug?:string[]}>}){const {slug=[]}=await params;const path='/'+slug.join('/'); if(path==='/') return <Home/>; if(path==='/features') return <Features/>; if(path==='/pricing') return <Pricing/>; if(path==='/integrations') return <Integrations/>; if(path==='/partners') return <Partners/>; if(path==='/contact') return <Contact/>; if(path==='/docs') return <Docs/>; if(path==='/terms') return <Legal/>; if(path==='/privacy') return <Legal privacy/>; if(path==='/data-deletion') return <DataDeletion/>; if(path==='/blog') return <Blog/>; if(path.startsWith('/blog/')) return <Article slug={slug}/>; if(path==='/about') return <Standard title="Біз WhatsApp-ты түсінікті етеміз" desc="Wabio миссиясы — бизнесті клиенттермен қарапайым, ресми және адамгершілікпен байланыстыру." schema={breadcrumbSchema([{name:'Басты бет',url:'/kk'},{name:'Компания туралы',url:'/kk/about'}])}><div className="grid grid-cols-1 gap-4 md:grid-cols-2">{['Қарапайымдылық','Сенімділік','Адамгершілік','Өсу'].map(x=><div className="rounded-[28px] border border-border bg-card p-8" key={x}><h3 className="text-2xl font-semibold">{x}</h3><p className="mt-3 leading-7 text-muted-foreground">Біз командаларға клиенттер мен нәтижеге назар аударуға көмектесетін құралдар жасаймыз.</p></div>)}</div><CTA locale="kk"/></Standard>; return <Shell locale="kk"><main className="grid min-h-[65vh] place-items-center px-5 text-center"><div><p className="font-display text-8xl font-semibold text-primary">404</p><h1 className="mt-4 text-3xl font-semibold">Бет табылмады</h1><p className="mt-3 text-muted-foreground">Мұндай бет әзірге жоқ сияқты.</p><div className="mt-7"><Button href="/kk">Басты бетке</Button></div></div></main></Shell>}

const PAGE_META: Record<string, { title: string; description: string }> = {
  '/': { title: 'Wabio — өсіп келе жатқан бизнеске арналған WhatsApp', description: 'Ресми WhatsApp Business API-ды командаңызға, CRM мен процестеріңізге қосыңыз — күрделі әзірлеусіз.' },
  '/features': { title: 'Мүмкіндіктер', description: 'Команда үшін ортақ inbox, автоматтандыру, боттар-тізбектер, CRM интеграциялары және аналитика — Wabio-ның WhatsApp-та клиенттермен жұмыс істеу құралдары.' },
  '/pricing': { title: 'Тарифтер', description: 'Кез келген көлемдегі команда үшін ашық тарифтер — жасырын шарттарсыз.' },
  '/integrations': { title: 'Интеграциялар', description: 'Bitrix24, amoCRM, Telegram, Google Sheets, Zapier және басқа сервистерді Wabio-ға қосыңыз.' },
  '/partners': { title: 'Серіктестік бағдарламасы', description: 'Клиенттерді Wabio арқылы ресми WhatsApp Business API-ға қосыңыз және әр жазылымнан тұрақты кіріс алыңыз.' },
  '/contact': { title: 'Байланыс', description: 'Wabio командасымен байланысыңыз — міндетіңізді айтыңыз, келесі қадамды ұсынамыз.' },
  '/docs': { title: 'API құжаттамасы', description: 'Әзірлеушілерге арналған Wabio API мен вебхук оқиғаларының негіздері.' },
  '/terms': { title: 'Жария оферта', description: 'Wabio платформасына қолжетімділік беру шарттары.' },
  '/privacy': { title: 'Құпиялылық саясаты', description: 'Wabio қандай деректерді және қалай өңдейтіні — WhatsApp Business Platform интеграциясын қоса.' },
  '/data-deletion': { title: 'Пайдаланушы деректерін жою', description: 'Wabio жүйесінен деректеріңізді қалай жоюға болады.' },
  '/about': { title: 'Компания туралы', description: 'Wabio миссиясы — бизнесті клиенттермен қарапайым, ресми және адами түрде байланыстыру.' },
  '/blog': { title: 'Блог', description: 'WhatsApp-та бизнес коммуникациясы туралы практика, идеялар және жаңалықтар.' },
}

export async function generateMetadata({ params }: { params: Promise<{ slug?: string[] }> }): Promise<Metadata> {
  const { slug = [] } = await params
  const path = '/' + slug.join('/')

  if (slug[0] === 'blog' && slug.length > 1) {
    const i = Number(slug[1]?.replace('article-', '')) - 1
    const title = posts[i]
    if (title) return { title, description: `${title} — Wabio блогындағы мақала.`, alternates: { canonical: `/kk${path}` } }
  }

  const meta = PAGE_META[path]
  if (!meta) return { title: 'Бет табылмады', robots: { index: false } }
  const ruPath = path === '/' ? '/' : path
  return {
    title: path === '/' ? { absolute: meta.title } : meta.title,
    description: meta.description,
    alternates: { canonical: path === '/' ? '/kk' : `/kk${path}`, languages: { ru: ruPath } },
  }
}

export async function generateStaticParams() {
  return MARKETING_SLUGS.map((slug) => ({ slug }))
}
export const dynamic = 'force-static'
