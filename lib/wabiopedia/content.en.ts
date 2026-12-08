// English version of Wabiopedia — a mirror of lib/wabiopedia/content.ts (same chapter and article slugs, so
// /wabiopedia/..., /kk/wabiopedia/... and /en/wabiopedia/... point to each other). The product interface itself is in
// Russian and Kazakh, so menu paths keep the original Russian label in parentheses. Screenshots are the Russian UI.
import type { Chapter, Block, SearchEntry } from './content'
import { mergeChapters } from './content.extra'
import { extraArticlesEn, extraChaptersEn } from './content.extra.en'

const chaptersEnBase: Chapter[] = [
  // ───────────────────────────── 1. Introduction ─────────────────────────────
  {
    slug: 'intro',
    title: 'Introduction',
    desc: 'What Wabio is and how the documentation is organized',
    icon: 'BookOpen',
    articles: [
      {
        slug: 'what-is-wabio',
        title: 'What Is Wabio',
        summary: 'An overview of the platform: who it’s for, what problems it solves, and what it includes.',
        blocks: [
          ['p', 'Wabio is a CRM for communicating with customers on WhatsApp through the official WhatsApp Business API (Meta Cloud API). In simple terms, you connect your company’s work WhatsApp number, and then manage all conversations, deals, automation, and analytics in one workspace instead of using the WhatsApp app on someone’s personal phone.'],
          ['p', 'Wabio addresses three common problems businesses face when WhatsApp becomes their main sales and support channel:'],
          ['list', [
            'Conversations are scattered across employees’ personal phones. When a manager leaves, the conversation history and customer contacts can disappear with them.',
            'It’s hard to tell who on the team is replying to whom and when, and inquiries get lost between chats.',
            'There’s no data on how many conversations happen each day, what the sales conversion rate is, or who on the team responds fastest.',
          ]],
          ['p', 'The platform’s main sections address all of these challenges:'],
          ['table',
            ['Section', 'What it does'],
            [
              ['Chats (Inbox)', 'A shared inbox for all company conversations on WhatsApp, Instagram, and Telegram—with assignments, folders, and notes.'],
              ['Deals (CRM)', 'A Kanban-style sales pipeline: turn any conversation into a deal and move it through the stages until it’s paid.'],
              ['Automation', 'Simple rules (“if someone writes a word, send a reply”) and visual bot flows for multistep scenarios.'],
              ['Team', 'Roles and access permissions, distribution of new conversations among employees, and work schedules.'],
              ['AI', 'Reply drafts, summaries, voice message transcription, an AI sales assistant that replies at night, and evaluations of manager conversations.'],
              ['Catalog and documents', 'Product and service pricing, a WhatsApp catalog, invoices and contracts signed in chat, Kaspi payments, and orders.'],
              ['Analytics', 'Charts for messages, the sales pipeline, and team performance.'],
              ['Settings', 'Contact import and export, message templates, interface language, and account information.'],
            ],
          ],
          ['note', 'Wabio is an official Meta Tech Provider. This means WhatsApp is connected through Meta’s official process (Embedded Signup), not through unofficial or gray-market methods of connecting WhatsApp to a CRM that could get your number blocked.'],
          ['h2', 'How to read this documentation'],
          ['p', 'The Wabio Knowledge Base is organized into chapters on the left. Each chapter covers an area of the product (for example, “Deals and CRM”), with individual articles on specific topics. If you’re not sure where to start, open the “Getting Started” chapter for step-by-step instructions on registering, connecting WhatsApp, and inviting your team.'],
          ['p', 'Use the search bar at the top to start typing a feature name or a question in your own words. Relevant articles from all chapters will appear.'],
        ],
      },
      {
        slug: 'glossary',
        title: 'Terms and Glossary',
        summary: 'Plain-language definitions of terms used in the interface and documentation, including WABA, Embedded Signup, and the 24-hour customer service window.',
        blocks: [
          ['p', 'You’ll come across some specialized terms in the Wabio interface and in conversations with Meta Support. Here’s what they mean in plain language.'],
          ['table',
            ['Term', 'What it means'],
            [
              ['WhatsApp Business API (Cloud API)', 'Meta’s official way to connect a business WhatsApp number to third-party software—in this case, Wabio. Unlike the regular WhatsApp Business app, it works through an API and doesn’t require a phone with the app installed.'],
              ['WABA (WhatsApp Business Account)', 'Your company’s WhatsApp Business account in Meta. A company can have multiple numbers linked to one WABA.'],
              ['Tech Provider', 'A Meta status for companies like Wabio that technically connect other businesses to the WhatsApp Business API. It confirms that the connection is official.'],
              ['Embedded Signup', 'Meta’s official signup window that opens inside Wabio when you connect WhatsApp. Sign in to your Facebook account and choose or create a business number without leaving Wabio.'],
              ['24-hour customer service window', 'Meta’s rule: after a customer’s last message, you have 24 hours to reply freely with regular text. After the window expires, you can message the customer only with an approved message template.'],
              ['Message template (Template)', 'A message text approved in advance by Meta (for example, “Your order #{{1}} is ready for pickup”) that you can send outside the 24-hour window—for broadcasts, reminders, and notifications.'],
              ['Broadcast', 'Sending the same message template to many contacts at once.'],
              ['Round-robin', 'A way to distribute new conversations in turn: the next conversation goes to the person who was assigned one longest ago.'],
              ['Deal', 'A record of a potential or completed sale that moves through the sales pipeline—from “New inquiry” to “Paid” or “Lost.”'],
              ['Pipeline stage', 'A step in the sales process (for example, “First contact,” “Invoice sent,” or “Paid”). Your company can customize the stages to fit its process.'],
              ['Tag', 'A colored label on a contact or conversation that makes it easier to filter (for example, “VIP,” “Wholesale,” or “Complaint”).'],
              ['Custom field', 'An additional field on a contact or deal record that your company creates for its business needs (for example, “Clothing size” or “Warehouse address”).'],
              ['Webhook', 'A technical mechanism Meta uses to instantly notify Wabio about a new message, a delivery status change, and so on. It works automatically and doesn’t need to be configured manually.'],
            ],
          ],
        ],
      },
    ],
  },

  // ─────────────────────────── 2. Getting Started ───────────────────────────
  {
    slug: 'getting-started',
    title: 'Getting Started',
    desc: 'Sign up, connect WhatsApp, and take your team’s first steps',
    icon: 'Rocket',
    articles: [
      {
        slug: 'signup-and-login',
        title: 'Sign Up and Log In for the First Time',
        summary: 'How to create a Wabio company account and sign in to your workspace.',
        blocks: [
          ['p', 'To start using Wabio, the company owner creates an account at wabio.kz. It takes a couple of minutes and doesn’t require a credit card.'],
          ['steps', [
            'Go to wabio.kz and click "Connect WhatsApp for free" («Подключить WhatsApp бесплатно»).',
            'Enter your name, work email, and password. If a colleague invited you, your email and company name will be filled in automatically from the invitation.',
            'Verify your email with the code sent to your inbox.',
            'You’ll land in your company workspace and see the main screen, "Chats" («Чаты»).',
          ]],
          ['img', 'login.png', 'Wabio login screen'],
          ['p', 'If you sign up without an invitation, you’ll also need to enter your company name. Wabio uses it to create a separate, isolated workspace. Your data is never shared with other companies on the platform.'],
          ['note', 'The first person to register the company automatically gets the "Owner" («Владелец») role (OWNER), the highest access level. It includes managing the team and billing, as well as deleting the account.'],
          ['h2', 'Sign in to an existing account'],
          ['p', 'Use the same page to sign in. The form switches between "Log in" («Войти») and "Sign up" («Регистрация») using the link at the bottom. If you’ve forgotten your password, contact support for now. Self-service password recovery will be available later.'],
        ],
      },
      {
        slug: 'connect-whatsapp',
        title: 'Connect WhatsApp (Embedded Signup)',
        summary: 'Step-by-step instructions for officially connecting a WhatsApp Business number to Wabio through Meta.',
        blocks: [
          ['p', 'Connect your WhatsApp number through Meta’s official Embedded Signup window. It opens right in Wabio, so you don’t need additional software or third-party services.'],
          ['warn', 'You’ll need a phone number that isn’t already linked to the regular WhatsApp or WhatsApp Business app on a phone. If you’re already using the number in an app, you’ll need to remove it from the app before connecting it to the API. Otherwise, Meta won’t let you link it again.'],
          ['steps', [
            'Open "Settings" («Настройки») and go to the WhatsApp connection section, or click the "Connect WhatsApp" («Подключите WhatsApp») banner on the home screen if you haven’t connected a number yet.',
            'Click "Connect WhatsApp" («Подключить WhatsApp»). A Meta pop-up window will open.',
            'Log in to your Facebook account, or create one if you don’t have one yet. This account will be used to manage your WhatsApp business profile.',
            'Choose your company’s existing Business Manager or let Meta create a new one.',
            'Enter your business name and category, then add the phone number you’ll use for WhatsApp. You’ll receive a verification code by text or phone call.',
            'Enter the verification code. Meta will link the number to your WABA (WhatsApp Business Account).',
            'The window will close, and Wabio will automatically get access to the number. The connection status on the page will change to "Connected" («Подключено»).',
          ]],
          ['h3', 'Business verification'],
          ['p', 'You can send messages as soon as you connect, but Meta limits the number of unique customers you can message each day until your business completes Business Verification in Meta Business Manager. This is a separate process that requires you to verify your company’s legal information. Without verification, you can usually message up to 250 new contacts per day, which is enough to get started and test the service.'],
          ['h3', 'Common connection issues'],
          ['list', [
            '"Number already in use" («Номер уже используется») — remove WhatsApp or WhatsApp Business from the phone where this number was active, then try again.',
            'The Meta window doesn’t open or closes right away — check that pop-ups for wabio.kz aren’t blocked in your browser.',
            '"Currency not configured" when sending messages — no billing currency is set for the WABA in Meta Business Manager. Set it in Meta Business Manager billing (Business Settings → Billing). You only need to do this once when setting up the account.',
            'Messages aren’t delivered more than 24 hours after the customer’s last message — this is expected behavior (see "The 24-hour rule and message templates" («Правило 24 часов и шаблоны»)), not a connection issue.',
          ]],
          ['note', 'If your company already has a verified WABA—for example, if you’re switching from another CRM—choose the existing account when selecting a Business Manager instead of creating a new one. Your verification history will be preserved.'],
        ],
      },
      {
        slug: 'invite-team',
        title: 'Invite Your Team',
        summary: 'How to add employees to your workspace and what happens when you send an invitation.',
        blocks: [
          ['p', 'Invite colleagues from "Settings" → "Members and roles" → "Invite" («Настройки → Участники и роли → Пригласить»). You only need the employee’s email and the role you want to assign. For more about roles, see "Roles and access permissions" («Роли и права доступа»).'],
          ['steps', [
            'Open "Settings" → "Members and roles" («Настройки → Участники и роли»).',
            'Click "Invite member" («Пригласить участника»), enter an email, and choose a role.',
            'The employee will receive an invitation link by email.',
            'When they follow the link, they’ll go to a signup page with their email and company name already filled in. They’ll just need to enter their name and password.',
          ]],
          ['note', 'An invitation link is tied to a specific email address. If an employee tries to sign up with a different address, Wabio will show an error and ask them to use the email address the invitation was sent to.'],
        ],
      },
    ],
  },

  // ─────────────────────────── 3. Chats and Conversations ───────────────────────────
  {
    slug: 'inbox',
    title: 'Chats and Conversations',
    desc: 'Your team inbox, templates, attachments, and conversation management',
    icon: 'MessageCircle',
    articles: [
      {
        slug: 'inbox-overview',
        title: 'Inbox: How the Chat List Works',
        summary: 'A walkthrough of the "Chats" screen: conversation list, filters, sorting, and statuses.',
        blocks: [
          ['p', 'The "Chats" («Чаты») section is Wabio’s main screen. It shows all your company’s WhatsApp conversations. The conversation list is on the left, and the open conversation with the selected contact is on the right.'],
          ['img', 'inbox-desktop.png', 'Wabio inbox with the chat list and an open conversation'],
          ['h3', 'Chat list on the left'],
          ['p', 'Each row shows one contact, their latest message, the time, and the status. Use the search bar at the top to search by name, phone number, or message text. You can also filter the list:'],
          ['list', [
            '"Newest first" / "Oldest first" («Сначала новые» / «Сначала старые») — sort by the latest message.',
            'Filter by conversation status (for example, "Waiting for customer reply" («Ожидание ответа клиента») or "In progress" («В работе»)).',
            'Filter by assigned employee to quickly see only "your" chats.',
          ]],
          ['p', 'The navigation rail to the left of the list has sections for "All chats" («Все чаты»), "Customers" («Клиенты»), "Work chats" («Рабочие чаты») (internal team conversations, if your team uses the same number), and custom folders.'],
          ['h3', 'Open conversation on the right'],
          ['p', 'The conversation header shows the contact’s name, phone number, company, and internal contact ID (for example, W-0001-C-0008—the company number and the contact’s sequential number). Quick buttons let you open "Contact" («Контакт») (the contact record), "Deal" («Сделка») (create or open a deal for the conversation), and "Note" («Заметка») (an internal note that only your team—not the customer—can see).'],
          ['p', 'Outgoing message statuses appear below each message: sent (sent to Meta’s servers), delivered (delivered to the customer’s phone), read (the customer read it), and failed (not delivered, with a reason from Meta).'],
        ],
      },
      {
        slug: 'twenty-four-hour-window',
        title: 'The 24-Hour Rule and Message Templates',
        summary: 'Why WhatsApp sometimes won’t let you send a customer a free-form message, and how a template can help.',
        blocks: [
          ['p', 'This rule comes from Meta, not Wabio. It applies to everyone using the WhatsApp Business API and helps protect users from spam.'],
          ['h3', 'How the rule works'],
          ['p', 'When a customer messages you, a 24-hour customer service window opens. During this window, you can reply with regular text, pictures, and files without restrictions. If 24 hours pass and the customer hasn’t messaged again, free-form messaging is blocked. The system will show an error like "more than 24 hours have passed since the customer last replied".'],
          ['p', 'To message a customer after the window expires—for example, to remind them about an abandoned cart or send an order update—you need to send a message template approved by Meta. If the customer replies, the conversation window opens again.'],
          ['note', 'You can always receive incoming messages from customers; there’s no time limit. The 24-hour rule applies only to messages sent by your company.'],
          ['h3', 'How to send a template'],
          ['steps', [
            'Open "Settings" → "Message templates" («Настройки → Шаблоны сообщений») and create a text template with variables like {{1}} and {{2}} (for example, "Hello, {{1}}! Your order #{{2}} is ready").',
            'Submit the template to Meta for review. This usually takes anywhere from a few minutes to a couple of hours.',
            'Once approved, the template will appear in the list available in the customer conversation window (attachment icon → "Template" («Шаблон»)), even outside the 24-hour window.',
          ]],
          ['warn', 'Meta may reject templates that look like advertising without a clear benefit to the recipient, contain provocative content, or are vague. Make your template as specific as possible: explain exactly what’s happening and what the customer needs to do.'],
        ],
      },
      {
        slug: 'media-and-attachments',
        title: 'Attachments, Voice Messages, and Media',
        summary: 'Which file types are supported in conversations and how to send and receive them.',
        blocks: [
          ['p', 'Conversations support images, videos, documents (PDF, DOCX, and more), and voice messages, both incoming from customers and outgoing from your team.'],
          ['list', [
            'Click an image or video to open it right in the chat and view it at full size.',
            'Voice messages play in a built-in player with a timeline.',
            'Click to download documents. The icon and file name appear as they did in the original.',
          ]],
          ['note', 'Meta stores WhatsApp files for about 30 days, and Instagram links expire even sooner. Wabio saves a copy of each attachment to its secure storage within minutes of receiving the message, so photos, voice messages, and documents remain available in the chat even six months later. Only employees at your company can access the copies.'],
          ['p', 'If the chat says "File is no longer available" («Файл больше недоступен»), the attachment was sent before Wabio started saving copies, and the messaging app has already deleted it. Ask the customer to send the file again.'],
          ['p', 'You can transcribe a voice message by clicking "Transcribe" («Расшифровать») below it, if AI is enabled for your company (see the "AI Assistant and AI Salesperson" chapter («AI-помощник и AI-продавец»)).'],
          ['warn', 'When you send a voice message or file, its format must match the declared file type. For example, Meta will reject a file with an .mp4 extension if it isn’t actually encoded as audio. This usually isn’t a problem when you record a voice message directly in Wabio.'],
        ],
      },
      {
        slug: 'folders-and-assignment',
        title: 'Folders, Assignments, and Forwarding',
        summary: 'Organize your conversations with folders and employee assignments, and forward messages to another contact.',
        blocks: [
          ['h3', 'Folders'],
          ['p', 'Folders let you create your own collections of conversations on top of the main list (for example, "Regular customers" or "Waiting for delivery"). Add a contact to one or more folders using the icon next to the conversation row. Manage folders using the "+" on the navigation rail.'],
          ['h3', 'Assign a conversation'],
          ['p', 'You can assign an employee to each conversation. The assignment appears in the chat list and helps prevent two managers from replying to the same customer. Assign someone manually from the contact or deal record, or automatically through "Deal distribution" («Распределение сделок»). See the relevant article in the "Team" chapter.'],
          ['h3', 'Forward a message'],
          ['p', 'Forward any message to another contact. This is useful when you need to share a screenshot of a conversation or manually send a price list to several customers. Open the message menu, choose "Forward" («Переслать»), then select a contact from the list.'],
          ['h3', 'Pinned chats'],
          ['p', 'Pin important conversations to the top of the list—for example, a major customer or a chat that needs urgent attention. Unpin it the same way you pinned it.'],
        ],
      },
      {
        slug: 'mobile-chats',
        title: 'Mobile Chat View',
        summary: 'How Wabio looks and works on a phone, with a chat list and full-screen conversations.',
        blocks: [
          ['p', 'Wabio is fully optimized for phones. You don’t need to install a special app—just open wabio.kz in your phone’s browser. You can add the site to your home screen to open it like an app.'],
          ['img', 'mobile-chats-list.png', 'Chat list in the mobile version'],
          ['p', 'On a mobile screen, the chat list and conversation aren’t shown at the same time like they are on a computer. The chat list opens first. When you select a contact, the conversation fills the screen over the list, just like in familiar messaging apps. Tap the back button in the conversation header to return to the list.'],
          ['p', 'All features—including filters, folders, assignments, and attachments—are available in the mobile version. The interface simply adapts to the narrower screen.'],
        ],
      },
    ],
  },

  // ─────────────────────────── 4. Contacts ───────────────────────────
  {
    slug: 'contacts',
    title: 'Contacts',
    desc: 'Customer records, custom fields, and tags',
    icon: 'UserCircle',
    articles: [
      {
        slug: 'contact-card',
        title: 'Contact Record',
        summary: 'What a customer record contains and how to edit it.',
        blocks: [
          ['p', 'Open a contact record by clicking "Contact" («Контакт») above a conversation or going to the "Customers" («Клиенты») section. It contains all the information about a customer outside the context of a particular deal: their name, phone number, company (if the contact is a legal entity or is associated with a known company), tags, deal history, and notes.'],
          ['list', [
            'Contact name—you can change it manually. By default, it comes from the customer’s WhatsApp profile, if they filled one out.',
            'Purchase count and "loyalty points"—cumulative figures Wabio calculates from this contact’s closed deals.',
            'Date and budget of the most recent deal—a quick way to see how active the customer is.',
            'A list of all the customer’s deals and their current stages.',
          ]],
          ['note', 'A contact’s internal ID (for example, W-0001-C-0008) is their unique identifier within your company in Wabio. It’s useful in conversations with colleagues or in notes in other systems when you need to refer to a specific customer.'],
        ],
      },
      {
        slug: 'custom-fields-and-tags',
        title: 'Custom Fields and Tags',
        summary: 'Add your own fields to contact and deal records, and use tags to sort them quickly.',
        blocks: [
          ['h3', 'Tags'],
          ['p', 'A tag is a colored label you can add to a contact or deal to make visual sorting and filtering easier (for example, "VIP," "Wholesale," "Complaint," or "Partner"). Manage tags in "Settings" («Настройки»), where you can create a tag and set its color and name.'],
          ['h3', 'Custom fields'],
          ['p', 'If the standard fields (name, phone, budget, and stage) aren’t enough for your business, add your own fields for contacts and deals. For example, a clothing store might add a "Size" field, while a real estate agency might add "Property type" and "Neighborhood."'],
          ['list', [
            'Field types include text, number, date, dropdown list with options, and checkbox (yes/no).',
            'Group fields into sections on a record (for example, a "Logistics" group with address and delivery method).',
            'All employees with access to a record can see and fill in its fields. They’re shared company data, not private notes.',
          ]],
          ['note', 'An administrator sets up custom fields once in "Settings" → "Contact fields" / "Deal fields" («Настройки → Поля контактов» / «Поля сделок»). They then appear on all records and are available for import and export.'],
        ],
      },
    ],
  },

  // ─────────────────────────── 5. Deals and CRM ───────────────────────────
  {
    slug: 'deals',
    title: 'Deals and CRM',
    desc: 'Sales pipeline, deal records, stages, and filters',
    icon: 'KanbanSquare',
    articles: [
      {
        slug: 'pipeline-overview',
        title: 'Sales Pipeline and Stages',
        summary: 'How the Kanban-style deal board works and how to customize its stages for your company’s process.',
        blocks: [
          ['p', 'The "Deals" («Сделки») section turns conversations into a manageable sales process. Turn any conversation into a deal—a record that moves through pipeline stages from the first inquiry to payment or a lost sale.'],
          ['img', 'deals-kanban.png', 'Deal board in Kanban view'],
          ['p', 'By default, Wabio creates a standard set of stages (New inquiry → First contact → Product options sent → Invoice sent → Paid / Lost). You can fully customize the stages to fit your process: rename them, add new ones, remove unnecessary ones, or change their order in "Settings" → "Deal stages" («Настройки → Этапы сделок»).'],
          ['h3', 'Kanban vs. list'],
          ['p', 'Use the switch in the upper-right corner to change the view: cards in columns (useful for seeing how many deals are at each stage) or a table list (useful for sorting and reviewing many deals at once; see "Deal Lists and Filters" («Списки и фильтры сделок»)).'],
          ['p', 'Each column shows the number of deals at that stage. This is a quick way to spot a bottleneck—for example, if many cards are piling up at "Invoice sent" and no one is checking payments.'],
        ],
      },
      {
        slug: 'deal-card',
        title: 'Deal Record',
        summary: 'An overview of the fields on a deal record: stage, assignee, budget, logistics, and notes.',
        blocks: [
          ['p', 'Click any card on the board to open its deal record. It contains all the details for that particular sale.'],
          ['img', 'deal-card.png', 'Open deal record'],
          ['list', [
            '"Stage" («Этап»)—the deal’s current position in the pipeline. Change it right from the record without dragging the card on the board.',
            '"Assignee" («Ответственный»)—the employee managing the deal.',
            '"Conversation status" («Статус переписки»)—an indicator of the conversation’s status, separate from the pipeline stage (for example, "Waiting for customer reply" («Ожидание ответа клиента») or "In progress" («В работе»)). It helps you see whose turn it is to reply.',
            '"Budget" («Бюджет»)—the deal amount, used to calculate revenue in analytics.',
            'The "About the deal" («О сделке») and "Logistics" («Логистика») sections contain your company’s custom fields, such as date, payment method, address, and delivery method. See "Custom Fields and Tags" («Кастомные поля и теги»).',
          ]],
          ['p', 'You can drag a deal card between columns on the Kanban board to change its stage automatically, without opening the record.'],
        ],
      },
      {
        slug: 'deal-list-and-filters',
        title: 'Deal Lists and Filters',
        summary: 'Table view for deals: sorting, search, and filtering by assignee, stage, and tags.',
        blocks: [
          ['img', 'deals-list.png', 'Deals in table view'],
          ['p', 'Table view is useful when you need to review many deals at once—for example, to sort by budget, find all deals belonging to a particular manager, or filter by tag. It has the same filters as the Kanban board: search by name or number, sorting, assignee, stage, and tags.'],
          ['p', 'The "Create deal" («Создать сделку») button works the same way here as it does on the board. You can create a deal manually without linking it to an existing conversation—for example, for an offline inquiry that didn’t come through WhatsApp.'],
        ],
      },
      {
        slug: 'deal-outcomes',
        title: 'Lost Deal Reasons, Payment, and Delivery',
        summary: 'Additional deal fields: why a customer declined, how they paid, and how they received their order.',
        blocks: [
          ['p', 'When you close a deal as lost, Wabio asks you to enter a reason. It’s optional, but it can make a big difference in your analytics. For example, if 40% of lost deals are marked "Too expensive," it may be a sign to review your price or offer.'],
          ['p', 'Common reasons for lost deals, payment methods, and delivery methods come from predefined lists (for example, payment: "Kaspi," "Cash," or "Card"; delivery: "Pickup," "Courier," or "Mail"). You can customize them in "Settings" («Настройки») to fit your business.'],
          ['note', 'These fields are included in analytics and exports. For example, you can export all deals delivered by "Courier" last month to reconcile payments with your courier service.'],
        ],
      },
    ],
  },

  // ─────────────────────────── 6. Automation ───────────────────────────
  {
    slug: 'automation',
    title: 'Automation',
    desc: 'Rules, bot flows, and template broadcasts',
    icon: 'Bot',
    articles: [
      {
        slug: 'automation-rules',
        title: 'Rule-Based Automation',
        summary: 'Simple if-then rules for keywords, first messages, manager silence, and off-hours.',
        blocks: [
          ['p', 'Automations are straightforward rules: “if X happens, do Y,” with no branching. They’re useful for quick, predictable scenarios such as a greeting, an answer to a frequently asked question, or a team notification.'],
          ['img', 'automations.png', 'List of automations and work schedule in settings'],
          ['h3', 'Triggers (when it runs)'],
          ['list', [
            'Keywords in a message—for example, the word "price" or "pricing" in a customer’s message.',
            'First message from a new contact—send an automatic greeting.',
            'No reply from a manager—if the team doesn’t reply to a customer within a set time.',
            'Off-hours—the message arrives outside your company’s work schedule.',
          ]],
          ['h3', 'Actions (what happens)'],
          ['list', [
            'Send a reply to the customer.',
            'Add a tag to a contact or conversation.',
            'Assign an employee.',
            'Create a task for the team.',
          ]],
          ['p', 'Each automation shows how many times it has run. This helps you see whether customers are actually using a particular keyword and whether you should adjust the wording.'],
          ['note', 'You can temporarily turn off an automation without deleting it—useful for seasonal scenarios, such as an automatic reply about holiday hours.'],
        ],
      },
      {
        slug: 'flow-builder',
        title: 'Bot Flows (Visual Builder)',
        summary: 'Multistep customer conversations with questions, answer-based branches, and an end point.',
        blocks: [
          ['p', 'If one rule isn’t enough and you need a complete customer conversation—for example, “ask a question → take one of several paths depending on the answer → add a tag or create a deal”—use the visual bot flow builder.'],
          ['img', 'flows-list.png', 'Bot flows section in settings'],
          ['p', 'A flow is a diagram of connected nodes on a canvas. Each node represents a step (a message, a question with answer options, or an action such as adding a tag or assigning an employee). The arrows between nodes determine where the conversation goes next based on the customer’s answer.'],
          ['list', [
            'A flow starts with the same triggers as regular automations: a keyword or the first message.',
            '"Message" node— the bot sends the customer a text message.',
            '"Question with options" node—the bot sends a list of buttons or options, and the customer’s choice determines the next step in the flow.',
            '"Action" node—add a tag, assign an employee, or create a deal or task.',
          ]],
          ['note', 'Bot flows are useful for qualifying a lead before a live manager steps in. For example, a bot can first ask for the customer’s city and the product they’re interested in, add the appropriate tags, and then hand the conversation to an employee. The employee can see the context right away instead of starting from scratch.'],
        ],
      },
      {
        slug: 'templates-and-broadcasts',
        title: 'Message Templates and Broadcasts',
        summary: 'Create templates for Meta review and send broadcasts to your contact list.',
        blocks: [
          ['p', 'Message templates are the only way to message a customer outside the 24-hour window (see "The 24-Hour Rule and Message Templates" («Правило 24 часов и шаблоны»)). Create them in "Settings" → "Message templates" («Настройки → Шаблоны сообщений»). Meta reviews each template before it’s available to send.'],
          ['h3', 'Template categories'],
          ['list', [
            'Marketing—promotional messages, sales, and broadcasts.',
            'Utility—service notifications related to a specific customer deal, such as an order status, invoice, or appointment reminder.',
            'Authentication—one-time verification codes.',
          ]],
          ['p', 'The category affects how Meta bills for and reviews a message. Utility templates tied to a conversation that’s already underway are more straightforward to approve than mass marketing broadcasts to people you haven’t spoken with.'],
          ['h3', 'Broadcast'],
          ['p', 'To send one template to many contacts at once—for example, to announce a new promotion to your entire customer list—create a broadcast. Choose an approved template, select recipients (manually, by tag, or by filter), and set a send time.'],
          ['warn', 'Meta closely monitors the quality of marketing broadcasts. If many recipients report a message or block your number, your WABA quality rating may drop and your daily limit for unique contacts may be reduced. Send broadcasts only to people who expect to hear from you.'],
        ],
      },
    ],
  },

  // ─────────────────────────── 7. Team ───────────────────────────
  {
    slug: 'team',
    title: 'Team',
    desc: 'Roles, access permissions, performance, and deal distribution',
    icon: 'Users',
    articles: [
      {
        slug: 'roles-and-permissions',
        title: 'Roles and Access Permissions',
        summary: 'How the OWNER, ADMIN, and MANAGER roles differ and what each can do in the system.',
        blocks: [
          ['img', 'team-roles.png', 'List of team members and their roles'],
          ['table',
            ['Role', 'Access'],
            [
              ['Owner (OWNER)', 'Full access to every section, including inviting and removing employees, changing roles, managing billing settings, and deleting the company account. A company usually has one owner: the person who registered the account.'],
              ['Administrator (ADMIN)', 'Access to all work sections (chats, deals, automations, analytics, and settings), except billing management and company deletion. Can invite new employees.'],
              ['Manager (MANAGER)', 'Works with chats and deals assigned to them or owned by them. Can’t see administrative sections such as automations, company-wide analytics, or team settings.'],
            ],
          ],
          ['p', 'Assign a role when you invite an employee. The owner or an administrator can change it later in "Settings" → "Members and roles" («Настройки → Участники и роли»).'],
        ],
      },
      {
        slug: 'team-profiles',
        title: 'Employee Performance Profiles',
        summary: 'Each manager’s personal stats: deal count, conversion rate, and revenue.',
        blocks: [
          ['img', 'team-profiles.png', 'Team performance profiles'],
          ['p', 'Wabio tracks basic performance metrics for each employee: how many deals they’re currently managing, how many they’ve closed as won or lost, what share of all closed deals they’ve won (win rate), and how much revenue they’ve brought in.'],
          ['p', 'Managers see only their own profile. Administrators and owners see profiles for the whole team. This is useful for weekly check-ins: you can quickly see who has too many open deals and whose conversion rate is falling.'],
        ],
      },
      {
        slug: 'distribution-and-schedule',
        title: 'Deal Distribution and Work Schedule',
        summary: 'How new conversations are automatically assigned to employees and how work schedules factor in.',
        blocks: [
          ['img', 'schedule-distribution.png', 'Work schedule and assignment rules settings'],
          ['h3', 'Work schedule'],
          ['p', 'Each employee can set their own workdays and hours (for example, Mon–Fri, 9:00 a.m.–6:00 p.m.). This doesn’t block access to the system outside those hours—employees can log in whenever they want—but the schedule is used for two things: the “off-hours” automation and, if the strict filter is enabled, distributing new conversations only among employees who are currently on shift.'],
          ['h3', 'Distribution methods'],
          ['list', [
            '"Round-robin" («По очереди»)—a new conversation goes to the person who was assigned one longest ago. This is the most predictable and equitable method.',
            '"By workload" («По загруженности»)—a conversation goes to the person with the fewest active chats (in progress, waiting for a reply, or paused).',
            '"By percentage" («По процентам»)—set manual quotas. For example, assign 50% of new conversations to a senior manager and 25% to each of two junior managers. Over time, the system will work toward this distribution.',
          ]],
          ['note', 'The "Use work schedule" («Учитывать рабочий график») setting is a strict filter. If it’s enabled, a conversation won’t be assigned to an employee who isn’t on shift—even if the distribution algorithm reaches their turn. The system will skip them and assign it to the next available employee.'],
        ],
      },
    ],
  },

  // ─────────────────────────── 8. Analytics and Data ───────────────────────────
  {
    slug: 'analytics-data',
    title: 'Analytics and Data',
    desc: 'Analytics dashboard, tasks, and contact import and export',
    icon: 'BarChart3',
    articles: [
      {
        slug: 'analytics-dashboard',
        title: 'Analytics Dashboard',
        summary: 'KPI metrics, daily message charts, and the conversion funnel—what each number means.',
        blocks: [
          ['img', 'analytics.png', 'Analytics dashboard'],
          ['p', 'The analytics section, available to administrators and the owner, is in "Settings" («Настройки»). It shows how your company has been communicating with customers over the selected period: 7, 30, or 90 days.'],
          ['table',
            ['Metric', 'What it means'],
            [
              ['Conversations', 'The number of unique conversations during the period, including incoming messages and your replies.'],
              ['New contacts', 'How many new people messaged your company for the first time during the period.'],
              ['Avg. response time', 'The average time between a customer’s message and an employee’s first reply—a key measure of service speed.'],
              ['Conversion rate', 'The share of deals marked as won among all deals closed during the period.'],
              ['Revenue', 'The total budget of deals won during the period.'],
            ],
          ],
          ['p', 'The "Messages by day" chart shows incoming customer messages (blue line) and your replies (green line) over time. It helps you see peak demand and whether the team is keeping up with the volume.'],
        ],
      },
      {
        slug: 'tasks',
        title: 'Tasks',
        summary: 'Create tasks for yourself and your colleagues related to deals and customers, and keep track of deadlines.',
        blocks: [
          ['p', 'Tasks are a simple to-do list linked to a specific deal or contact. Create them manually (for example, “Call the customer tomorrow at 3:00 p.m.”) or automatically through an automation rule.'],
          ['list', [
            'Each task has a name, due date, assignee, and optional link to a deal or contact.',
            'Overdue tasks are highlighted separately so they don’t get lost in the main list.',
            'Tasks appear in the team-wide list (for administrators) and in each employee’s personal "My tasks" («Мои задачи») list.',
          ]],
        ],
      },
      {
        slug: 'import-export',
        title: 'Import and Export Contacts',
        summary: 'Upload your customer list from a file and export your data, for example, for reports or migration.',
        blocks: [
          ['img', 'import-export.png', 'Contact import and export section'],
          ['h3', 'Import'],
          ['p', 'Import contacts from a CSV file, for example, when switching from another CRM or an Excel spreadsheet. Wabio previews the file’s columns and lets you match them to system fields (name, phone, and custom fields). You can also choose a column delimiter for files from different countries or programs.'],
          ['h3', 'Export'],
          ['p', 'Export your current contact or deal list to a CSV file with all standard and custom fields. This is useful for accounting, external analytics, or data backups.'],
          ['note', 'Importing won’t create duplicates. If a phone number is already in your database, Wabio will update the existing contact with the information from the file instead of creating a second contact.'],
        ],
      },
    ],
  },

  // ─────────────────────────── 9. Settings and Account ───────────────────────────
  {
    slug: 'settings',
    title: 'Settings and Account',
    desc: 'Account information, interface language, and signing out',
    icon: 'Settings',
    articles: [
      {
        slug: 'account-settings',
        title: 'Account Settings and Interface Language',
        summary: 'Where to find your account information, change the interface language, and sign out.',
        blocks: [
          ['img', 'settings-account.png', '"Account" («Аккаунт») section in settings'],
          ['p', 'The top section of "Settings" («Настройки») shows information about your current login: your company name, company ID (for example, W-0001), and the email address you used to sign in.'],
          ['h3', 'Interface language'],
          ['p', 'Wabio is available in Russian and Kazakh. The RU / ҚАЗ switch saves your choice locally in your browser, so you can choose different languages on different devices. One employee’s choice doesn’t affect the rest of the team.'],
          ['h3', 'Sign out'],
          ['p', 'The "Log out" («Выйти») button ends your session on this device. Your company data won’t be lost—it’s linked to your account, not to a particular browser.'],
        ],
      },
    ],
  },

  // ─────────────────────────── 10. FAQs and Troubleshooting ───────────────────────────
  {
    slug: 'faq',
    title: 'FAQs and Troubleshooting',
    desc: 'Common errors, Meta limits, and what to keep in mind as you scale',
    icon: 'HelpCircle',
    articles: [
      {
        slug: 'common-errors',
        title: 'Common Errors When Sending Messages',
        summary: 'What common Meta error messages mean when they appear next to a message with a failed status.',
        blocks: [
          ['p', 'If a message wasn’t delivered, you’ll see a failed status and a reason from Meta below it. Here are some of the most common errors.'],
          ['table',
            ['Error message (approximate meaning)', 'Cause and solution'],
            [
              ['More than 24 hours have passed since the customer last replied', 'The customer service window has expired (see "The 24-Hour Rule and Message Templates" («Правило 24 часов и шаблоны»)). Solution: send an approved message template instead of a free-form message.'],
              ['Message failed to send because your WhatsApp Business account currency is not configured', 'The account doesn’t have a billing currency set in Meta Business Manager. Solution: go to Business Settings → Billing in Meta Business Manager and set a currency. You only need to do this once.'],
              ['Recipient phone number not in allowed list', 'The account is in test or restricted mode and can message only numbers added in advance. Solution: complete business verification with Meta or add the recipient’s number to the allowed list while testing.'],
              ['Media upload failed / unsupported format', 'The attached file’s format doesn’t match its declared type (for example, a file named .mp4 that isn’t a valid video or audio file). Solution: send the file in a standard format (JPEG/PNG for photos, MP4 for video, OGG/MP3 for audio).'],
            ],
          ],
          ['note', 'Meta—not Wabio—sets these limits and error messages. They’re the same for all companies using the WhatsApp Business API, regardless of which platform they connect through.'],
        ],
      },
      {
        slug: 'business-verification',
        title: 'Business Verification and Message Limits',
        summary: 'Why you need to verify your business in Meta Business Manager and how verification affects how many customers you can message.',
        blocks: [
          ['p', 'Meta limits how many unique customers per day a business can message if its account hasn’t been verified through Business Verification. Until you’re verified, you can usually message about 250 contacts per day. That’s enough to test the service and get started, but not enough to scale actively.'],
          ['p', 'After you complete verification in Meta Business Manager, your limit increases automatically and can grow further based on the quality of your conversations—how rarely customers report your messages or block your number. This measure is called Quality Rating and is visible in Meta Business Manager.'],
          ['steps', [
            'Sign in to Meta Business Manager (business.facebook.com) with the same Facebook account you used to connect WhatsApp.',
            'Open Business Settings → Business Info → Verification.',
            'Enter your company’s legal information (name, address, and registration documents) and submit it for review.',
            'The review usually takes one to several business days.',
          ]],
          ['note', 'Verification is handled by Meta, outside the Wabio interface, but it directly affects how many customers you can message through Wabio without restrictions.'],
        ],
      },
    ],
  },
]

export const chaptersEn: Chapter[] = mergeChapters(chaptersEnBase, extraArticlesEn, extraChaptersEn)

function blockText(b: Block): string {
  switch (b[0]) {
    case 'p': case 'h2': case 'h3': case 'note': case 'warn': return b[1]
    case 'list': case 'steps': return b[1].join(' ')
    case 'img': return b[2]
    case 'table': return b[1].join(' ') + ' ' + b[2].flat().join(' ')
  }
}

export const searchIndexEn: SearchEntry[] = chaptersEn.flatMap((ch) =>
  ch.articles.map((a) => ({
    chapterSlug: ch.slug,
    chapterTitle: ch.title,
    articleSlug: a.slug,
    title: a.title,
    summary: a.summary,
    text: a.blocks.map(blockText).join(' '),
  })),
)
