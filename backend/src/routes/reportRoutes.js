import { Router } from 'express';
import { getReportsOverview } from '../controllers/reportController.js';
import { protect } from '../middleware/auth.js';

const router = Router();
router.use(protect);
router.get('/overview', getReportsOverview);

export default router;
