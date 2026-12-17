<p align="center">
  <img src="public/wabio-logo-badge.png" width="88" alt="Wabio">
</p>

# Wabio

**A shared inbox and sales CRM for teams that sell through WhatsApp, Instagram and Telegram.**

[Русская версия](README.ru.md) · [Website](https://wabio.kz/en) · [Product guides](https://wabio.kz/en/wabiopedia) · [Local setup](#local-setup) · [Testing](#testing)

A customer asks whether a bouquet is available, sends a reference photo and returns the next day to confirm delivery. In Wabio, the next person on shift can open the conversation, see the quote, check who owns the deal and pick up the order without asking the customer to start again.

Wabio is built for teams in Kazakhstan. The product includes Russian, Kazakh and English interfaces, prices in tenge and workflows for local businesses.

> **Repository status**
>
> This is the private application repository. It has no open-source license. The hosted service and the code in a particular checkout may be different versions. See [version scope](#version-scope) before following release-specific instructions.

## What teams can do

| Workflow | How it works |
| --- | --- |
| Share conversations | Assign chats, filter by folder, reply with templates and review messages and attachments in context. |
| Track a sale | Link a contact to a deal, choose a pipeline stage, add custom fields, schedule a task and record a payment. |
| Automate follow-up | Trigger a rule on a keyword or a missed reply. A multi-step flow can ask a question and resume when the customer answers. |
| Use AI selectively | Give staff suggested replies or configure an agent to respond under workspace rules. AI features require a configured provider. |
| Keep the phone in use | Eligible WhatsApp Business accounts can use Coexistence to share supported individual conversations with the mobile app. |
| Work on mobile | The [Expo app](mobile/README.md) opens the web inbox in a WebView and adds native mobile features. Set its API URL to a test environment before development. |

## How a message becomes a deal

```mermaid
flowchart LR
    WA["WhatsApp"] --> Hooks["Channel webhooks"]
    IG["Instagram"] --> Hooks
    TG["Telegram"] --> Hooks
    Hooks --> Scope["Resolve account and workspace"]
    Scope --> Chat["Contact and message"]
    Chat --> Inbox["Team inbox"]
    Chat --> Policy{"Deal policy"}
    Policy --> Existing["Keep existing history"]
    Policy --> New["Create and assign deal"]
    Chat --> Rules["Rules and conversation flows"]
    Rules --> Reply["Channel reply"]
```

A `Company` represents a workspace. A `Contact` can have many messages and multiple deals. Each deal belongs to a pipeline stage. A `FlowRun` stores a conversation's progress between messages so a flow can wait for a reply across requests.

The deal creation policy matters when a returning customer writes again.

| `Company.dealAutoCreateMode` | When a new inbound message can create a deal |
| --- | --- |
| `ONLY_IF_NO_OPEN` | The contact has no open deal. |
| `NEVER_IF_ANY` | The contact has no deal history at all. |
| `ALWAYS` | Every new inbound message is treated as a separate sales opportunity. |

For a support desk or a shop that often receives several messages per order, start with `ONLY_IF_NO_OPEN`. Use `ALWAYS` only if that behavior fits the workflow.

## Local setup

The web app uses **Next.js 16.3 App Router, React 19, TypeScript, Tailwind CSS 4, Prisma 6 and PostgreSQL**. Use Node.js 22 and the pnpm version pinned in [package.json](package.json). The migration history has been checked on empty PostgreSQL 17 databases.

### 1. Install dependencies

```sh
git clone https://github.com/yanekissayabully/wabio.git
cd wabio
pnpm install --frozen-lockfile
```

Cloning requires repository access. If pnpm is unavailable, replace `pnpm` in any command with `npx --yes pnpm@10.34.5`. The install runs `prisma generate`. The mobile app has its own dependencies.

### 2. Configure a development workspace

Create an isolated Neon database with Neon Auth enabled. Allow `http://localhost:3000` as a trusted origin for that development environment and configure email verification. Wabio reads the `neon_auth` schema in the same database as its application data. PostgreSQL alone is enough to test migrations, but the full sign-up flow also needs Neon Auth.

Create a **local, untracked** `.env` file in the repository root. Replace all placeholders. Prisma CLI and the app must point at the same development database. Check for conflicting values in `.env.local` or your shell before migrating.

```dotenv
DATABASE_URL="postgresql://USER:PASSWORD@POOLED_HOST/DATABASE?sslmode=require"
DATABASE_URL_UNPOOLED="postgresql://USER:PASSWORD@DIRECT_HOST/DATABASE?sslmode=require"
NEON_AUTH_BASE_URL="https://YOUR_DEV_AUTH_ENDPOINT"
NEON_AUTH_COOKIE_SECRET="REPLACE_WITH_RANDOM_SECRET"
TOKEN_ENCRYPTION_KEY="REPLACE_WITH_BASE64_OF_32_RANDOM_BYTES"
CRON_SECRET="REPLACE_WITH_ANOTHER_RANDOM_SECRET"
RESEND_API_KEY="REPLACE_WITH_DEVELOPMENT_RESEND_KEY"
SITE_URL="http://localhost:3000"
```

Use the full Auth URL from the development branch. Generate each secret independently by running this command three times.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Keep the encryption key stable for the life of the database. Existing encrypted channel credentials depend on it. The [mail client](lib/resend.ts) also needs a nonempty Resend key at build time. Use a test mail configuration for development.

### 3. Apply migrations and start

```sh
pnpm exec prisma migrate deploy
pnpm exec prisma migrate status
pnpm dev
```

Open [sign-up](http://localhost:3000/signup), confirm your email and enter the [Inbox](http://localhost:3000/inbox). The first owner of a workspace can manage that workspace. Platform administration at `/admin` uses separate permissions.

### 4. Explore without a live messaging account

Open the new workspace once to initialize its pipeline. In an **empty development workspace only**, run the [sample data script](scripts/seed-demo.cjs) with the email you registered.

```sh
node --env-file=.env scripts/seed-demo.cjs owner@example.test
```

Reload Inbox. The script creates six sample conversations and six deals under a simulated WhatsApp account. Open a conversation, move its deal to another stage and reload the board. No real WhatsApp number is connected by the script. Do not use this setup to test outbound delivery.

## Connecting services

Use dedicated test accounts and an HTTPS callback origin for inbound webhooks. Choose a separate workspace from the sample data above. The settings for [channels](http://localhost:3000/inbox?tab=settings&section=channels) and [AI](http://localhost:3000/inbox?tab=settings&section=ai) are independent.

| Service | Configuration | Verification |
| --- | --- | --- |
| WhatsApp Cloud API | `META_APP_ID`, `META_APP_SECRET`, `NEXT_PUBLIC_META_APP_ID`, `NEXT_PUBLIC_META_CONFIG_ID`, `WABIO_VERIFY_TOKEN` | Register `/api/webhook`, verify the subscription and check a private conversation in both directions. |
| Instagram | `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, `INSTAGRAM_REDIRECT_URI`, `INSTAGRAM_VERIFY_TOKEN` | The OAuth callback is `/api/instagram/callback`. Events arrive at `/api/webhook/instagram`. |
| Telegram | Enter a test bot token in the channel settings. | Wabio uses a per-account `/api/webhook/telegram/[id]` endpoint and checks the webhook secret. |
| AI | Configure an API key for the test workspace and review the knowledge base. | Test a suggested reply before enabling automatic responses. |
| Media archive | `BLOB_READ_WRITE_TOKEN` for separate test storage | Verify attachment access from two accounts with different permissions. |
| Scheduled work | Server-only `CRON_SECRET` and [the schedule](vercel.json) | The local development server does not run Vercel schedules by itself. |

Only public identifiers belong in `NEXT_PUBLIC_*` variables. Keep channel secrets, database URLs, personal messages and payment receipts out of the repository, browser bundles and bug reports.

## Code map

| Entry point | Responsibility |
| --- | --- |
| [app](app) · [components](components) | App Router pages, API routes and shared UI |
| [Inbox](components/inbox-view.tsx) · [Deal board](components/deals-board.tsx) | Conversation workspace and pipeline interactions |
| [Channel handlers](app/api/webhook) · [Outbound delivery](lib/channel-send.ts) | Receive provider events and route replies |
| [Schema](prisma/schema.prisma) · [Migrations](prisma/migrations) | Workspace data model and database history |
| [Auth](lib/auth) · [Chat access](lib/chat-access.ts) · [Permissions](lib/permissions.ts) | Identity, resource visibility and role checks |
| [Rules](lib/automations-engine.ts) · [Flows](lib/flows-engine.ts) · [Agent](lib/ai-agent.ts) | Event handling, stateful conversations and optional AI replies |
| [Scheduled routes](app/api/cron) · [Inbox health](lib/inbound-health.ts) | Background processing and delivery monitoring |
| [Knowledge base](knowledge-base/README.md) · [Mobile](mobile/README.md) | Additional documentation and separate mobile setup |

## Version scope

The GitHub baseline `6d83521` contains Inbox, the CRM, channels, automation flows and the sample data script. The December 17, 2026 hosted release also includes the Office workspace, a node-based flow editor, WhatsApp recovery and an automated test suite. Check your tree for `app/office` and `scripts/webhook.test.cjs` before using those features. This documentation does not upgrade an older checkout.

On a checkout with WhatsApp recovery, the handler verifies the signature, records the event and writes each message and its related CRM changes in a transaction. A repeated provider message ID cannot create another deal. Scheduled retries cover verified events that reached the journal but did not finish processing. They cannot recover an event the provider never sent. Imported Coexistence history does not start new sales flows.

## Testing

Run these checks from the web application root with development configuration loaded.

```sh
pnpm exec tsc --noEmit --incremental false
pnpm build
pnpm start
```

Run TypeScript separately because [the Next.js configuration](next.config.mjs) allows a production build to finish with type errors. Stop `pnpm dev` before building. Verify that a signed-out visit to `/inbox` redirects to login, a signed-in owner can open the seeded deal, and a user in another workspace cannot read it.

<details>
<summary>Additional checks for checkouts with the automated suite</summary>

Run these focused tests without live provider accounts. The SEO audit reads the output of a successful build.

```sh
node --test scripts/inbox-history.test.cjs scripts/inbound-health.test.cjs scripts/site-analytics.test.cjs
pnpm seo:audit
```

To exercise real transactions, create a **disposable local PostgreSQL database** and a separate `.env.webhook.local` file. Use the same local connection for all three variables and keep the query string exactly as shown.

```dotenv
DATABASE_URL="postgresql://USER:PASSWORD@127.0.0.1:5432/wabio_test?schema=webhook_test"
DATABASE_URL_UNPOOLED="postgresql://USER:PASSWORD@127.0.0.1:5432/wabio_test?schema=webhook_test"
WEBHOOK_TEST_DATABASE_URL="postgresql://USER:PASSWORD@127.0.0.1:5432/wabio_test?schema=webhook_test"
```

Start with no exported database variables in your shell. Node's `--env-file` preserves existing environment variables. Verify the destination before initializing the test schema.

```sh
node --env-file=.env.webhook.local node_modules/prisma/build/index.js db push --skip-generate
node --env-file=.env.webhook.local --test scripts/webhook.test.cjs
```

The suite exercises concurrent delivery, rollback, retry, late messages and Coexistence attachments. It uses synthetic conversations and replaces external delivery services with test doubles.

</details>

## Troubleshooting

| Symptom | First check |
| --- | --- |
| `Invalid origin` after login | Compare the exact scheme, host and port in your browser with the allowed origin on the development Auth branch. |
| Missing `neon_auth.user` | Check that Auth is enabled on the database branch used by both Prisma URLs. |
| The sample script cannot find stages | Sign in to the test workspace once, then confirm the account email and database. |
| Outbound mail fails | Check the development Resend key and the sender identity configured in `lib/resend.ts`. |
| No incoming messages | Check the provider subscription, account mapping, public callback URL and signing secret. A quiet test line can have no webhook traffic. |

## Working on Wabio

Reproduce issues with synthetic data. Keep a change focused on one workflow and describe the user-visible result, verification steps and rollback plan in the pull request. Include a migration when the schema changes. For changes to conversation access, test at least two workspaces and both assigned and unassigned deals.

Report suspected security issues privately to the maintainers. Remove customer identifiers, tokens, raw webhook bodies and credentials from examples.

## License

Wabio is maintained as a private commercial application. This repository does not grant an open-source license. Contact the maintainers before redistributing code or assets. Third-party packages, media and trademarks remain subject to their respective terms.
