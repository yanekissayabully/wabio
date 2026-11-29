// Лёгкая шина для подавления самоуведомлений: когда пользователь сам
// создаёт/переназначает задачу или сделку на себя, NotificationCenter не
// должен тут же показать тост "вам назначено" по его же собственному
// действию. Компоненты, выполняющие такие мутации, зовут markSelfAction()
// сразу после успешного запроса — это сдвигает точку отсчёта поллинга вперёд.
export const SELF_ACTION_EVENT = 'wabio:self-action'

export function markSelfAction() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SELF_ACTION_EVENT))
}

// Сигнал "что-то в компании изменилось" — NotificationCenter шлёт его на
// каждый тик поллинга, где нашлись реальные изменения (см. компонент). Часть
// экранов (InboxView) получает данные пропсами с сервера и обновляется через
// router.refresh(); но многие панели в Настройках (доска сделок, задачи и
// т.д.) — самостоятельные клиентские компоненты с собственным fetch() —
// router.refresh() их не трогает. Такие панели подписываются на это событие
// и сами перезапускают свой load().
export const LIVE_UPDATE_EVENT = 'wabio:live-update'

export function markLiveUpdate() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(LIVE_UPDATE_EVENT))
}

// Сигнал "в этих чатах что-то изменилось" (новое сообщение, статус, ответственный) — NotificationCenter шлёт его
// с id чатов, InboxView дотягивает только эти строки через /api/chats/list?ids=…, без пересборки всей страницы.
export const CHATS_CHANGED_EVENT = 'wabio:chats-changed'

export function markChatsChanged(ids: string[]) {
  if (typeof window !== 'undefined' && ids.length) window.dispatchEvent(new CustomEvent<string[]>(CHATS_CHANGED_EVENT, { detail: ids }))
}
