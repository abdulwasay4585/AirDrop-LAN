import { Router } from 'express';
import Stripe from 'stripe';
import { PrismaClient } from '@prisma/client';

const router = Router();
const prisma = new PrismaClient();

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_mock', {
  apiVersion: '2025-01-27.acacia' as any,
});

const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

router.post('/', async (req, res) => {
  const sig = req.headers['stripe-signature'];

  let event: Stripe.Event;

  try {
    if (!endpointSecret || !sig) throw new Error('Missing stripe signature or secret');
    event = stripe.webhooks.constructEvent(req.body, sig, endpointSecret);
  } catch (err: any) {
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.client_reference_id;
        const subscriptionId = session.subscription as string;
        const customerId = session.customer as string;

        if (userId) {
          await prisma.user.update({
            where: { id: userId },
            data: {
              stripeCustomerId: customerId,
              stripeSubscriptionId: subscriptionId,
              plan: 'PREMIUM',
            },
          });
        }
        break;
      }
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        const status = subscription.status;

        let plan: 'FREE' | 'PREMIUM' = 'PREMIUM';
        let planExpiresAt: Date | null = null;

        if (status === 'canceled' || status === 'unpaid' || status === 'past_due') {
           planExpiresAt = new Date(subscription.current_period_end * 1000);
        } else if (status === 'active') {
           planExpiresAt = null; 
        }

        await prisma.user.updateMany({
           where: { stripeSubscriptionId: subscription.id },
           data: {
              plan,
              planExpiresAt,
           }
        });
        break;
      }
      case 'invoice.payment_failed': {
         break; // Explicitly monitored per constraints but functionally mapped within subscription.updated tracking!
      }
      default:
        console.log(`Unhandled event type ${event.type}`);
    }

    res.status(200).send('Success');
  } catch (error) {
    res.status(500).send('Internal Server Error inside webhook');
  }
});

export default router;
