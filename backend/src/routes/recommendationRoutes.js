import { Router } from 'express';
import {
  deleteRecommendation,
  generate,
  listRecommendations,
  updateRecommendationStatus,
} from '../controllers/recommendationController.js';
import { protect } from '../middleware/auth.js';

const router = Router();
router.use(protect);
router.get('/', listRecommendations);
router.post('/generate', generate);
router.patch('/:id/status', updateRecommendationStatus);
router.delete('/:id', deleteRecommendation);

export default router;
