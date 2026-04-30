import { PrismaClient } from '@prisma/client';
import Stripe from 'stripe';
import cron from 'node-cron';
import promClient from 'prom-client';

const prisma = new PrismaClient();
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_mock', {
  apiVersion: '2025-01-27.acacia' as any,
});

export const syncSuccessCounter = new promClient.Counter({
  name: 'stripe_sync_success_total',
  help: 'Total successful Stripe subscription syncs'
});

export const syncFailureCounter = new promClient.Counter({
  name: 'stripe_sync_failure_total',
  help: 'Total failed Stripe subscription syncs'
});

export class SubscriptionSyncService {
  constructor() {}

  public startCronJob() {
    cron.schedule('0 3 * * *', async () => {
      console.log('Spawning scheduled CRON Sync');
      await this.reconcileAllUsers();
    });
  }

  public async reconcileAllUsers() {
    const premiumUsers = await prisma.user.findMany({
       where: { stripeSubscriptionId: { not: null } }
    });

    const throttleWait = (ms: number) => new Promise(res => setTimeout(res, ms));

    for (let i = 0; i < premiumUsers.length; i++) {
        await throttleWait(100); // Guarantees <= 10 rps natively limiting Stripe API 

        const user = premiumUsers[i];
        if (!user.stripeSubscriptionId) continue;

        try {
           const sub = await stripe.subscriptions.retrieve(user.stripeSubscriptionId);
           const status = sub.status;

           let newPlan: 'FREE' | 'PREMIUM' = 'PREMIUM';
           if (status === 'canceled' || status === 'unpaid' || status === 'past_due') {
               newPlan = 'FREE'; 
           }

           if (user.plan !== newPlan) {
              await this.executeTransaction(user.id, user.plan, newPlan, 'CRON');
              syncSuccessCounter.inc();
           }
        } catch (error) {
           syncFailureCounter.inc();
           console.error(`Cron sync dropped for user ${user.id}:`, error);
        }
    }
  }

  public async executeTransaction(userId: string, oldPlan: string, newPlan: 'FREE' | 'PREMIUM', source: 'CRON' | 'WEBHOOK') {
     await prisma.$transaction([
        prisma.user.update({
           where: { id: userId },
           data: { plan: newPlan }
        }),
        prisma.subscriptionAuditLog.create({
           data: {
              userId,
              oldPlan,
              newPlan,
              source
           }
        })
     ]);
  }

  public async handleWebhookEvent(event: Stripe.Event, attempt = 1): Promise<void> {
    try {
      if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
         const subscription = event.data.object as Stripe.Subscription;
         const user = await prisma.user.findUnique({ where: { stripeSubscriptionId: subscription.id } });
         
         if (!user) return;

         let newPlan: 'FREE' | 'PREMIUM' = 'PREMIUM';
         
         if (subscription.status === 'canceled' || subscription.status === 'unpaid' || subscription.status === 'past_due') {
             newPlan = 'FREE'; 
         }

         if (user.plan !== newPlan) {
             await this.executeTransaction(user.id, user.plan, newPlan, 'WEBHOOK');
         }
         syncSuccessCounter.inc();
      }
    } catch (error) {
        syncFailureCounter.inc();
        if (attempt <= 3) {
            const delay = Math.pow(2, attempt) * 1000;
            console.log(`Webhook failed syncing database. Backing off safely ${delay}ms... (Attempt ${attempt}/3)`);
            setTimeout(() => {
                this.handleWebhookEvent(event, attempt + 1);
            }, delay);
        } else {
            console.error(`Webhook ultimately dropped after 3 attempts: ${event.id}`);
        }
    }
  }
}
