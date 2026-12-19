import mongoose from 'mongoose';

export const RESOURCE_CATEGORIES = [
  'Audio/Visual',
  'Staging & Decor',
  'IT & Networking',
  'Power & Lighting',
  'Logistics & Safety',
  'Hospitality',
];

const resourceSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: [true, 'Resource name is required'],
      trim: true,
      maxlength: 120,
    },
    category: {
      type: String,
      enum: RESOURCE_CATEGORIES,
      required: [true, 'Resource category is required'],
    },
    totalQuantity: {
      type: Number,
      required: [true, 'Total quantity is required'],
      min: [0, 'Total quantity cannot be negative'],
    },
    unit: {
      type: String,
      default: 'units',
      trim: true,
    },
    costPerUnit: {
      type: Number,
      default: 0,
      min: 0,
    },
    condition: {
      type: String,
      enum: ['Excellent', 'Good', 'Maintenance'],
      default: 'Good',
    },
    location: {
      type: String,
      default: 'Central Store Room',
      trim: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { timestamps: true }
);

export default mongoose.model('Resource', resourceSchema);
