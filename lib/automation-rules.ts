import type { AutomationTriggerType } from '@prisma/client'
import type { AutomationAction } from '@/lib/automations-engine'
import { checkWebhookUrl } from '@/lib/automation-webhook'

// Какие условия и действия можно сохранять в правилах (общая проверка для создания и правки).
export const TRIGGER_TYPES: AutomationTriggerType[] = [
  'KEYWORD', 'NEW_CONTACT', 'NO_REPLY_TIMEOUT', 'OUTSIDE_HOURS', 'CLIENT_SILENT',
  'DOCUMENT_SIGNED', 'PAYMENT_RECEIVED', 'PAYMENT_FULL', 'DEAL_CREATED', 'STAGE_CHANGED', 'DEAL_WON', 'DEAL_LOST', 'DEAL_STUCK',
]
export const ACTION_TYPES = ['SEND_TEXT', 'SEND_TEMPLATE', 'ADD_TAG', 'REMOVE_TAG', 'ASSIGN', 'CREATE_TASK', 'MOVE_STAGE', 'NOTIFY', 'WEBHOOK']

// null — всё в порядке, иначе текст ошибки для пользователя.
export async function validateActions(actions: unknown): Promise<string | null> {
  if (!Array.isArray(actions) || actions.length === 0) return 'Нужно хотя бы одно действие'
  if (actions.length > 10) return 'Не больше 10 действий в одном правиле'
  for (const a of actions as AutomationAction[]) {
    if (!a || typeof a !== 'object' || !ACTION_TYPES.includes(a.type)) return 'Неизвестное действие'
    if (a.type === 'WEBHOOK') {
      const problem = await checkWebhookUrl(String(a.url ?? ''))
      if (problem) return `Webhook: ${problem}`
    }
    if (a.type === 'NOTIFY' && !String(a.text ?? '').trim()) return 'Напишите текст уведомления'
  }
  return null
}
