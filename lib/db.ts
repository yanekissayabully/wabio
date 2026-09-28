import { PrismaClient } from '@prisma/client'
import { logActivity } from './activity-log'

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
export const db = basePrisma.$extends({
  name: 'activity-log',
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        return logActivity({ basePrisma, model, operation, args, query })
      },
    },
  },
})
