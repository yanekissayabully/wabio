import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, BarChart3, Bot, BriefcaseBusiness, Check, Code2, FileText, MapPin, MessageCircle, Plug, Quote, Send, ShieldCheck, Users } from 'lucide-react'
import { Button, CTA, Eyebrow, FeatureCard, FAQ, Form, Mockup, SectionTitle, Shell, TextLink, checks } from '@/components/site'
import { PricingCalculator } from '@/components/pricing-calculator'
import { PRICING_FAQ, homeTiers } from '@/lib/pricing-text'
import { MARKETING_SLUGS } from '@/lib/site-routes'
import { articleSchema, breadcrumbSchema, faqSchema, graph, pricingSchema } from '@/lib/schema'

const FAQ_DEFAULT_ANSWER = 'Wabio helps businesses connect the official WhatsApp Business API, organize conversations across their teams, and automate responses. Exact terms depend on your plan and use case.'

// English version of the marketing site — mirrors app/[[...slug]]/page.tsx
// (same structure, components, and styles — only the content is translated and links
// point to /en/...). A separate page tree rather than runtime switching,
// because the pages are static (generateStaticParams) — this keeps them
// fast in both languages, without client-side text flicker after hydration.
const features = [{icon:Users,title:'Shared team inbox',text:'All conversations in one place. Assign owners, leave notes, and keep the context.'},{icon:Send,title:'Broadcasts and templates',text:'Send useful messages using approved templates and bring customers back into the conversation.'},{icon:Bot,title:'Chatbots and auto-replies',text:'Automate the first steps of the customer journey and hand the conversation to a manager at the right moment.'},{icon:Plug,title:'CRM integrations',text:'Sync leads with your usual sales tools and keep a complete communication history.'},{icon:BarChart3,title:'Analytics',text:'See where your team responds fastest and which workflows drive more conversions.'},{icon:ShieldCheck,title:'Official connection',text:'Connect through Embedded Signup, backed by Meta Tech Provider status.'}]
const faqs=['What is the WhatsApp Business API?','Do I need a separate phone number?','How long does setup take?','Can I add multiple managers?','Does Wabio support message templates?','Which integrations are available?']
const posts=['How to start using WhatsApp officially for your business','7 ways to automate customer service','WhatsApp Business API: What changed in 2026','How to build a strong customer support team','A guide to Meta message templates','Case study: From the first conversation to a repeat purchase']
const bentoSpan = ['lg:col-span-2 lg:row-span-2','lg:col-span-2','lg:col-span-1','lg:col-span-1','lg:col-span-2','lg:col-span-2']

