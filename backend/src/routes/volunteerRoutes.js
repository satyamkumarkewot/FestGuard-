import { Router } from 'express';
import { createVolunteer, deleteVolunteer, listVolunteers, updateVolunteer } from '../controllers/volunteerController.js';
import { protect } from '../middleware/auth.js';

const router = Router();
router.use(protect);
router.get('/', listVolunteers);
router.post('/', createVolunteer);
router.put('/:id', updateVolunteer);
router.delete('/:id', deleteVolunteer);

export default router;
