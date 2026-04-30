import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const FREE_TIER_LIMIT = 1073741824; // 1 GiB

export const enforceTransferLimit = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Auth required' } });

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'User not found' } });

    const fileSize = parseInt(req.body.fileSize);
    if (isNaN(fileSize)) {
      return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'fileSize is required' } });
    }

    const now = new Date();
    let isPremium = user.plan === 'PREMIUM';
    
    // Explicit 24h grace period capability mapping
    if (isPremium && user.planExpiresAt) {
      const gracePeriodEnd = new Date(user.planExpiresAt.getTime() + 24 * 60 * 60 * 1000);
      if (now > gracePeriodEnd) {
         isPremium = false;
      }
    }

    if (!isPremium && fileSize > FREE_TIER_LIMIT) {
      return res.status(403).json({ 
        error: { 
          code: 'LIMIT_EXCEEDED', 
          message: `Free tier limit is 1GB. Please upgrade to Premium.` 
        } 
      });
    }

    next();
  } catch (error) {
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Internal server error' } });
  }
};
