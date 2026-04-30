import { Router } from 'express';
import Stripe from 'stripe';
import { authenticateToken } from '../middleware/authenticateToken';

const router = Router();

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_mock', {
  apiVersion: '2025-01-27.acacia' as any,
});

router.post('/checkout-session', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.userId;
    const priceId = process.env.STRIPE_PREMIUM_PRICE_ID || 'price_premium_mock'; 

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'subscription',
      client_reference_id: userId,
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      success_url: `${process.env.CLIENT_URL || 'http://localhost:5173'}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.CLIENT_URL || 'http://localhost:5173'}/cancel`,
    });

    res.json({ url: session.url });
  } catch (error: any) {
    res.status(500).json({ error: { code: 'STRIPE_ERROR', message: error.message } });
  }
});

export default router;
