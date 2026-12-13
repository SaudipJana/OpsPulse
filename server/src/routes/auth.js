import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate } from '../middleware/auth.js';
import { register, login, me } from '../controllers/auth.js';
const router = Router();
const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });
router.post('/register', authLimit, register);
router.post('/login', authLimit, login);
router.get('/me', authenticate, me);

export default router;
