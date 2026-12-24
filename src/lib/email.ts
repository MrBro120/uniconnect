import 'server-only'

// Optional email through Resend (free tier). If RESEND_API_KEY is not set, emails are skipped
// and in-app notifications still work. Set RESEND_API_KEY and EMAIL_FROM in Vercel to switch it on.
export async function sendEmail(to: string, subject: string, text: string) {
  const key = process.env.RESEND_API_KEY
  if (!key || !to) return false
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM || 'UniConnect <onboarding@resend.dev>', to, subject, text }),
    })
    return res.ok
  } catch {
    return false
  }
}
