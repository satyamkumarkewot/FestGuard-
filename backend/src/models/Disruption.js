import mongoose from 'mongoose';

const disruptionSchema = new mongoose.Schema(
  {
    updateNumber: {
      type: Number,
      required: true,
      unique: true,
      min: 1,
    },
    type: {
      type: String,
      enum: ['SpeakerCancelled', 'VenuesClosed', 'SponsorWithdrew', 'Custom'],
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    summary: {
      preservedCompleted: { type: Number, default: 0 },
      rescheduledCount: { type: Number, default: 0 },
      cancelledCount: { type: Number, default: 0 },
      unchangedCount: { type: Number, default: 0 },
      affectedEventsCount: { type: Number, default: 0 },
      budgetBefore: { type: Number, default: 0 },
      budgetAfter: { type: Number, default: 0 },
      spendingBefore: { type: Number, default: 0 },
      spendingAfter: { type: Number, default: 0 },
      decisionHighlights: { type: [String], default: [] },
    },
    status: {
      type: String,
      enum: ['Applied'],
      default: 'Applied',
    },
    processedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

export default mongoose.model('Disruption', disruptionSchema);
