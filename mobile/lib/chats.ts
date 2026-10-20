import { authorizedFetch } from './api'

export type Chat = {
  contactId: string
  name: string | null
  waId: string
  lastMessageAt: string | null
  preview: string
  lastDirection: 'INBOUND' | 'OUTBOUND' | null
}

export type ChatMessage = {
  id: string
  direction: 'INBOUND' | 'OUTBOUND'
  type: string
  body: string | null
  status: string
  mediaId: string | null
  mediaMimeType: string | null
  createdAt: string
  sender: { name: string | null; email: string } | null
}

export const listChats = () => authorizedFetch<{ chats: Chat[] }>('/api/mobile/chats')

export const getChat = (contactId: string) =>
  authorizedFetch<{ contact: { id: string; name: string | null; waId: string }; messages: ChatMessage[] }>(
    `/api/mobile/chats/${contactId}`
  )

export const sendText = (contactId: string, text: string) =>
  authorizedFetch<{ ok: true; messageId: string }>(`/api/mobile/chats/${contactId}`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  })
