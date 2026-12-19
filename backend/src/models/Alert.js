import mongoose from 'mongoose';

const alertSchema = new mongoose.Schema(
  {
    fingerprint: {
      type: String,
      required: true,
      unique: true,
    },
    type: {
      type: String,
      enum: [
        'Budget Overrun',
        'Low Budget',
        'Volunteer Shortage',
        'Volunteer Conflict',
        'Resource Double Booking',
        'Resource Shortage',
        'Schedule Conflict',
        'Venue Closed',
        'Venue Capacity Exceeded',
        'Speaker Cancelled',
      ],
      required: true,
    },
    severity: {
      type: String,
      enum: ['Critical', 'Warning', 'Informational'],
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    entityType: {
      type: String,
      enum: ['Budget', 'Event', 'Volunteer', 'Resource', 'Venue'],
      required: true,
    },
    entityIds: {
      type: [String],
      default: [],
    },
    metrics: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: ['Active', 'Acknowledged', 'Resolved'],
      default: 'Active',
    },
    detectedAt: {
      type: Date,
      default: Date.now,
    },
    lastSeenAt: {
      type: Date,
      default: Date.now,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolutionNote: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

alertSchema.index({ status: 1, severity: 1 });
alertSchema.index({ type: 1 });

export default mongoose.model('Alert', alertSchema);
