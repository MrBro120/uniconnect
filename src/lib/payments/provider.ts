import 'server-only'

// Provider-independent payment layer.
// No payment company is chosen yet. To add one (MTN MoMo, Airtel Money, Flutterwave, Pesapal, ...):
//   1) create a file in this folder that exports a PaymentProvider (see the interface below),
//   2) register it in PROVIDERS at the bottom,
//   3) set PAYMENT_PROVIDER=<its id> and its secret keys in Vercel.
// The order, payment, refund and commission tables do not change.

export interface PaymentRequest {
  reference: string // our unique payment reference (PAY-XXXXXXXXXX)
  amount: number
  currency: string
  description: string
  payerEmail?: string
  callbackUrl: string
}

export interface ProviderEvent {
  eventId: string // unique id from the provider, used to ignore duplicates
  reference: string // our payment reference
  providerRef: string
  outcome: 'succeeded' | 'failed' | 'pending'
  amount: number
  currency: string
}

export interface PaymentProvider {
  id: string
  /** Start a payment. Returns where to send the buyer (hosted page) or a message to show. */
  initiate(req: PaymentRequest): Promise<{ redirectUrl?: string; message?: string }>
  /** Check the webhook signature using the provider's secret. Must return false if it cannot be proven genuine. */
  verifyWebhook(rawBody: string, headers: Headers): boolean | Promise<boolean>
  /** Turn the webhook body into a ProviderEvent. */
  parseWebhook(rawBody: string): ProviderEvent | null
  /** Ask the provider directly whether this payment really succeeded (server-to-server check). */
  verifyTransaction(reference: string, providerRef: string): Promise<{ succeeded: boolean; amount: number; currency: string }>
}

const PROVIDERS: Record<string, PaymentProvider> = {
  // Add real providers here later, for example: flutterwave: flutterwaveProvider,
}

export function getProvider(id?: string | null): PaymentProvider | null {
  const key = id ?? process.env.PAYMENT_PROVIDER
  return key ? PROVIDERS[key] ?? null : null
}
