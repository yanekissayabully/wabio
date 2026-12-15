import type { Article, Chapter } from './content'
import { BASE_PRICE, BASE_STORAGE_GB, EXTRA_SEAT_PRICE, SETUP_PRICE, TRIAL_DAYS, YEARLY_DISCOUNT } from '@/lib/billing-catalog'
import { priceRows } from '@/lib/pricing-text'

// Second wave of Wabiopedia (December 2026): everything added to the product after the first version of the knowledge base —
// Instagram and Telegram, AI, catalog and documents, Kaspi, mini-apps, plans, and security. Merged
// into the main chapters in content.ts via mergeChapters: new articles go at the end of existing chapters, new chapters go
// after the specified chapter. Plan figures come from the catalog so the knowledge base stays in sync with pricing.

const money = (n: number) => `${n.toLocaleString('ru-RU')} ₸`

export const extraArticlesEn: Record<string, Article[]> = {
  inbox: [
    {
      slug: 'quick-replies',
      title: 'Quick replies: templates and saved replies',
      summary: 'How to send common replies in two taps using "/" and how a saved reply differs from a Meta template.',
      blocks: [
        ['p', 'Type "/" in the message field or click the quick replies button to open a list with two sections: templates and saved replies. Start typing to filter the list.'],
        ['table',
          ['', 'Saved reply', 'Meta template'],
          [
            ['What it is', 'Your ready-to-use text, inserted into the field as a regular message', 'A message pre-approved by Meta'],
            ['Approval', 'Not required; create one in seconds', 'Required, usually within minutes to a day'],
            ['When it works', 'Within the 24-hour window (the customer messaged recently)', 'Anytime, including as the first message and after 24 hours'],
            ['Variables', 'No — edit the text before sending', 'Yes, {{1}}, {{2}} — Wabio will ask you to fill them in'],
          ],
        ],
        ['h3', 'How to create a saved reply'],
        ['steps', [
          'Open the "Message templates" tab («Шаблоны сообщений») in the inbox side panel (on a phone, in the bottom menu).',
          'In the "Saved replies" («Заготовки») section, click "New saved reply" («Новая заготовка»).',
          'Enter a short name — so you can easily find the saved reply using "/" — and the text.',
          'Save it. The saved reply is immediately available to your whole team.',
        ]],
        ['note', 'Good candidates for saved replies include your address and business hours, payment details, an answer to "How much is shipping?", and a greeting. The AI seller also uses facts from saved replies.'],
      ],
    },
    {
      slug: 'chat-statuses',
      title: 'Chat statuses and the "customer is waiting" reminder',
      summary: 'What "In progress," "Waiting for customer," and "Closed" mean, when they change automatically, and how SLA reminders work.',
      blocks: [
        ['p', 'Every chat has a status to help you see who has the next move: you or the customer.'],
        ['table',
          ['Status', 'What it means', 'When it is set'],
          [
            ['In progress', 'The customer has messaged and is waiting for a reply', 'Automatically when a new message comes in'],
            ['Waiting for customer', 'You replied; it is the customer’s turn', 'Automatically after you reply'],
            ['On hold', 'Intentionally put off', 'Manually'],
            ['Closed', 'The conversation is over', 'Manually or automatically after 7 days of inactivity'],
            ['Archived', 'Hidden from view; history is saved', 'Manually'],
          ],
        ],
        ['h3', 'The "customer is waiting" reminder'],
        ['p', `If a customer sends a message and gets no reply for more than 12 minutes, the assigned team member receives a notification in Wabio. That way, no lead goes cold while a manager is busy with another chat.`],
        ['h3', 'Automatic closing'],
        ['p', 'If there are no messages in a chat from either the customer or your team for 7 days, Wabio quietly changes its status to "Closed." The deal stage does not change — the deal is neither won nor lost. The chat simply stops counting toward the manager’s workload when chats are assigned. As soon as the customer messages again, the chat returns to In progress.'],
      ],
    },
  ],

  deals: [
    {
      slug: 'deal-auto-create',
      title: 'Automatic deal creation',
      summary: 'When a new deal is created from an incoming message, and how to set this up for your business.',
      blocks: [
        ['p', 'When a new customer messages you, Wabio automatically creates a deal at the first stage of the pipeline — the manager does not need to create one manually. Choose what happens if the customer already has a deal in "Settings → Automation → Automatic deal creation" («Настройки → Автоматизация → Автосоздание сделок»).'],
        ['table',
          ['Mode', 'How it works', 'Best for'],
          [
            ['Only if there is no open deal (default)', 'If there is an open deal, no new one is created and the conversation continues in that deal', 'Most businesses: one purchase — one deal'],
            ['Always', 'A new deal is created for every incoming message', 'Businesses where every inquiry is a separate order'],
            ['Do not create if the customer has had a deal before', 'If the customer has ever had a deal (even a closed one), new deals must be created manually', 'Services with a regular customer base'],
          ],
        ],
        ['note', 'Orders from Kaspi Shop create deals separately, according to their own rules — see the "Kaspi Shop" article.'],
      ],
    },
  ],

  automation: [
    {
      slug: 'daily-reminders',
      title: 'Built-in reminders: payment, review, repeat sale',
      summary: 'Which tasks Wabio assigns to managers automatically, with no setup, and why it never messages customers on its own.',
      blocks: [
        ['p', 'Once a day, Wabio checks deals and assigns managers tasks to help them remember to follow up with customers. It does not send messages to customers automatically — a person decides what to send. This helps you follow Meta’s rules and avoid annoying customers with generic mass messages.'],
        ['table',
          ['Situation', 'What Wabio does'],
          [
            ['A deal is at an invoice or payment stage, but no payment has been received for more than a day', 'Creates a task to "check on the customer’s payment"'],
            ['A deal was won more than 2 hours ago', 'Creates a task to "ask for a review"'],
            ['A customer made a purchase, but there has been no activity for 30 days and there is no open deal', 'Creates a task to "reach out" for the person who handled the previous sale'],
            ['A chat has been inactive for 7 days', 'Closes the chat (no task created)'],
          ],
        ],
        ['note', 'Wabio recognizes the invoice stage by its name: it must contain the Russian word «счёт» (invoice) or «оплат» (payment), for example «Счёт выставлен». If the stage is named differently, the payment reminder will not be created.'],
      ],
    },
    {
      slug: 'ai-automation-wizard',
      title: 'Create automations with AI',
      summary: 'Describe a rule in plain language and get a ready-to-use automation.',
      blocks: [
        ['p', 'There is a wizard in "Settings → Automation" («Настройки → Автоматизация»): describe in plain language what should happen, such as "customer has been quiet for a day — send a reminder" or "reply at night to say we’ll get back to them in the morning." AI will turn your description into one or more rules with a trigger, conditions, and actions.'],
        ['steps', [
          'Describe your scenarios in your own words — you can describe several at once.',
          'Review the plan: Wabio will show you the rules it created. Template, tag, and team member names are checked against your data, and anything that cannot be done is removed with a clear warning.',
          'Apply the plan — the rules will appear at the bottom of your automation list, turned off. Review the text and turn them on.',
        ]],
        ['note', 'The wizard requires AI to be enabled (see the "AI assistant and AI seller" chapter).'],
      ],
    },
  ],

  faq: [
    {
      slug: 'support',
      title: 'How to contact support',
      summary: 'Where to contact Wabio support and what to include so we can resolve your issue faster.',
      blocks: [
        ['p', 'There is a support chat button in the lower-right corner of Wabio. Your whole team can message and view the conversation — it is a shared company thread with the Wabio team, and the history is saved.'],
        ['list', [
          'Describe what you were doing and what you expected to happen.',
          'Attach a screenshot and, if your question is about a specific chat, include the customer’s name or number.',
          'If an error appeared in a message, copy the entire error text.',
        ]],
        ['p', 'Not registered yet? Submit a request on the "Contact" («Контакты») page of our website or email crmbolat@outlook.com.'],
      ],
    },
  ],
}

