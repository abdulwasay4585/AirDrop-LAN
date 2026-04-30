import { Router } from 'express';
import { register, login, refresh } from '../controllers/auth';
import { loginRateLimiter } from '../middleware/rateLimiter';

const router = Router();

router.post('/register', register);
router.post('/login', loginRateLimiter, login);
router.post('/refresh', refresh);

export default router;
