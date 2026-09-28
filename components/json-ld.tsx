// JSON.stringify экранирует кавычки сам, но не "</script>" внутри строк —
// теоретическая XSS-дыра, если бы данные приходили от пользователя; здесь
// они все статические (из lib/schema.ts и контента, который пишем мы сами),
// но экранируем всё равно — дешёвая страховка, ноль риска для будущих правок.
export function JsonLd({ data }: { data: object }) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c')
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />
}
