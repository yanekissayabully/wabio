'use server'

import { auth } from '@/lib/auth/server'
import { redirect } from 'next/navigation'

export async function signInWithEmail(_prevState: { error?: string } | null, formData: FormData) {
  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  const password = String(formData.get('password') ?? '')

  const { error } = await auth.signIn.email({ email, password })
  if (error) {
    if (error.message?.toLowerCase().includes('verif')) {
      redirect(`/verify-email?email=${encodeURIComponent(email)}`)
    }
    return { error: error.message || 'GENERIC_LOGIN_ERROR' }
  }

  redirect('/inbox')
}
