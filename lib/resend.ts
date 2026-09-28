import { Resend } from 'resend'

export const resend = new Resend(process.env.RESEND_API_KEY)

// Домен wabio.kz подтверждён в Resend (01.09.2026) — шлём с брендированного адреса.
export const MAIL_FROM = 'Wabio <invites@wabio.kz>'
