import rateLimit from 'express-rate-limit';
import { formatError } from '../utils/errors';

export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // Limit each IP to 5 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json(formatError('RATE_LIMIT_EXCEEDED', 'Too many login attempts, please try again later.'));
  },
});
