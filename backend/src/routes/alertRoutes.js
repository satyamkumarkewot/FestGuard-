import { Router } from 'express';
import { listAlerts, triggerScan, updateAlertStatus } from '../controllers/alertController.js';
import { protect } from '../middleware/auth.js';

const router = Router();
router.use(protect);
router.get('/', listAlerts);
router.post('/scan', triggerScan);
router.patch('/:id/status', updateAlertStatus);

export default router;
