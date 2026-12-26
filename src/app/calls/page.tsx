import { redirect } from 'next/navigation'

// Calls now live inside each chat (like WhatsApp), so old links go to Messages.
export default function CallsRedirect() {
  redirect('/messages')
}
