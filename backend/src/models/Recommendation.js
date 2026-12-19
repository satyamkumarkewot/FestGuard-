import mongoose from 'mongoose';

const recommendationSchema = new mongoose.Schema(
  {
    alertId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Alert',
      default: null,
    },
    fingerprint: {
      type: String,
      index: true,
      default: null,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: [
        'Budget Redistribution',
        'Expense Reduction',
        'Volunteer Reallocation',
        'Resource Optimization',
        'Schedule Adjustment',
        'General Strategy',
      ],
      required: true,
    },
    priority: {
      type: String,
      enum: ['Critical', 'High', 'Medium'],
      default: 'High',
    },
    description: {
      type: String,
      required: true,
    },
    actionSteps: {
      type: [String],
      default: [],
    },
    estimatedImpact: {
      type: String,
      default: '',
    },
    source: {
      type: String,
      enum: ['Gemini AI', 'Rule Engine'],
      default: 'Rule Engine',
    },
    status: {
      type: String,
      enum: ['New', 'Accepted', 'Dismissed', 'Implemented'],
      default: 'New',
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

export default mongoose.model('Recommendation', recommendationSchema);