export const extraChaptersEn: { after: string; chapter: Chapter }[] = [
  // ─────────────────────────── Channels ───────────────────────────
  {
    after: 'getting-started',
    chapter: {
      slug: 'channels',
      title: 'Instagram, Telegram, and multiple numbers',
      desc: 'All your messaging apps in one inbox: how to connect them and how they differ',
      icon: 'MessageSquare',
      articles: [
        {
          slug: 'channels-overview',
          title: 'Which channels can you connect?',
          summary: 'WhatsApp, Instagram Direct, a Telegram bot, and your primary Telegram account — the rules for each, in one table.',
          blocks: [
            ['p', 'Wabio brings conversations from all your messaging apps into one inbox: managers reply from a single window, and each customer has one profile and one pipeline, no matter where they message you from. A company owner or admin can connect channels in "Settings → Channels" («Настройки → Каналы»).'],
            ['table',
              ['Channel', 'What you need', 'When you can reply'],
              [
                ['WhatsApp', 'A number not connected to the WhatsApp app and a Facebook account', 'Within 24 hours of the customer’s message; after that, or to message first, use a template'],
                ['Instagram Direct', 'A professional Instagram account (Business or Creator)', 'Within 24 hours of the customer’s message'],
                ['Telegram bot', 'A bot created with @BotFather (free and takes a minute)', 'Anytime, if the customer started the conversation with the bot'],
                ['Telegram (primary account)', 'Telegram Premium with Telegram Business and a Wabio bot', 'To customers who message your personal account'],
              ],
            ],
            ['p', 'You can connect multiple WhatsApp numbers and Instagram accounts — for example, one for each location. In the chat list, an icon shows which channel a message came from, and replies go back through that channel.'],
          ],
        },
        {
          slug: 'connect-instagram',
          title: 'Connect Instagram Direct',
          summary: 'Step by step: how to connect Instagram, what you can send, and what to do if something goes wrong.',
          blocks: [
            ['steps', [
              'Make sure your Instagram account is a professional account: in the Instagram app, go to Settings → Account type → Business or Creator.',
              'In Wabio, open "Settings → Channels" («Настройки → Каналы») and click "Connect Instagram" («Подключить Instagram»).',
              'Log in to Instagram and allow access to messages.',
              'You will return to Wabio and see the message "Instagram connected." Send yourself a Direct message from another account — it will appear in your inbox.',
            ]],
            ['p', 'You can reply with text, photos, videos, and PDFs within 24 hours of the customer’s last message. This is an Instagram rule, not a Wabio rule.'],
            ['h3', 'If it doesn’t work'],
            ['table',
              ['Message', 'What to do'],
              [
                ['This account is already connected to another company', 'Disconnect it from that company or contact support'],
                ['The connection link has expired', 'Click "Connect Instagram" («Подключить Instagram») again'],
                ['Could not subscribe to message notifications', 'Reconnect the account'],
                ['Status: "Error, reconnect"', 'Instagram revoked access (for example, you changed your password) — reconnect the account; your conversations will be saved'],
              ],
            ],
          ],
        },
        {
          slug: 'connect-telegram-bot',
          title: 'Connect a Telegram bot',
          summary: 'How to create a Telegram bot in a couple of minutes and receive its messages in Wabio.',
          blocks: [
            ['steps', [
              'In Telegram, open @BotFather and send the /newbot command. Choose a name and username for your bot (the username must end in bot).',
              'BotFather will send you a token like 123456789:AA… — copy the whole token.',
              'In Wabio, go to "Settings → Channels → Telegram" («Настройки → Каналы → Telegram»), paste the token, and click "Connect" («Подключить»).',
              'Send a message to your bot in Telegram — it will appear in your inbox.',
            ]],
            ['p', 'The bot can message a customer at any time, but only after the customer has tapped Start. There is no 24-hour limit like there is with WhatsApp. You can send text, photos, videos, voice messages, and files.'],
            ['note', 'Add your bot link (t.me/bot_name) to your Instagram profile, website, and receipts so customers go straight to your inbox.'],
          ],
        },
        {
          slug: 'telegram-business',
          title: 'Primary Telegram account (Telegram Business)',
          summary: 'How to receive messages customers send to you personally and reply from Wabio using your own account.',
          blocks: [
            ['p', 'Many customers message the owner or manager directly instead of messaging a bot. With Telegram Business, these chats also appear in Wabio, and replies are sent from your account — the customer cannot tell the difference.'],
            ['steps', [
              'First, connect a Telegram bot (see the previous article).',
              'In @BotFather, choose your bot → Bot Settings → Business Mode → turn it on.',
              'In Telegram on your primary account, go to Settings → Telegram Business → Chatbots → enter the bot’s username and choose which chats it can access.',
              'The connection will appear in Wabio under the bot, and new messages will arrive in your inbox.',
            ]],
            ['warn', 'Telegram Business requires Telegram Premium. Conversation history from before you connected Wabio will not be imported — only new messages.'],
            ['p', 'The "No permission to reply" status means the chatbot is not allowed to reply to messages in Telegram settings. Enable this permission in the same place where you selected chats.'],
          ],
        },
      ],
    },
  },

  // ─────────────────────────── AI ───────────────────────────
  {
    after: 'automation',
    chapter: {
      slug: 'ai',
      title: 'AI assistant and AI seller',
      desc: 'Reply drafts, summaries, voice message transcription, an AI seller, and conversation scoring',
      icon: 'Sparkles',
      articles: [
        {
          slug: 'ai-assistant',
          title: 'AI assistant in chat',
          summary: 'Reply drafts, conversation summaries, and voice message transcription — what the assistant can do and how to set it up.',
          blocks: [
            ['p', 'The AI assistant works alongside the manager and never messages the customer on its own — it only makes suggestions. Three tools are available in an open chat:'],
            ['table',
              ['Tool', 'Where to find it', 'What it does'],
              [
                ['Suggest a reply', 'Star button next to the message field', 'Drafts a reply based on the conversation, deal, and company details. The manager edits and sends it'],
                ['AI summary', 'Button above the conversation', 'A brief overview of what the customer wants, where things stand, the next step, and any risks — helpful when a chat is handed off to a colleague'],
                ['Transcribe', 'Below a voice message', 'Turns a voice message into text. The transcript is saved and visible to the whole team'],
              ],
            ],
            ['h3', 'Setup'],
            ['p', 'In "Settings → AI assistant" («Настройки → AI-помощник»), the owner or admin chooses a reply tone (professional, friendly, or concise) and fills in "What AI should know about the company" — information not stored in your CRM, such as shipping, payment, warranty, address, and business hours. Up to 4,000 characters.'],
            ['note', 'AI buttons appear in chat only when AI is enabled. If you do not see them, ask your admin to check the "AI assistant" («AI-помощник») section.'],
            ['h3', 'Your OpenAI key'],
            ['p', 'AI in Wabio runs on your company’s own OpenAI key: create one at platform.openai.com → API keys, top up your balance there and paste the key into “Settings → AI assistant”. You pay OpenAI directly at their rates; Wabio does not charge extra for AI. Until a key is connected, the AI buttons in chats are hidden, and the AI seller, conversation scoring and building apps with AI don’t work. The key is stored encrypted; only its last 4 characters are shown in the interface.'],
          ],
        },
        {
          slug: 'ai-seller',
          title: 'AI seller: automatically reply to customers',
          summary: 'How to turn on AI that handles conversations at night and on weekends, and when it hands a chat off to a person.',
          blocks: [
            ['p', 'The AI seller automatically replies to customers in messaging apps using your company’s information, guides them toward a booking or order, and hands the chat off to a manager when a person is needed. Set it up in "Settings → AI seller" («Настройки → AI-продавец»).'],
            ['h3', 'When it replies'],
            ['list', [
              'Always — to every message, day and night. A manager can take over any chat.',
              'Outside business hours only — enter your managers’ business hours, and AI will reply in the evenings, at night, and on weekends.',
              'On a schedule — set specific hours for AI, such as 8:00 PM to 9:00 AM. Schedules that span midnight work, and times follow your company’s time zone.',
            ]],
            ['p', 'Customers often send several messages in a row. The AI will wait for a pause and then reply to all of them at once.'],
            ['h3', 'How it sells'],
            ['p', 'AI gets facts such as prices, your address, and business hours from your product catalog, company details, and saved replies. In the rules field, describe how it should handle conversations in your own words: "ask about the size first," "always offer a free measurement," or "never promise discounts."'],
            ['h3', 'When it calls in a person'],
            ['list', [
              'The customer is "ready to buy": they are prepared to purchase, ask about payment, or provide an address.',
              'The customer uses one of the stop words you specified (for example, manager, agent, or complaint).',
              'There is a complaint, a dispute over money, or a question the AI cannot answer.',
            ]],
            ['p', 'When a chat is handed off, the assigned team member gets a task and notification, and a note explaining why is added to the deal. After a handoff, and after a manager messages the chat themselves, AI stays quiet for the number of hours you set. A bar above the conversation shows the AI seller status: you can pause the chat or hand it back to AI there.'],
            ['h3', 'Test it before turning it on'],
            ['p', 'The section has a test chat: message it as a customer, and AI will reply using the current settings, even if you have not saved them. Nothing is sent to customers.'],
            ['warn', 'Limit the number of AI replies in a chat per day to protect against endless conversations with bots and spammers.'],
          ],
        },
        {
          slug: 'ai-scoring',
          title: 'AI scoring for manager conversations',
          summary: 'How AI scores conversations against six criteria each night and suggests what to improve.',
          blocks: [
            ['p', 'Every night, AI reviews managers’ conversations from the previous day and scores each one from 1 to 10. Find the results in "Settings → Analytics" («Настройки → Аналитика»), in the "AI conversation scoring" («AI-оценка диалогов») section.'],
            ['table',
              ['Criteria', 'What it checks'],
              [
                ['Greeting', 'Whether the manager greeted the customer and introduced themselves'],
                ['Response time', 'How quickly the manager replied'],
                ['Customer needs', 'Whether the manager found out what the customer needed before making an offer'],
                ['Price', 'Whether the manager clearly stated and explained the price'],
                ['Next step', 'Whether the manager agreed on a specific next action'],
                ['Courtesy', 'Tone and writing quality'],
              ],
            ],
            ['p', 'Below, you will find low-scoring conversations (worth reviewing with the manager) and a "What to do this week" section with AI insights for the whole team. The "Get AI analysis" («Получить AI-анализ») button scores today’s conversations right away instead of waiting until nighttime.'],
          ],
        },
      ],
    },
  },

  // ─────────────────────────── Sales and documents ───────────────────────────
  {
    after: 'ai',
    chapter: {
      slug: 'sales-tools',
      title: 'Catalog, documents, and payments',
      desc: 'Products and prices, WhatsApp catalog, invoices and contracts with signatures, payments, and Kaspi',
      icon: 'Package',
      articles: [
        {
          slug: 'catalog',
          title: 'Product and service catalog',
          summary: 'Your company’s central price list: where prices in deals, invoices, and AI replies come from.',
          blocks: [
            ['p', 'Add your products and services in "Settings → Catalog" («Настройки → Каталог»): name, price, unit, SKU, category, description, and photo. Set them up once, and prices will be filled in wherever they are needed:'],
            ['list', [
              'in deal line items — the deal amount is calculated automatically;',
              'in invoices and quotes;',
              'in AI seller replies — it only gives prices from the catalog;',
              'in your WhatsApp profile catalog.',
            ]],
            ['p', 'Prices are whole numbers in tenge, with no fractional amounts. Uncheck "Show" («Показывать») to temporarily hide an item: hidden items are not visible to AI or customers.'],
          ],
        },
        {
          slug: 'whatsapp-catalog',
          title: 'Catalog in your WhatsApp profile',
          summary: 'How to show products to customers right in WhatsApp and receive orders from their carts.',
          blocks: [
            ['p', 'You can export products from your Wabio catalog to WhatsApp. Your company profile will have a "Catalog" button, managers can send product cards directly in chats, and a customer’s cart will arrive in Wabio as an order with its items and total.'],
            ['steps', [
              'Connect your WhatsApp number (see the "Quick start" chapter).',
              'In "Settings → Catalog → Catalog in WhatsApp profile" («Настройки → Каталог → Каталог в профиле WhatsApp»), click "Connect" («Подключить») with the field empty — Wabio will try to find and link your catalog automatically.',
              'If it cannot find the catalog: go to business.facebook.com → Commerce Manager → "Create catalog" → "E-commerce" → upload manually. Then open WhatsApp Manager → your account → "Catalog," select that catalog, and paste its ID into Wabio.',
              'Export your products and turn on "Show catalog in profile."',
            ]],
            ['note', 'Meta requires each product to have a link to a website. Wabio automatically creates and adds a public page for each product.'],
          ],
        },
        {
          slug: 'documents',
          title: 'Invoices, quotes, contracts, and signed acts in chat',
          summary: 'How to create a document from a conversation and get customer confirmation without paper or a digital signature.',
          blocks: [
            ['p', 'From an open chat, a manager can create a document: a quote, invoice, contract, or act. If the deal has products, they are added as line items automatically; the amount in words and totals are calculated automatically too.'],
            ['steps', [
              'Enter your business details once in "Settings → Documents" («Настройки → Документы»): company or sole proprietor name, BIN/IIN, address, bank, and signer. You can also add a Kaspi payment link there (a button will appear on the invoice page) and contract terms.',
              'In the chat, open "Documents" → "Create" («Документы» → «Создать»), choose a type, and review the line items.',
              'Wabio will insert a link to the document in the message field — send it to the customer in the same messaging app.',
              'The customer can open the document from the link, print it, or save it as a PDF.',
            ]],
            ['h3', 'Signature'],
            ['p', 'To sign a contract or act (or confirm an invoice or quote), the customer clicks a button on the document page and sends a prewritten message with a one-time 6-digit code to your chat. The document is marked as signed only if the code comes from that customer’s chat, tying the signature to their number.'],
            ['note', 'Business details are added only to new documents — previously issued documents do not change. The default contract terms are a standard template; have a lawyer review them.'],
          ],
        },
        {
          slug: 'payments',
          title: 'Deal payments and Kaspi receipts',
          summary: 'How to see what a customer has paid and still owes, and how Wabio detects Kaspi receipts in chat.',
          blocks: [
            ['p', 'The "Payments" («Оплаты») button in a chat shows the deal amount, how much has been paid, and the balance due. You can record a payment manually, for example, for cash or a bank transfer.'],
            ['h3', 'Kaspi receipts'],
            ['p', 'If a customer sends a Kaspi PDF receipt in chat, Wabio recognizes it and records a payment with the status "Awaiting confirmation." The manager just needs to check that the payment arrived and confirm it. Other PDFs (contracts, price lists) are ignored, and sending the same receipt again will not count it twice.'],
            ['p', 'A confirmed payment can trigger automations with the "Payment received" trigger — for example, moving a deal to the "In production" stage.'],
          ],
        },
        {
          slug: 'kaspi-shop',
          title: 'Kaspi Shop: orders become deals automatically',
          summary: 'How to connect your store on Kaspi.kz so orders appear in Wabio and customers receive a message.',
          blocks: [
            ['p', 'Orders from Kaspi.kz automatically appear as deals with the customer, order items, and total. Deal statuses are updated too: a fulfilled order is marked as won, and a canceled order as lost.'],
            ['steps', [
              'In your Kaspi seller account, find the API token section in your store settings and create a token. If you cannot find it, ask Kaspi partner support how to get a Shop API token.',
              'In Wabio, go to "Settings → Kaspi Shop" («Настройки → Kaspi Магазин»), paste the token, and click "Connect" («Подключить»).',
              'Choose the pipeline stage for new orders and, if you like, turn on automatic order acceptance.',
              'Set up a message for the customer, such as a thank-you for the order and delivery times.',
            ]],
            ['warn', 'The customer has not messaged you on Kaspi yet, so WhatsApp only allows you to send an approved template as your first message. Create a template ahead of time (see "Automation" → "Message templates and broadcasts" («Автоматизация» → «Шаблоны сообщений и рассылки»)) and select it in your Kaspi settings.'],
            ['p', 'Wabio checks for new orders regularly. You can see the time of the last check in settings, where there is also a button to check now.'],
          ],
        },
        {
          slug: 'meta-ads-capi',
          title: 'Meta ads: Conversions API',
          summary: 'How to tell Meta which customers from Click-to-WhatsApp ads made a purchase so your ads can find similar customers.',
          blocks: [
            ['p', 'If you run "Click to WhatsApp" ads, Meta sees only the click. Wabio tells Meta what happened next: the customer became a lead, qualified, or made a purchase. Your ads can then optimize for buyers, not just people who clicked the button.'],
            ['steps', [
              'Open "Settings → Meta Ads" («Настройки → Реклама Meta») (the "Ads agent" is required).',
              'Map your pipeline stages to events. For example, "New" — lead, "Measurement" — qualified, "Paid" — purchase.',
              'Save. From then on, events are sent automatically when a customer from an ad moves to a new deal stage.',
            ]],
            ['p', 'The section shows a delivery log and recent ad inquiries, making it easy to check that everything is working.'],
          ],
        },
      ],
    },
  },

  // ─────────────────────────── Mini-apps ───────────────────────────
  {
    after: 'sales-tools',
    chapter: {
      slug: 'mini-apps',
      title: 'Mini-apps',
      desc: 'Online booking, tracking, and other customer pages — built with words',
      icon: 'LayoutGrid',
      articles: [
        {
          slug: 'mini-apps-overview',
          title: 'What are mini-apps?',
          summary: 'How to create an online booking page, form, or tracking tool without a developer and share it with customers in chat.',
          blocks: [
            ['p', 'A mini-app is a small page built for your needs: booking an appointment with a service provider, a form, a calculator, or inventory tracking. Describe what you need in plain language, such as "barber booking: services, barbers, available times," and AI will build the app in a minute or two.'],
            ['steps', [
              'Open the "Apps" («Приложения») tab and describe what you need.',
              'Wait for AI to build the page, then review it in the preview.',
              'Ask for changes in plain language: "add a barber selection," "make the button green."',
              'Publish it — the app will get a public link that you can send to customers in chat or add to your profile.',
            ]],
            ['p', 'Information customers submit (such as bookings) is saved in Wabio and visible to your team. The AI seller can offer customers published apps, such as a booking link.'],
            ['note', 'Mini-apps require AI to be enabled.'],
          ],
        },
      ],
    },
  },

  // ─────────────────────────── Plan ───────────────────────────
  {
    after: 'settings',
    chapter: {
      slug: 'billing',
      title: 'Plan and billing',
      desc: 'How much Wabio costs, what is included, and how the trial works',
      icon: 'CreditCard',
      articles: [
        {
          slug: 'how-pricing-works',
          title: 'How pricing works',
          summary: 'Base team, seats, agents and channels: what makes up your bill.',
          blocks: [
            ['p', `The Wabio base team costs ${money(BASE_PRICE)} per month and includes one seat. Each extra seat is ${money(EXTRA_SEAT_PRICE)} per month, and you add other agents and channels as you need them. Use the calculator on the "Pricing" («Тарифы») page of our website to get an exact estimate — it will match your bill. Prices exclude VAT.`],
            ['h3', 'What the base team includes'],
            ['list', [
              'One WhatsApp Business number, a shared inbox, templates and saved replies.',
              'CRM: deals, pipelines, tasks, contacts, tags and fields, documents and a catalog.',
              'Bots, automations, chat routing, analytics and the activity log.',
              `The mobile app and ${BASE_STORAGE_GB} GB for photos and videos.`,
            ]],
            ['h3', 'Prices'],
            ['table', ['Item', 'Per month'], priceRows('en')],
            ['h3', 'Setup and payment terms'],
            ['list', [
              `Monthly: turnkey setup is ${money(SETUP_PRICE)}, charged once.`,
              '3 months ahead: free setup.',
              `12 months ahead: free setup and ${Math.round(YEARLY_DISCOUNT * 100)}% off everything.`,
            ]],
            ['p', 'If your company paid for the previous per-seat plan, it keeps working as before until the paid period ends. You can see your plan and total in "Settings → Plan and billing" («Настройки → Тариф и оплата»).'],
            ['note', 'Meta charges separately for WhatsApp message templates at its own rates, and that money goes to Meta. Replying to customers who messaged you first is free.'],
          ],
        },
        {
          slug: 'trial-and-payment',
          title: 'Trial and payment',
          summary: 'What is available during the trial, how to pay, and what changes after you pay.',
          blocks: [
            ['p', `After you register, your company gets a ${TRIAL_DAYS}-day trial with access to all agents and channels, with no limits. No card required.`],
            ['steps', [
              'Choose the plan you need using the calculator on our website or in "Settings → Plan and billing" («Настройки → Тариф и оплата»).',
              'Contact support using the chat button in Wabio, and we will send an invoice to your company.',
              'After payment, your plan starts with the number of seats and agents you selected. You can see the end date of your paid period in "Plan and billing" («Тариф и оплата»).',
            ]],
            ['p', 'After you pay, you cannot invite more team members than you have paid seats, and broadcasts and Meta Ads open only if you have the Repeat sales agent and the Ads agent. To add a seat or an agent, contact support and we will update your invoice.'],
          ],
        },
      ],
    },
  },

  // ─────────────────────────── Security ───────────────────────────
  {
    after: 'billing',
    chapter: {
      slug: 'security',
      title: 'Security and data',
      desc: 'Where your data is stored, who can see it, the activity log, exports, and deletion',
      icon: 'ShieldCheck',
      articles: [
        {
          slug: 'data-and-security',
          title: 'How Wabio protects your data',
          summary: 'Where conversations are stored, who can access them, and how messaging app keys are protected.',
          blocks: [
            ['list', [
              'Wabio uses official Meta and Telegram APIs — your number will not be blocked for using an "unofficial client," and your conversations do not pass through third-party intermediaries.',
              'Each company’s conversations, contacts, and deals are isolated. Team members see only their own company’s data.',
              'WhatsApp access keys and your OpenAI key are stored in encrypted form.',
              'Copies of attachments are stored privately and can be opened only by company team members after they sign in.',
              'Roles control access within your company: managers see their own chats, while admins see everything (see the "Team" chapter).',
            ]],
          ],
        },
        {
          slug: 'activity-log',
          title: 'Activity log',
          summary: 'How to see who changed a deal, deleted a contact, or updated settings.',
          blocks: [
            ['p', 'The activity log in "Settings → Data and activity log" («Настройки → Данные и журнал») records team members’ actions: creating, updating, and deleting deals, contacts, tasks, and settings — who did what and when. Technical events like "a new message arrived" are not recorded, so the log stays easy to read.'],
            ['note', 'The activity log is included in the base team.'],
          ],
        },
        {
          slug: 'export-and-deletion',
          title: 'Exporting data and deleting an account',
          summary: 'How to export contacts and what happens when a team member’s account is deleted.',
          blocks: [
            ['p', 'You can export your contacts to a file at any time in "Settings → Data and activity log → Import and export" («Настройки → Данные и журнал → Импорт и экспорт»). Your data belongs to you.'],
            ['p', `A team member can delete their account in their account settings. Access is removed immediately, and the company owner and admins receive an email. The team member’s data is permanently erased after ${14} days — you can cancel the deletion during that period by contacting support.`],
            ['p', 'To delete all of your company’s data, contact support. For details, see the "Data deletion" («Удаление данных») page on our website.'],
          ],
        },
      ],
    },
  },
]
