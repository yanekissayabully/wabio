// Общая валидация графа цепочки — используется и при создании, и при
// обновлении (app/api/flows). Проверяет только структуру (существование
// узлов/ссылок, обязательная ветка "иначе" у каждого "Вопроса") — не лезет
// в конкретные id тегов/шаблонов/сотрудников, это отвалится позже с понятной
// ошибкой прямо при выполнении конкретного действия (см. lib/bot-actions.ts).
const NODE_TYPES = ['message', 'question', 'add_tag', 'assign', 'create_task', 'send_template', 'end']

export function validateFlowNodes(nodes: unknown, startNodeId: unknown): string | null {
  if (!nodes || typeof nodes !== 'object' || Array.isArray(nodes)) return 'nodes должен быть объектом'
  const map = nodes as Record<string, any>
  const ids = Object.keys(map)
  if (ids.length === 0) return 'добавьте хотя бы один шаг'
  if (typeof startNodeId !== 'string' || !map[startNodeId]) return 'не выбран стартовый шаг'

  for (const id of ids) {
    const node = map[id]
    if (!node || typeof node !== 'object' || !NODE_TYPES.includes(node.type)) return `шаг ${id}: неизвестный тип`

    if (node.type === 'question') {
      if (!Array.isArray(node.branches) || node.branches.length === 0) return `шаг "${node.text || id}": нужна хотя бы одна ветка ответа`
      if (!node.branches.some((b: any) => !b.keyword)) return `шаг "${node.text || id}": нужна ветка "иначе" (без ключевого слова) — иначе диалог зависнет на неожиданном ответе`
      for (const b of node.branches) {
        if (b.next !== undefined && b.next !== null && !map[b.next]) return `шаг "${node.text || id}": ветка ведёт в несуществующий шаг`
      }
    } else if (node.type !== 'end') {
      if (node.next !== undefined && node.next !== null && !map[node.next]) return `шаг ${id}: "затем" ведёт в несуществующий шаг`
    }

    if (node.type === 'message' && !String(node.text ?? '').trim()) return 'заполните текст сообщения'
    if (node.type === 'question' && !String(node.text ?? '').trim()) return 'заполните текст вопроса'
    if (node.type === 'add_tag' && !node.tagId) return 'выберите тег'
    if (node.type === 'assign' && !node.userId) return 'выберите сотрудника'
    if (node.type === 'create_task' && !String(node.title ?? '').trim()) return 'заполните текст задачи'
    if (node.type === 'send_template' && !node.templateId) return 'выберите шаблон'
  }
  return null
}
