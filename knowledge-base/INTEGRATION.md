# Интеграция в basepdd.com

## Рекомендуемые страницы

- `/pdd` - главная базы знаний с 15 тематическими разделами.
- `/pdd/znaki` - фильтруемый каталог знаков.
- `/pdd/znaki/[slug]` - карточка одного знака.
- `/pdd/razmetka` - дорожная разметка.
- `/pdd/pravila/[chapter]` - глава официальных Правил.
- `/pdd/poisk?q=` - общий поиск по номеру, названию и тексту.

В шапку сайта логично добавить пункт «База ПДД» рядом с «Билеты» и «Вопросы». На карточке вопроса можно показывать ссылки `Связанные материалы` на знак или главу Правил.

## Модель данных

```ts
export type PddSign = {
  id: string;
  category_id: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  name_ru: string;
  official_context_ru: string;
  slug: string;
  images: string[];
  source_page: number | null;
};
```

Для двуязычного сайта лучше хранить локализуемые поля объектами, не дублировать сущности:

```ts
type LocalizedText = { ru: string; kk?: string };
type LocalizedSign = Omit<PddSign, "name_ru" | "official_context_ru"> & {
  name: LocalizedText;
  official_context: LocalizedText;
};
```

## Подключение в Next.js

Если приложение собирается статически, JSON можно импортировать на сервере:

```ts
import signs from "@/knowledge-base/data/signs.ru.json";

export function getSignBySlug(slug: string) {
  return signs.find((sign) => sign.slug === slug);
}
```

Изображения следует скопировать в `public/kb/signs/`, а пути при сборке преобразовать из `assets/official-sign-figure/...` в `/kb/signs/...`.

Для каждой карточки генерируйте собственные `title`, `description`, canonical и JSON-LD типа `Article`. В метаданных обязательно указывать юрисдикцию «Республика Казахстан» и дату проверки редакции.

## Поиск

Минимальный поисковый документ:

```ts
const document = {
  id: sign.id,
  slug: sign.slug,
  title: `${sign.id} ${sign.name_ru}`,
  body: sign.official_context_ru,
  category: sign.category_id,
};
```

Номер знака должен иметь максимальный вес, затем точное название, затем контекст. Нормализуйте запросы `5 16 1`, `5-16-1` и `5.16.1` к одному виду.

## Контроль публикации

1. Не публиковать изображение, если в `official-figure-assets.json` стоит `needs-manual-link` и связь не подтверждена человеком.
2. Для Wikimedia-файлов открыть `file_page`, проверить лицензию и сохранить требуемую атрибуцию.
3. На каждой странице показывать дату нормативной редакции и ссылку на официальный источник.
4. Не смешивать ПДД Казахстана с российскими правилами, даже если графика знаков визуально совпадает.
5. После каждого изменения приказа пересобирать пакет и проходить дифф по идентификаторам, названиям и текстам.
