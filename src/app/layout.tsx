import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import CallProvider from '@/components/CallProvider'
import { createClient } from '@/lib/supabase/server'
import { getViewer } from '@/lib/supabase/viewer'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })

export const metadata: Metadata = {
  title: 'UniConnect: Connect, Trade, Grow',
  description: 'Your university marketplace and community. Buy, sell, find gigs, services and jobs on campus.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'),
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const user = await getViewer(supabase)
  const page = (
    <>
      <Header />
      <main className="min-h-[70vh]">{children}</main>
      <Footer />
    </>
  )
  return (
    <html lang="en">
      <body className={`${inter.variable} font-sans antialiased`}>
        {user ? <CallProvider me={user.id}>{page}</CallProvider> : page}
      </body>
    </html>
  )
}
