import mongoose from 'mongoose';

export const EXPENSE_CATEGORIES = [
  'Stage & Production',
  'Catering & Hospitality',
  'Equipment & AV',
  'Marketing & Branding',
  'Prizes & Certificates',
  'Security & Logistics',
  'Guest & Artist Fees',
  'Miscellaneous',
];

const expenseSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Expense title is required'],
      trim: true,
      maxlength: 140,
    },
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      default: null,
    },
    category: {
      type: String,
      enum: EXPENSE_CATEGORIES,
      required: [true, 'Category is required'],
    },
    plannedAmount: {
      type: Number,
      required: [true, 'Planned amount is required'],
      min: [0, 'Planned amount cannot be negative'],
    },
    actualAmount: {
      type: Number,
      required: [true, 'Actual amount is required'],
      min: [0, 'Actual amount cannot be negative'],
    },
    vendor: {
      type: String,
      default: '',
      trim: true,
    },
    paymentStatus: {
      type: String,
      enum: ['Paid', 'Pending', 'Approved', 'Overdue'],
      default: 'Pending',
    },
    expenseDate: {
      type: String,
      required: [true, 'Expense date is required'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'],
    },
    isCritical: {
      type: Boolean,
      default: false,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

expenseSchema.index({ event: 1 });
expenseSchema.index({ category: 1, paymentStatus: 1 });

export default mongoose.model('Expense', expenseSchema);
