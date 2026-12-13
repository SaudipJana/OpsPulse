import { Router } from 'express';
import { list, create, updateStatus, blackBox } from '../controllers/incidents.js';
const router = Router();
router.get('/', list);
router.post('/', create);
router.patch('/:id/status', updateStatus);
router.get('/:id/black-box', blackBox);
export default router;
