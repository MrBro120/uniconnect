// Detects phone numbers, emails, links and chat-app references in a message.
// Mirrors public.contains_contact_info() in supabase/phase1_orders.sql (the database re-checks every message).
const WORDS: [RegExp, string][] = [
  [/\b(zero|oh)\b/g, '0'], [/\bone\b/g, '1'], [/\btwo\b/g, '2'], [/\bthree\b/g, '3'], [/\bfour\b/g, '4'],
  [/\bfive\b/g, '5'], [/\bsix\b/g, '6'], [/\bseven\b/g, '7'], [/\beight\b/g, '8'], [/\bnine\b/g, '9'],
]

export function containsContactInfo(text: string): boolean {
  let t = (text || '').toLowerCase()
  if (!t) return false
  for (const [re, d] of WORDS) t = t.replace(re, d)
  if (/[a-z0-9._%+-]+\s?(@|\(at\)|\[at\])\s?[a-z0-9-]+\s?(\.|\(dot\)|\[dot\])\s?[a-z]{2,}/.test(t)) return true
  if (/(https?:\/\/|www\.)/.test(t)) return true
  if (/[a-z0-9-]+\.(com|net|org|co|ug|me|io|app|xyz|info)(\/|\b)/.test(t)) return true
  if (/(whatsapp|whats app|wa\.me|telegram|t\.me|signal app|imo app|instagram|facebook|snapchat|tiktok)/.test(t)) return true
  if (/(^|[^a-z0-9])@[a-z0-9_.]{3,}/.test(t)) return true
  for (const m of t.matchAll(/\+?[0-9][0-9 ._()/-]{7,}[0-9]/g)) {
    if (m[0].replace(/[^0-9]/g, '').length >= 9) return true
  }
  return false
}

export const CONTACT_BLOCK_MESSAGE =
  'Message not sent. For your protection, UniConnect does not allow phone numbers, emails, links or other contact details in chat. Please keep the conversation and the deal inside UniConnect.'
