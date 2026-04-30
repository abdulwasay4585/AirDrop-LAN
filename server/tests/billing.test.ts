import { describe, it, expect, vi, beforeEach } from 'vitest';
import { enforceTransferLimit } from '../src/middleware/enforceTransferLimit';
import { Request, Response, NextFunction } from 'express';

vi.mock('@prisma/client', () => {
  return {
    PrismaClient: vi.fn().mockImplementation(() => ({
      user: {
        findUnique: vi.fn().mockImplementation(async ({ where }: any) => {
           if (where.id === 'user-free') {
              return { id: 'user-free', plan: 'FREE' };
           }
           if (where.id === 'user-premium') {
              // Valid ongoing premium plan mapping
              return { id: 'user-premium', plan: 'PREMIUM', planExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30) }; 
           }
           return null;
        })
      }
    }))
  };
});

describe('enforceTransferLimit Backend Middleware', () => {
   let req: Partial<Request>;
   let res: Partial<Response>;
   let next: NextFunction;

   beforeEach(() => {
      res = {
         status: vi.fn().mockReturnThis(),
         json: vi.fn()
      } as any;
      next = vi.fn() as any;
   });

   it('effectively intercepts FREE tier users attempting uploads over the firm 1GB limit', async () => {
      const FREE_TIER_LIMIT = 1073741824;
      
      req = {
         user: { userId: 'user-free' } as any,
         body: { fileSize: FREE_TIER_LIMIT + 1 } // Barely over boundary
      } as any;
      
      await enforceTransferLimit(req as Request, res as Response, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
         error: expect.objectContaining({ code: 'LIMIT_EXCEEDED' })
      }));
      expect(next).not.toHaveBeenCalled();
   });

   it('allows verified PREMIUM tier users to upload unrestricted 5GB files', async () => {
      req = {
         user: { userId: 'user-premium' } as any,
         body: { fileSize: 5073741825 } // Huge file mapped bounds
      } as any;
      
      await enforceTransferLimit(req as Request, res as Response, next);

      expect(next).toHaveBeenCalled();
   });
});
