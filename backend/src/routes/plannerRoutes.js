import { Router } from 'express';
import {
  applyDisruption,
  buildBaseline,
  findAlternativeVenue,
  getRevisionByNumber,
  getScore,
  getValidation,
  listChangeLogs,
  listDisruptions,
  listRevisions,
  resetDemo,
  runDemoStep,
} from '../controllers/plannerController.js';
import { protect } from '../middleware/auth.js';

const router = Router();
router.use(protect);

router.post('/baseline', buildBaseline);
router.post('/disruptions', applyDisruption);
router.post('/demo/run-step', runDemoStep);
router.post('/demo/reset', resetDemo);

router.get('/disruptions', listDisruptions);
router.get('/revisions', listRevisions);
router.get('/revisions/:updateNumber', getRevisionByNumber);
router.get('/changelog', listChangeLogs);
router.get('/validate', getValidation);
router.get('/score', getScore);
router.post('/scenarios/find-venue', findAlternativeVenue);

export default router;
