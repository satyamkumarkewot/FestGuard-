import { Router } from 'express';
import { createExpense, deleteExpense, listExpenses, updateExpense } from '../controllers/expenseController.js';
import { protect } from '../middleware/auth.js';

const router = Router();
router.use(protect);
router.get('/', listExpenses);
router.post('/', createExpense);
router.put('/:id', updateExpense);
router.delete('/:id', deleteExpense);

export default router;
