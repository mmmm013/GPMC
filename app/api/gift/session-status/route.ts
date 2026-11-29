import { NextRequest, NextResponse } from 'next/server'
import { stripeClient } from '@/lib/stripeSecretKey'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const stripe = stripeClient()
  if (!stripe) {
    return NextResponse.json(
      {
        error: 'Session status unavailable: no Stripe key is configured',
        missingEnv: ['GPM_STRIPE_SECRET_KEY'],
      },
      { status: 503 }
    )
  }

  const sessionId = req.nextUrl.searchParams.get('session_id')

  if (!sessionId || typeof sessionId !== 'string' || sessionId.length > 200) {
    return NextResponse.json({ error: 'Invalid session_id' }, { status: 400 })
  }

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId)

    if (session.payment_status !== 'paid') {
      return NextResponse.json({ error: 'Payment not completed' }, { status: 402 })
    }

    return NextResponse.json({
      tier: session.metadata?.tier ?? null,
      donorName: session.metadata?.donorName || null,
      donorEmail: session.metadata?.donorEmail || null,
      grandPrizeEligible: session.metadata?.tier !== 'tap',
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error'
    console.error('session-status error:', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
