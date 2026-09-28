import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

// Единая OG-картинка по умолчанию для всего сайта — Next подхватывает файл
// из корня app/ для любого маршрута, у которого generateMetadata сам не
// задаёт openGraph.images (у наших маркетинговых/wabiopedia-страниц не
// задаёт — только title/description, см. app/[[...slug]]/page.tsx и
// app/kk/[[...slug]]/page.tsx). Без неё ссылка на wabio.kz в WhatsApp/
// Telegram/соцсетях разворачивалась вообще без превью.
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default async function OpengraphImage() {
  const logoBuf = await readFile(join(process.cwd(), 'public/wabio-logo-badge.png'))
  const logoSrc = `data:image/png;base64,${logoBuf.toString('base64')}`

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%', height: '100%', display: 'flex', flexDirection: 'column',
          justifyContent: 'center', alignItems: 'flex-start', padding: '80px',
          background: '#1c1a17', position: 'relative', overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute', top: -180, right: -140, width: 520, height: 520,
            borderRadius: '50%', background: '#3fa562', opacity: 0.35, filter: 'blur(20px)',
          }}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, position: 'relative' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoSrc} width={64} height={64} style={{ borderRadius: 16 }} />
          <span style={{ fontSize: 40, fontWeight: 700, color: '#f3f1ec' }}>Wabio</span>
        </div>
        <div style={{ display: 'flex', marginTop: 48, maxWidth: 880, fontSize: 58, fontWeight: 700, lineHeight: 1.15, color: '#f3f1ec', position: 'relative' }}>
          WhatsApp для бизнеса, который растёт
        </div>
        <div style={{ display: 'flex', marginTop: 28, fontSize: 26, color: '#a8a396', position: 'relative' }}>
          Официальный WhatsApp Business API · wabio.kz
        </div>
      </div>
    ),
    { ...size },
  )
}
