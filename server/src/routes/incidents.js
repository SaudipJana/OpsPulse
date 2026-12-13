import { Router } from 'express';
import { list, create, updateStatus } from '../controllers/incidents.js';
const router = Router();
router.get('/', list);
router.post('/', create);
router.patch('/:id/status', updateStatus);
export default router;
