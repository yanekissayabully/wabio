import { PrismaClient } from '@prisma/client'
import { logActivity } from './activity-log'
import { encryptToken, decryptToken } from './token-crypto'

// Стандартный паттерн для Next.js: держим один инстанс PrismaClient между
// hot-reload'ами в dev, иначе на каждое сохранение файла плодятся новые
// подключения к базе и Neon быстро упрётся в лимит соединений.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

const basePrisma = globalForPrisma.prisma ?? new PrismaClient()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = basePrisma

// Единая точка журналирования (см. lib/activity-log.ts) — расширяем клиент
// один раз здесь, и дальше вообще все db.*.create/update/upsert/delete по
// всему приложению автоматически попадают в ActivityLog, без ручной правки
// полусотни API-роутов.
// Прозрачное шифрование access-токенов WhatsApp-аккаунтов (см.
// lib/token-crypto.ts) — база хранит только зашифрованное значение,
// расшифровывается само по себе при любом прямом чтении db.whatsAppAccount.*.
// Не ловит вложенные include (например, db.template.findUnique({include:
// {whatsappAccount: true}})) — Prisma-расширения работают по модели верхнего
// уровня запроса, а не по вложенным связям. Такие места (их немного)
// расшифровывают явно сами, см. использования decryptToken() по коду.
function decryptRow<T extends { accessToken?: string | null } | null>(row: T): T {
  if (row && typeof row.accessToken === 'string') row.accessToken = decryptToken(row.accessToken)
  return row
}

export const db = basePrisma.$extends({
  name: 'activity-log',
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        return logActivity({ basePrisma, model, operation, args, query })
      },
    },
  },
}).$extends({
  name: 'whatsapp-token-encryption',
  query: {
    whatsAppAccount: {
      async create({ args, query }) {
        if (typeof args.data.accessToken === 'string') args.data.accessToken = encryptToken(args.data.accessToken)
        return decryptRow(await query(args))
      },
      async update({ args, query }) {
        if (typeof args.data.accessToken === 'string') args.data.accessToken = encryptToken(args.data.accessToken)
        return decryptRow(await query(args))
      },
      async upsert({ args, query }) {
        if (typeof args.create.accessToken === 'string') args.create.accessToken = encryptToken(args.create.accessToken)
        if (typeof args.update.accessToken === 'string') args.update.accessToken = encryptToken(args.update.accessToken)
        return decryptRow(await query(args))
      },
      async updateMany({ args, query }) {
        if (typeof args.data.accessToken === 'string') args.data.accessToken = encryptToken(args.data.accessToken)
        return query(args)
      },
      async findUnique({ args, query }) {
        return decryptRow(await query(args))
      },
      async findFirst({ args, query }) {
        return decryptRow(await query(args))
      },
      async findMany({ args, query }) {
        const rows = await query(args)
        return Array.isArray(rows) ? rows.map((r: any) => decryptRow(r)) : rows
      },
    },
    // Токены Instagram шифруются так же, как токены WhatsApp (см. выше).
    instagramAccount: {
      async create({ args, query }) {
        if (typeof args.data.accessToken === 'string') args.data.accessToken = encryptToken(args.data.accessToken)
        return decryptRow(await query(args))
      },
      async update({ args, query }) {
        if (typeof args.data.accessToken === 'string') args.data.accessToken = encryptToken(args.data.accessToken)
        return decryptRow(await query(args))
      },
      async upsert({ args, query }) {
        if (typeof args.create.accessToken === 'string') args.create.accessToken = encryptToken(args.create.accessToken)
        if (typeof args.update.accessToken === 'string') args.update.accessToken = encryptToken(args.update.accessToken)
        return decryptRow(await query(args))
      },
      async findUnique({ args, query }) {
        return decryptRow(await query(args))
      },
      async findFirst({ args, query }) {
        return decryptRow(await query(args))
      },
      async findMany({ args, query }) {
        const rows = await query(args)
        return Array.isArray(rows) ? rows.map((r: any) => decryptRow(r)) : rows
      },
    },
    // Токены Telegram-ботов шифруются так же (поле accessToken).
    telegramAccount: {
      async create({ args, query }) {
        if (typeof args.data.accessToken === 'string') args.data.accessToken = encryptToken(args.data.accessToken)
        return decryptRow(await query(args))
      },
      async update({ args, query }) {
        if (typeof args.data.accessToken === 'string') args.data.accessToken = encryptToken(args.data.accessToken)
        return decryptRow(await query(args))
      },
      async upsert({ args, query }) {
        if (typeof args.create.accessToken === 'string') args.create.accessToken = encryptToken(args.create.accessToken)
        if (typeof args.update.accessToken === 'string') args.update.accessToken = encryptToken(args.update.accessToken)
        return decryptRow(await query(args))
      },
      async findUnique({ args, query }) {
        return decryptRow(await query(args))
      },
      async findFirst({ args, query }) {
        return decryptRow(await query(args))
      },
      async findMany({ args, query }) {
        const rows = await query(args)
        return Array.isArray(rows) ? rows.map((r: any) => decryptRow(r)) : rows
      },
    },
  },
})
