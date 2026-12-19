import { Router } from 'express';
import {
  createVenue,
  deleteVenue,
  listVenues,
  toggleVenueStatus,
  updateVenue,
} from '../controllers/venueController.js';
import { protect } from '../middleware/auth.js';

const router = Router();
router.use(protect);
router.get('/', listVenues);
router.post('/', createVenue);
router.put('/:id', updateVenue);
router.patch('/:id/status', toggleVenueStatus);
router.delete('/:id', deleteVenue);

export default router;
