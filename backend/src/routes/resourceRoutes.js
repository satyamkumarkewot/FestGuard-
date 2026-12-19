import { Router } from 'express';
import { createResource, deleteResource, listResources, updateResource } from '../controllers/resourceController.js';
import { protect } from '../middleware/auth.js';

const router = Router();
router.use(protect);
router.get('/', listResources);
router.post('/', createResource);
router.put('/:id', updateResource);
router.delete('/:id', deleteResource);

export default router;
