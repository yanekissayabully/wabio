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

export type ChatDetail = {
  contact: { id: string; name: string | null; waId: string }
  whatsappAccountId: string | null
  messages: ChatMessage[]
}

export const getChat = (contactId: string) => authorizedFetch<ChatDetail>(`/api/mobile/chats/${contactId}`)

// Фото уходит на тот же маршрут, что и с сайта (/api/whatsapp/send-media):
// там же сервер приводит картинку к 8-битному JPEG, которого ждёт Meta.
export function sendImage(whatsappAccountId: string, waId: string, uri: string) {
  const form = new FormData()
  form.append('whatsappAccountId', whatsappAccountId)
  form.append('to', waId)
  // React Native принимает { uri, name, type } вместо Blob — это штатный способ загрузки файла
  form.append('file', { uri, name: 'photo.jpg', type: 'image/jpeg' } as unknown as Blob)
  return authorizedFetch<{ ok: true; messageId: string }>('/api/whatsapp/send-media', { method: 'POST', body: form })
}

export const sendText = (contactId: string, text: string) =>
  authorizedFetch<{ ok: true; messageId: string }>(`/api/mobile/chats/${contactId}`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  })
