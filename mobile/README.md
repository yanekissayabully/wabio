# Wabio mobile

Мобильное приложение на Expo (React Native). Живёт в той же репе, что и сайт, и ходит в тот же API.

## Запуск

```bash
cd mobile
npm install
npm start
```

Открой приложение **Expo Go** на телефоне и отсканируй QR-код из терминала. Apple Developer и Google Play для этого не нужны.

## Окружение

- По умолчанию API — боевой сайт (`https://wabio.kz`).
- Для разработки на тестовом окружении создай `mobile/.env.local`:
  `EXPO_PUBLIC_API_URL=https://<адрес_preview_деплоя>`
  Не указывай боевой адрес, когда тестируешь новые экраны.

## Структура

- `app/` — экраны (expo-router, файловая маршрутизация).
- `lib/api.ts` — общий клиент к API сайта.

## Что ещё не сделано

- Вход и хранение токена (bearer-токен через Neon Auth, см. [wabio-project-status.md](../wabio-project-status.md)).
- Экраны чатов, сделок и уведомлений.
- Push-уведомления.
