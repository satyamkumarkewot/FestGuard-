import mongoose from 'mongoose';

const changeLogSchema = new mongoose.Schema(
  {
    updateNumber: {
      type: Number,
      required: true,
      index: true,
    },
    disruptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Disruption',
      default: null,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      default: null,
    },
    eventCode: {
      type: String,
      required: true,
      trim: true,
    },
    eventTitle: {
      type: String,
      required: true,
      trim: true,
    },
    previousVenue: {
      type: String,
      default: '-',
    },
    previousSlot: {
      type: String,
      default: '-',
    },
    newVenue: {
      type: String,
      default: '-',
    },
    newSlot: {
      type: String,
      default: '-',
    },
    previousCost: {
      type: Number,
      default: 0,
    },
    revisedCost: {
      type: Number,
      default: 0,
    },
    previousStaffCount: {
      type: Number,
      default: 0,
    },
    newStaffCount: {
      type: Number,
      default: 0,
    },
    staffingChange: {
      type: String,
      default: 'No change',
    },
    previousStatus: {
      type: String,
      default: '-',
    },
    eventStatus: {
      type: String,
      required: true,
    },
    reason: {
      type: String,
      required: true,
    },
    explanation: {
      problemDetected: { type: String, default: '' },
      affectedEntities: { type: [String], default: [] },
      alternativesConsidered: { type: [String], default: [] },
      whySelected: { type: String, default: '' },
      financialImpact: { type: String, default: '' },
      attendeesAccommodated: { type: Number, default: 0 },
      constraintsChecked: { type: [String], default: [] },
      unresolvedItems: { type: String, default: 'None' },
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

changeLogSchema.index({ updateNumber: 1, eventCode: 1 });

export default mongoose.model('ChangeLog', changeLogSchema);
