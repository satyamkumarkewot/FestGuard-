import mongoose from 'mongoose';

const eventSnapshotSchema = new mongoose.Schema(
  {
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', default: null },
    eventCode: { type: String, required: true },
    eventName: { type: String, required: true },
    eventType: { type: String, default: 'Technical' },
    date: { type: String, required: true },
    timeSlot: { type: String, required: true },
    startTime: { type: String, default: '' },
    endTime: { type: String, default: '' },
    venue: { type: String, default: '-' },
    venueCode: { type: String, default: '' },
    venueCapacity: { type: Number, default: 0 },
    expectedAttendance: { type: Number, default: 0 },
    requiredVolunteers: { type: Number, default: 0 },
    assignedVolunteers: { type: Number, default: 0 },
    assignedVolunteerCodes: { type: [String], default: [] },
    priority: { type: String, default: 'Medium' },
    operatingCost: { type: Number, default: 0 },
    status: { type: String, required: true },
    feasible: { type: Boolean, default: true },
    violations: { type: [String], default: [] },
  },
  { _id: false }
);

const scheduleRevisionSchema = new mongoose.Schema(
  {
    updateNumber: {
      type: Number,
      required: true,
      unique: true,
      min: 0,
    },
    label: {
      type: String,
      required: true,
      trim: true,
    },
    disruptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Disruption',
      default: null,
    },
    initialBudget: { type: Number, default: 500000 },
    revisedBudget: { type: Number, default: 500000 },
    totalSpending: { type: Number, default: 0 },
    remainingFunds: { type: Number, default: 0 },
    budgetUtilizationPct: { type: Number, default: 0 },
    counts: {
      totalEvents: { type: Number, default: 0 },
      completedEvents: { type: Number, default: 0 },
      validCompletedEvents: { type: Number, default: 0 },
      rescheduledEvents: { type: Number, default: 0 },
      cancelledEvents: { type: Number, default: 0 },
      plannedEvents: { type: Number, default: 0 },
      availableVenues: { type: Number, default: 0 },
      closedVenues: { type: Number, default: 0 },
      assignedVolunteers: { type: Number, default: 0 },
      unassignedVolunteers: { type: Number, default: 0 },
    },
    eventsSnapshot: {
      type: [eventSnapshotSchema],
      default: [],
    },
    validationSummary: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    scoreSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

export default mongoose.model('ScheduleRevision', scheduleRevisionSchema);