function Home(){return <Shell locale="en" schema={graph(pricingSchema('en'), faqSchema(faqs.map(q=>({question:q, answer:FAQ_DEFAULT_ANSWER}))))}><main>

<section className="container relative grid gap-14 py-16 md:grid-cols-[1.05fr_.95fr] md:items-center md:py-24">
  <div>
    <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-xs font-semibold"><span className="size-2 rounded-full bg-primary" />Official Meta Tech Provider</div>
    <h1 className="max-w-3xl text-balance text-5xl font-semibold tracking-tight md:text-7xl">WhatsApp for business that never stops <span className="relative inline-block text-primary">growing<svg className="absolute -bottom-2 left-0 w-full text-primary/50" viewBox="0 0 200 12" fill="none" preserveAspectRatio="none"><path d="M2 9C40 2 100 2 198 9" stroke="currentColor" strokeWidth="4" strokeLinecap="round"/></svg></span></h1>
    <p className="mt-7 max-w-xl text-lg leading-8 text-muted-foreground">Connect the official WhatsApp Business API to your team, CRM, and workflows — without complex development.</p>
    <div className="mt-8 flex flex-wrap gap-3"><Button href="/signup">Connect WhatsApp for free</Button><Button href="/en/features" outline>Explore features</Button></div>
    <div className="mt-9 flex items-center gap-4 text-sm text-muted-foreground">
      <div className="flex -space-x-2">
        <span className="grid size-9 place-items-center rounded-xl border-2 border-background bg-primary/25 text-xs font-bold text-primary">A</span>
        <span className="grid size-9 place-items-center rounded-xl border-2 border-background bg-muted text-xs font-bold">M</span>
        <span className="grid size-9 place-items-center rounded-xl border-2 border-background bg-primary/60 text-xs font-bold text-primary-foreground">D</span>
      </div>
      More than 500 teams connect with customers through Wabio
    </div>
  </div>
  <div className="relative overflow-hidden">
    <div className="pointer-events-none absolute -right-10 top-1/2 -z-10 size-[340px] -translate-y-1/2 rounded-full bg-primary/20 blur-[110px]" />
    <Image src="/wabio-hero.png" alt="Wabio — a shared team inbox with analytics and integrations" width={1448} height={1086} className="w-full md:-mr-6 md:mt-4" priority />
  </div>
</section>

<section className="border-y border-border/70 bg-card">
  <div className="container flex flex-wrap items-center justify-center gap-x-10 gap-y-4 py-7 text-sm font-semibold uppercase tracking-wider text-muted-foreground/70">
    <span>Integrates with:</span>
    {['Bitrix24','amoCRM','Zapier','Google Sheets','Telegram'].map(x=><span key={x} className="text-foreground/60">{x}</span>)}
  </div>
</section>

<section className="container py-24">
  <SectionTitle eyebrow="Features" title="One inbox. The full power of WhatsApp." desc="Bring communication, automation, and analytics together in one simple workspace."/>
  <div className="grid auto-rows-[180px] grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
    {features.map((f,i)=><FeatureCard key={f.title} {...f} className={bentoSpan[i]}>
      {i===0 && <div className="relative mt-4 flex-1 overflow-hidden rounded-2xl">
        <Image src="/wabio-team-inbox.png" alt="Multiple team members replying from one secure inbox" fill className="object-contain" />
      </div>}
    </FeatureCard>)}
  </div>
</section>

<section className="bg-card py-24">
  <div className="container">
    <SectionTitle eyebrow="How it works" title="From idea to your first conversation in three steps"/>
    <Image src="/wabio-onboarding-flow.png" alt="Sign up → secure connection → team inbox" width={1672} height={940} className="mx-auto mb-14 w-full max-w-3xl" />
    <div className="relative grid grid-cols-1 gap-10 md:grid-cols-3">
      <div className="absolute left-0 right-0 top-6 hidden h-px bg-border md:block" />
      {[['01','Create an account','Fill out a short form and add your business number.'],['02','Connect WhatsApp','Complete Meta’s official Embedded Signup process.'],['03','Get your team started','Invite your colleagues and start replying to customers.']].map(([n,t,d])=>
        <div key={n} className="relative">
          <span className="relative z-10 grid size-12 place-items-center rounded-full border border-border bg-background font-display text-sm font-semibold text-primary">{n}</span>
          <h3 className="mt-6 text-xl font-semibold">{t}</h3>
          <p className="mt-2 leading-6 text-muted-foreground">{d}</p>
        </div>)}
    </div>
  </div>
</section>

<section className="container py-24">
  <SectionTitle eyebrow="Pricing" title="Start at a pace that works for you" desc="₸4,900 per employee per month, plus the options you need. Calculate your exact price with the calculator."/>
  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
    {homeTiers('en').map(({name:t,price:p,desc:d,rec,features})=>
      <div key={t as string} className={rec ? 'noise relative overflow-hidden rounded-[28px] bg-ink p-7 text-ink-foreground shadow-[0_32px_64px_-24px_oklch(0.15_0.02_100_/_0.5)] md:-my-4 md:py-11' : 'rounded-[28px] border border-border bg-card p-7'}>
        {rec && <span className="mb-5 inline-block rounded-full bg-primary/20 px-3 py-1 text-xs font-semibold text-primary">Popular</span>}
        <h3 className="text-xl font-semibold">{t}</h3>
        <p className={`mt-2 text-sm ${rec ? 'text-ink-foreground/55' : 'text-muted-foreground'}`}>{d}</p>
        <div className="my-6 font-display text-3xl font-semibold tabular-nums">{p}<span className={`text-sm font-normal ${rec ? 'text-ink-foreground/55' : 'text-muted-foreground'}`}> / month</span></div>
        <ul className="flex flex-col gap-3 text-sm">{features.map(x=><li key={x} className="flex gap-2.5"><span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full ${rec?'bg-primary/25':'bg-primary/15'}`}><Check className="size-2.5 text-primary" strokeWidth={3} /></span><span className={rec ? 'text-ink-foreground/75' : 'text-muted-foreground'}>{x}</span></li>)}</ul>
        <div className="mt-7">{rec ? <Button href="/en/pricing" dark>Learn more</Button> : <Button href="/en/pricing" outline>Learn more</Button>}</div>
      </div>)}
  </div>
</section>

<section className="bg-card py-24">
  <div className="container">
    <SectionTitle eyebrow="Customer stories" title="Communication that makes a difference"/>
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {['“Leads used to get lost across chats. Now the team has one clear queue.”','“We connected without custom development and could immediately see where conversions were growing.”','“Wabio has become our operating system for WhatsApp support.”'].map((x,i)=>
        <div key={x} className={`rounded-[28px] border border-border bg-background p-7 ${i===1?'md:mt-8':''}`}>
          <Quote className="mb-4 size-7 text-primary/40" fill="currentColor" strokeWidth={0} />
          <p className="leading-7">{x}</p>
          <div className="mt-7 flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-primary/15 text-xs font-bold text-primary">{['A','M','D'][i]}</span>
            <p className="text-sm text-muted-foreground">{['Anna, e-commerce','Marat, EdTech','Dina, services company'][i]}</p>
          </div>
        </div>)}
    </div>
  </div>
</section>

<section className="container py-24"><SectionTitle eyebrow="FAQ" title="Answers to frequently asked questions"/><FAQ items={faqs} locale="en"/></section>
<CTA locale="en"/>
</main></Shell>}

function Standard({title,desc,children,schema}:{title:string;desc:string;children:React.ReactNode;schema?:object}){return <Shell locale="en" schema={schema}><main><section className="container py-20 md:py-28"><SectionTitle eyebrow="Wabio" title={title} desc={desc}/>{children}</section></main></Shell>}
function Features(){return <Standard title="Features for every customer touchpoint" desc="Bring your sales and support workflows together around official WhatsApp." schema={breadcrumbSchema([{name:'Home',url:'/en'},{name:'Features',url:'/en/features'}])}><div className="flex flex-col gap-20">{features.map((f,i)=><div className={`grid grid-cols-1 gap-10 md:grid-cols-2 md:items-center ${i%2?'':'md:[&>div:first-child]:order-2'}`} key={f.title}><div className="grid-paper rounded-3xl p-6"><Mockup type={i===4?'analytics':'chat'} locale="en"/></div><div><div className="mb-5 grid size-11 place-items-center rounded-2xl bg-primary/15 text-primary"><f.icon className="size-5"/></div><h2 className="text-3xl font-semibold">{f.title}</h2><p className="mt-4 leading-7 text-muted-foreground">Wabio helps your team respond faster, retain context, and build human connections at every stage of the customer journey.</p><p className="mt-3 leading-7 text-muted-foreground">Make the workflow your own — from the first message to performance analytics.</p><div className="mt-6">{checks(['Flexible roles and conversation assignments','Ready-to-use team workflows','Clear interaction history'])}</div></div></div>)}</div><CTA locale="en"/></Standard>}
function Pricing(){return <Standard title="Pay only for what you use" desc="Per-employee pricing plus the options you need. The price shown here is the price on your invoice." schema={graph(breadcrumbSchema([{name:'Home',url:'/en'},{name:'Pricing',url:'/en/pricing'}]), pricingSchema('en'), faqSchema(PRICING_FAQ.en.map(([question,answer])=>({question, answer}))))}><PricingCalculator locale="en"/><div className="mt-20"><SectionTitle eyebrow="Pricing FAQ" title="Have questions?"/><FAQ items={PRICING_FAQ.en.map(([q])=>q)} answers={PRICING_FAQ.en.map(([,a])=>a)} locale="en"/></div></Standard>}
function Integrations(){return <Standard title="Integrations that work together" desc="Connect your usual tools and bring your data together in one workflow." schema={breadcrumbSchema([{name:'Home',url:'/en'},{name:'Integrations',url:'/en/integrations'}])}><div className="grid grid-cols-1 gap-4 md:grid-cols-3">{['Bitrix24','amoCRM','Telegram','Google Sheets','Zapier','Salesforce','HubSpot','Notion','Webhook API'].map((x)=><div key={x} className="group flex flex-col rounded-[28px] border border-border bg-card p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_28px_60px_-28px_var(--primary)]"><div className="mb-5 grid size-12 place-items-center rounded-2xl bg-primary/15 text-primary"><Plug className="size-5"/></div><h3 className="font-semibold">{x}</h3><p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">Move leads, statuses, and message history without unnecessary manual work.</p><div className="mt-6"><TextLink>Learn more</TextLink></div></div>)}</div><div className="noise relative mt-16 overflow-hidden rounded-[28px] bg-ink p-8 text-ink-foreground md:p-12"><Code2 className="mb-5 text-primary"/><h2 className="text-3xl font-semibold">Open API and webhooks</h2><p className="mt-3 max-w-xl leading-7 text-ink-foreground/55">If a ready-made integration isn’t available, build your own workflow with our documentation and webhook events.</p><Button href="/en/docs" dark>View documentation</Button></div></Standard>}
function Blog(){return <Standard title="The Wabio blog" desc="Insights, ideas, and news about business communication on WhatsApp." schema={graph(breadcrumbSchema([{name:'Home',url:'/en'},{name:'Blog',url:'/en/blog'}]), {'@type':'ItemList', itemListElement: posts.map((title,i)=>({'@type':'ListItem', position:i+1, name:title, url:`https://wabio.kz/en/blog/article-${i+1}`}))})}><div className="mb-8 flex flex-wrap gap-2">{['All','Insights','Case studies','Meta news'].map((x,i)=><button key={x} className={`rounded-full border border-border px-4 py-2 text-sm transition ${i===0?'bg-ink text-ink-foreground':'hover:bg-muted'}`}>{x}</button>)}</div><div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">{posts.map((x,i)=><Link href={`/en/blog/article-${i+1}`} className="group overflow-hidden rounded-[28px] border border-border bg-card transition-all duration-300 hover:-translate-y-1 hover:border-primary/30" key={x}><div className="grid-paper grid h-48 place-items-center bg-muted"><FileText className="size-8 text-primary/60"/></div><div className="p-6"><span className="text-xs font-semibold uppercase tracking-widest text-primary">{i%2?'Case studies':'Insights'}</span><h3 className="mt-3 text-xl font-semibold transition-colors group-hover:text-primary">{x}</h3><p className="mt-3 text-sm leading-6 text-muted-foreground">A brief look at practical ways to help teams communicate with customers more effectively.</p><p className="mt-6 text-xs text-muted-foreground">August 21, 2026 · 6 min read</p></div></Link>)}</div></Standard>}
function Article({slug}:{slug:string[]}){const i=Number(slug[1]?.replace('article-',''))-1; const title=posts[i] ?? posts[0]; const url=`/en/blog/article-${i+1}`; return <Standard title={title} desc="August 21, 2026 · By Wabio · 6 min read" schema={graph(breadcrumbSchema([{name:'Home',url:'/en'},{name:'Blog',url:'/en/blog'},{name:title,url}]), articleSchema({headline:title, description:`${title} — an article on the Wabio blog.`, url, datePublished:'2026-08-21', inLanguage:'kk-KZ'}))}><article className="mx-auto max-w-3xl text-lg leading-8"><div className="grid-paper mb-12 grid h-64 place-items-center rounded-3xl"><MessageCircle className="size-14 text-primary"/></div><p>WhatsApp has long been a familiar communication channel. But as message volumes grow, businesses need a process that can scale and help their teams work in sync.</p><h2 className="mt-12 text-3xl font-semibold">Why the official API matters</h2><p className="mt-4">An official connection provides an open foundation for communication, conversation assignment, and automating the customer journey.</p><blockquote className="my-10 rounded-2xl border-l-4 border-primary bg-primary/10 px-6 py-5 font-display text-xl font-medium italic">Great customer service starts with everyone on the team having the same context.</blockquote><h3 className="mt-10 text-2xl font-semibold">Where to start</h3><ul className="mt-4 list-disc space-y-2 pl-6"><li>Define roles and areas of responsibility.</li><li>Collect frequently asked questions into templates.</li><li>Track response quality with analytics.</li></ul></article></Standard>}
function Partners(){return <Standard title="Grow with Wabio" desc="A partnership program for agencies, integrators, and consultants." schema={breadcrumbSchema([{name:'Home',url:'/en'},{name:'For partners',url:'/en/partners'}])}><div className="grid grid-cols-1 gap-12 md:grid-cols-2"><div className="noise relative overflow-hidden rounded-[28px] bg-ink p-8 text-ink-foreground"><BriefcaseBusiness className="mb-8 text-primary"/><h2 className="text-3xl font-semibold">Deliver more for your clients</h2><p className="mt-4 leading-7 text-ink-foreground/55">Add official WhatsApp to your solutions and earn recurring revenue from every subscription.</p><div className="mt-8">{checks(['Percentage of client subscriptions','Client management portal','Priority support'])}</div></div><Form partner locale="en"/></div><div className="mt-20 grid grid-cols-1 gap-5 md:grid-cols-3">{['Submit an application','Complete onboarding','Launch projects'].map((x,i)=><div className="rounded-[28px] border border-border p-7" key={x}><span className="font-display text-primary">0{i+1}</span><h3 className="mt-8 text-xl font-semibold">{x}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">Get the materials, set up your workflow, and connect clients with support from Wabio.</p></div>)}</div></Standard>}
function Contact(){return <Standard title="Let’s discuss what you need" desc="Tell us what you’d like to improve, and the Wabio team will suggest the next step." schema={breadcrumbSchema([{name:'Home',url:'/en'},{name:'Contact',url:'/en/contact'}])}><div className="grid grid-cols-1 gap-10 md:grid-cols-2"><Form locale="en"/><div className="flex flex-col gap-4"><div className="rounded-[28px] border border-border bg-card p-7"><h3 className="font-semibold">Contact</h3><p className="mt-5 text-sm leading-8 text-muted-foreground">crmbolat@outlook.com<br/><a href="tel:+77006922481" className="hover:text-foreground">+7 (700) 692-24-81</a><br/>Almaty, Kazakhstan</p></div><div className="grid min-h-64 place-items-center rounded-[28px] bg-muted"><MapPin className="size-10 text-primary"/></div></div></div></Standard>}
function Docs(){return <Standard title="Documentation" desc="An introduction to the Wabio API and webhook events." schema={breadcrumbSchema([{name:'Home',url:'/en'},{name:'Documentation',url:'/en/docs'}])}><div className="grid grid-cols-1 gap-8 md:grid-cols-[220px_1fr]"><aside className="flex flex-col gap-2 text-sm">{['Getting started','Authentication','Sending messages','Webhooks','Templates'].map((x,i)=><div className={`rounded-xl px-4 py-3 ${i===0?'bg-primary/15 font-semibold text-primary':''}`} key={x}>{x}</div>)}</aside><div className="rounded-[28px] border border-border bg-card p-7"><h2 className="text-2xl font-semibold">Send your first message</h2><p className="mt-4 leading-7 text-muted-foreground">Use this example as a starting point for your integration.</p><pre className="mt-8 overflow-x-auto rounded-2xl bg-ink p-5 text-sm leading-7 text-ink-foreground"><code>{`curl -X POST https://api.wabio.ru/v1/messages\\
  -H "Authorization: Bearer YOUR_TOKEN"\\
  -d '{"to":"77000000000","text":"Hello!"}'`}</code></pre></div></div></Standard>}
const privacySections:[string,string[]][]=[['1. Who we are',['Wabio (“we,” “us,” or the “Service”) is a platform that connects the WhatsApp Business API to a client company’s workspace. This policy describes what data we process and how we process it, including processing in connection with the WhatsApp Business Platform (Meta Platforms, Inc.) integration.']],['2. What data we collect',['Client account data: full name, email address, company name, and employee roles.','Data received through the WhatsApp Business API: contact phone numbers, message content, delivery and read statuses, message template metadata, WhatsApp Business Account (WABA) IDs, and phone numbers.','Webhook technical data: events received from Meta about incoming messages, message statuses, and template changes.']],['3. How we use data',['To display correspondence in a unified workspace for the client’s team.','To send template messages and broadcasts on behalf of the client.','To operate chatbots and auto-replies configured by the client.','For correspondence analytics and service quality.','To integrate with the client’s CRM systems (Bitrix24, amoCRM, and others) at the client’s request.']],['4. Our role in data processing',['Wabio acts as a data processor on the client’s instructions with respect to messages and contacts belonging to the client’s end users — the client alone determines the purposes of correspondence with its contacts. Wabio is a Tech Provider for the WhatsApp Business Platform and processes data in accordance with the requirements of Meta Platforms, Inc.']],['5. Sharing data with third parties',['Data is shared with Meta Platforms, Inc. to the extent necessary to operate the WhatsApp Business API.','Data may be shared with CRM systems and other services that the client independently connects through integrations.','We do not sell users’ data to third parties.']],['6. Data storage and security',['Data is stored on servers with restricted access and is encrypted in transit. Access tokens for the WhatsApp Business API are stored securely and are not shared with third parties.']],['7. User rights',['The client may request access to, correction of, or deletion of its data by writing to the contact email below. End users (the client’s contacts) may send such requests directly to the relevant Wabio client, which is the controller of their data.']],['8. Mobile app',['The Wabio mobile app (iOS and Android) displays the same workspace as the website and does not collect any data beyond what is described above.','Device notification token — used to send push notifications about new messages; deleted when you sign out of your account. The number of chats awaiting a reply — used for the app icon badge.','Camera, photos, and microphone — used only when an employee takes or selects a photo to send to a client in a chat, or records a voice message. Recording occurs only while the record button is pressed. We do not access other photos, contacts, or location data on the device.','The app does not use advertising or behavioral analytics. Expo is used to deliver notifications, and Sentry is used to diagnose errors; we do not sell data to third parties.']],['9. Contact',['For questions about data processing: crmbolat@outlook.com.']]]
const ofertaSections:[string,string[]][]=[['1. General provisions',['This offer governs the provision of access to the Wabio platform for connecting the WhatsApp Business API to a company workspace.']],['2. Subject of the agreement',['Wabio provides the client with subscription-based access to the SaaS platform. Charges for WhatsApp messages (per-conversation pricing) are billed directly to the client by Meta Platforms, Inc.']],['3. Rights and obligations of the parties',['The client agrees to use the Service in accordance with the WhatsApp Business Platform policy and not to send unsolicited messages (spam). Wabio agrees to ensure the availability of the Service and provide technical support.']],['4. Data processing',['The client’s data and its contacts’ data are processed in accordance with Wabio’s Privacy Policy.']],['5. Final provisions',['This offer takes effect when the client registers an account and remains in effect until the subscription is canceled.']]]
function Legal({privacy=false}:{privacy?:boolean}){const sections=privacy?privacySections:ofertaSections;const title=privacy?'Privacy Policy':'Public Offer';const url=privacy?'/en/privacy':'/en/terms';return <Standard title={title} desc="Last updated: August 26, 2026" schema={breadcrumbSchema([{name:'Home',url:'/en'},{name:title,url}])}><article className="mx-auto max-w-3xl text-sm leading-7 text-muted-foreground"><p className="mb-8">This is a translation for convenience; in case of discrepancies the Russian version prevails.</p>{sections.map(([title,paras])=><section className="mb-8" key={title}><h2 className="mb-2 text-xl font-semibold text-foreground">{title}</h2>{paras.map((p,i)=><p className={i?'mt-3':''} key={i}>{p}</p>)}</section>)}</article></Standard>}
function DataDeletion(){return <Standard title="User Data Deletion" desc="Last updated: August 26, 2026" schema={breadcrumbSchema([{name:'Home',url:'/en'},{name:'Data deletion',url:'/en/data-deletion'}])}><article className="mx-auto max-w-3xl text-sm leading-7 text-muted-foreground"><section className="mb-8"><h2 className="mb-2 text-xl font-semibold text-foreground">Deleting an employee account</h2><p>A company employee can delete their own account: in the Wabio app or on the website, open Settings, select “Delete account,” and confirm the action. Access is revoked immediately, the company owner and administrators are notified, and the account data is permanently deleted after 14 days. You can cancel the deletion during this period by writing to <a className="font-semibold text-primary" href="mailto:crmbolat@outlook.com">crmbolat@outlook.com</a>.</p><p className="mt-3">An owner whose company has other employees must first transfer the owner role. If the owner is the company’s only employee, deleting the account also deletes the entire company: correspondence, deals, and the connected WhatsApp number.</p></section><section className="mb-8"><h2 className="mb-2 text-xl font-semibold text-foreground">How to delete my data</h2><p>If you are a contact of a Wabio client (that is, if you have exchanged WhatsApp messages with a company that uses Wabio) and want your data deleted from Wabio, contact that company directly: it is the controller of your data and can initiate its deletion.</p><p className="mt-3">If you are a Wabio client (the owner of a company account) and want to delete your company’s data, write to us at <a className="font-semibold text-primary" href="mailto:crmbolat@outlook.com">crmbolat@outlook.com</a> with the subject “Data deletion” and include your company name and account email address.</p></section><section className="mb-8"><h2 className="mb-2 text-xl font-semibold text-foreground">Processing time</h2><p>We delete data within 30 days of confirming the request, including data synchronized through the WhatsApp Business API and connected CRM integrations.</p></section></article></Standard>}
export default async function Page({params}:{params:Promise<{slug?:string[]}>}){const {slug=[]}=await params;const path='/'+slug.join('/'); if(path==='/') return <Home/>; if(path==='/features') return <Features/>; if(path==='/pricing') return <Pricing/>; if(path==='/integrations') return <Integrations/>; if(path==='/partners') return <Partners/>; if(path==='/contact') return <Contact/>; if(path==='/docs') return <Docs/>; if(path==='/terms') return <Legal/>; if(path==='/privacy') return <Legal privacy/>; if(path==='/data-deletion') return <DataDeletion/>; if(path==='/blog') return <Blog/>; if(path.startsWith('/blog/')) return <Article slug={slug}/>; if(path==='/about') return <Standard title="We make WhatsApp simple" desc="Wabio’s mission is to help businesses connect with customers in a simple, official, and human way." schema={breadcrumbSchema([{name:'Home',url:'/en'},{name:'About us',url:'/en/about'}])}><div className="grid grid-cols-1 gap-4 md:grid-cols-2">{['Simplicity','Reliability','Human connection','Growth'].map(x=><div className="rounded-[28px] border border-border bg-card p-8" key={x}><h3 className="text-2xl font-semibold">{x}</h3><p className="mt-3 leading-7 text-muted-foreground">We build tools that help teams focus on customers and results.</p></div>)}</div><CTA locale="en"/></Standard>; return <Shell locale="en"><main className="grid min-h-[65vh] place-items-center px-5 text-center"><div><p className="font-display text-8xl font-semibold text-primary">404</p><h1 className="mt-4 text-3xl font-semibold">Page not found</h1><p className="mt-3 text-muted-foreground">It looks like this page doesn’t exist yet.</p><div className="mt-7"><Button href="/en">Home</Button></div></div></main></Shell>}

const PAGE_META: Record<string, { title: string; description: string }> = {
  '/': { title: 'Wabio — WhatsApp for growing businesses', description: 'Connect the official WhatsApp Business API to your team, CRM, and workflows — without complex development.' },
  '/features': { title: 'Features', description: 'A shared team inbox, automation, chatbot workflows, CRM integrations, and analytics — Wabio tools for managing customer conversations on WhatsApp.' },
  '/pricing': { title: 'Pricing', description: 'Transparent plans for teams of any size — with no hidden terms.' },
  '/integrations': { title: 'Integrations', description: 'Connect Bitrix24, amoCRM, Telegram, Google Sheets, Zapier, and other services to Wabio.' },
  '/partners': { title: 'Partner program', description: 'Connect clients to the official WhatsApp Business API through Wabio and earn recurring revenue from every subscription.' },
  '/contact': { title: 'Contact', description: 'Get in touch with the Wabio team — tell us what you need, and we’ll suggest the next step.' },
  '/docs': { title: 'API documentation', description: 'An introduction to the Wabio API and webhook events for developers.' },
  '/terms': { title: 'Public Offer', description: 'Terms for accessing the Wabio platform.' },
  '/privacy': { title: 'Privacy Policy', description: 'What data Wabio processes and how, including the WhatsApp Business Platform integration.' },
  '/data-deletion': { title: 'User data deletion', description: 'How to delete your data from Wabio.' },
  '/about': { title: 'About us', description: 'Wabio’s mission is to help businesses connect with customers in a simple, official, and human way.' },
  '/blog': { title: 'Blog', description: 'Practical advice, ideas, and news about business communication on WhatsApp.' },
}

export async function generateMetadata({ params }: { params: Promise<{ slug?: string[] }> }): Promise<Metadata> {
  const { slug = [] } = await params
  const path = '/' + slug.join('/')

  if (slug[0] === 'blog' && slug.length > 1) {
    const i = Number(slug[1]?.replace('article-', '')) - 1
    const title = posts[i]
    if (title) return { title, description: `${title} — an article on the Wabio blog.`, alternates: { canonical: `/en${path}` } }
  }

  const meta = PAGE_META[path]
  if (!meta) return { title: 'Page not found', robots: { index: false } }
  const ruPath = path === '/' ? '/' : path
  return {
    title: path === '/' ? { absolute: meta.title } : meta.title,
    description: meta.description,
    alternates: { canonical: path === '/' ? '/en' : `/en${path}`, languages: { ru: ruPath, kk: path === '/' ? '/kk' : `/kk${path}` } },
  }
}

export async function generateStaticParams() {
  return MARKETING_SLUGS.map((slug) => ({ slug }))
}
export const dynamic = 'force-static'
