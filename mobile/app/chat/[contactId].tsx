import { useCallback, useRef, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { Stack, useLocalSearchParams } from 'expo-router'

import * as ImagePicker from 'expo-image-picker'

import { API_URL, errorText } from '@/lib/api'
import { getChat, sendImage, sendText, type ChatMessage } from '@/lib/chats'
import { getJwt } from '@/lib/session'
import { usePolling } from '@/lib/usePolling'

// Фото показываем прямо в переписке — <Image> в React Native умеет слать
// заголовок Authorization вместе с запросом (source.headers), поэтому можно
// обращаться к тому же защищённому /api/media напрямую, без скачивания
// файла заранее. Видео/голосовые/документы пока только подписью — отдельный
// плеер и открытие файлов это следующий шаг.
function bubbleLabel(m: ChatMessage): string {
  const labels: Record<string, string> = { video: '🎥 Видео', audio: '🎤 Голосовое', document: '📄 Файл' }
  return (labels[m.type] ?? m.type) + (m.body ? `\n${m.body}` : '')
}

export default function ChatScreen() {
  const { contactId } = useLocalSearchParams<{ contactId: string }>()
  const [title, setTitle] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [jwt, setJwt] = useState<string | null>(null)
  const [contactWaId, setContactWaId] = useState<string | null>(null)
  const [accountId, setAccountId] = useState<string | null>(null)
  const listRef = useRef<FlatList>(null)
  // Прокручиваем вниз на новых сообщениях, только если человек и так внизу —
  // иначе обновление раз в 5 секунд выдёргивало бы его из истории, которую он читает.
  const stickToBottom = useRef(true)

  const load = useCallback(async (silent = false) => {
    if (!contactId) return
    if (!silent) setError(null)
    try {
      const [data, token] = await Promise.all([getChat(contactId), getJwt()])
      setTitle(data.contact.name || `+${data.contact.waId}`)
      // Не трогаем состояние, если ничего не поменялось — меньше перерисовок
      setMessages((prev) => {
        const last = data.messages[data.messages.length - 1]
        const prevLast = prev[prev.length - 1]
        const same = prev.length === data.messages.length && prevLast?.id === last?.id && prevLast?.status === last?.status
        return same ? prev : data.messages
      })
      setJwt(token)
      setContactWaId(data.contact.waId)
      setAccountId(data.whatsappAccountId)
    } catch (e) {
      if (!silent) setError(errorText(e, 'Не удалось загрузить переписку'))
    } finally {
      setLoading(false)
    }
  }, [contactId])

  usePolling(load)

  async function onSend() {
    const value = text.trim()
    if (!value || !contactId || sending) return
    setSending(true)
    setText('')
    try {
      await sendText(contactId, value)
      stickToBottom.current = true
      await load()
      listRef.current?.scrollToEnd({ animated: true })
    } catch (e) {
      setError(errorText(e, 'Не удалось отправить'))
      setText(value)
    } finally {
      setSending(false)
    }
  }

  async function onAttach() {
    if (sending || !contactWaId) return
    if (!accountId) {
      setError('Не удалось определить номер WhatsApp для этого чата. Отправьте первое сообщение с сайта.')
      return
    }
    // quality < 1 заодно сжимает фото на телефоне — быстрее грузится по мобильной сети
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 })
    if (picked.canceled || !picked.assets[0]) return

    setSending(true)
    setError(null)
    try {
      await sendImage(accountId, contactWaId, picked.assets[0].uri)
      stickToBottom.current = true
      await load()
      listRef.current?.scrollToEnd({ animated: true })
    } catch (e) {
      setError(errorText(e, 'Не удалось отправить фото'))
    } finally {
      setSending(false)
    }
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title }} />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) =>
            item.type === 'image' ? (
              <View style={[styles.bubble, styles.imageBubble, item.direction === 'OUTBOUND' ? styles.bubbleOut : styles.bubbleIn]}>
                {jwt && (
                  <Image
                    source={{ uri: `${API_URL}/api/media/${item.id}`, headers: { Authorization: `Bearer ${jwt}` } }}
                    style={styles.image}
                    resizeMode="cover"
                  />
                )}
                {item.body ? (
                  <Text style={[styles.caption, item.direction === 'OUTBOUND' ? styles.bubbleTextOut : styles.bubbleTextIn]}>{item.body}</Text>
                ) : null}
              </View>
            ) : (
              <View style={[styles.bubble, item.direction === 'OUTBOUND' ? styles.bubbleOut : styles.bubbleIn]}>
                <Text style={item.direction === 'OUTBOUND' ? styles.bubbleTextOut : styles.bubbleTextIn}>
                  {item.type === 'text' ? item.body ?? '' : bubbleLabel(item)}
                </Text>
              </View>
            )
          }
          scrollEventThrottle={100}
          onScroll={({ nativeEvent }) => {
            const { contentOffset, contentSize, layoutMeasurement } = nativeEvent
            stickToBottom.current = contentSize.height - (contentOffset.y + layoutMeasurement.height) < 80
          }}
          onContentSizeChange={() => {
            if (stickToBottom.current) listRef.current?.scrollToEnd({ animated: false })
          }}
        />
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.inputRow}>
        <Pressable style={[styles.attachButton, sending && styles.sendButtonDisabled]} onPress={onAttach} disabled={sending}>
          <Text style={styles.attachButtonText}>＋</Text>
        </Pressable>
        <TextInput
          style={styles.input}
          placeholder="Сообщение"
          value={text}
          onChangeText={setText}
          multiline
          editable={!sending}
        />
        <Pressable style={[styles.sendButton, (!text.trim() || sending) && styles.sendButtonDisabled]} onPress={onSend} disabled={!text.trim() || sending}>
          <Text style={styles.sendButtonText}>{sending ? '…' : '➤'}</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 12, gap: 6 },
  bubble: { maxWidth: '80%', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, marginVertical: 2 },
  imageBubble: { padding: 4, overflow: 'hidden' },
  image: { width: 220, height: 220, borderRadius: 10, backgroundColor: '#e4e4e7' },
  caption: { marginTop: 4, marginHorizontal: 6, marginBottom: 2 },
  bubbleIn: { alignSelf: 'flex-start', backgroundColor: '#f4f4f5' },
  bubbleOut: { alignSelf: 'flex-end', backgroundColor: '#16a34a' },
  bubbleTextIn: { color: '#18181b', fontSize: 15 },
  bubbleTextOut: { color: '#fff', fontSize: 15 },
  error: { color: '#dc2626', textAlign: 'center', paddingVertical: 4 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#e4e4e7' },
  input: { flex: 1, borderWidth: 1, borderColor: '#d4d4d8', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, maxHeight: 120, fontSize: 15 },
  attachButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#e4e4e7', alignItems: 'center', justifyContent: 'center' },
  attachButtonText: { fontSize: 20, color: '#3f3f46' },
  sendButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#16a34a', alignItems: 'center', justifyContent: 'center' },
  sendButtonDisabled: { opacity: 0.4 },
  sendButtonText: { color: '#fff', fontSize: 16 },
})
