import mongoose from 'mongoose';

const festivalSettingsSchema = new mongoose.Schema(
  {
    singletonKey: {
      type: String,
      unique: true,
      default: 'default',
    },
    name: {
      type: String,
      default: 'AuroraFest 2026',
      trim: true,
    },
    edition: {
      type: String,
      default: 'Annual Inter-College Festival',
      trim: true,
    },
    totalBudget: {
      type: Number,
      default: 500000,
      min: [1, 'Total budget must be positive'],
    },
    initialBudget: {
      type: Number,
      default: 500000,
      min: [1, 'Initial budget must be positive'],
    },
    revisedBudget: {
      type: Number,
      default: 500000,
      min: [0, 'Revised budget cannot be negative'],
    },
    targetAttendees: {
      type: Number,
      default: 5000,
      min: [1, 'Target attendees must be positive'],
    },
    currentUpdateNumber: {
      type: Number,
      default: 0,
      min: 0,
    },
    availableSlots: {
      type: [
        {
          date: { type: String, required: true },
          startTime: { type: String, required: true },
          endTime: { type: String, required: true },
          label: { type: String, default: '' },
        },
      ],
      default: [
        { date: '2026-12-20', startTime: '09:00', endTime: '11:00', label: 'Day 1 Morning A' },
        { date: '2026-12-20', startTime: '11:30', endTime: '13:30', label: 'Day 1 Morning B' },
        { date: '2026-12-20', startTime: '14:30', endTime: '16:30', label: 'Day 1 Afternoon' },
        { date: '2026-12-20', startTime: '17:00', endTime: '19:00', label: 'Day 1 Evening' },
        { date: '2026-12-21', startTime: '09:00', endTime: '11:00', label: 'Day 2 Morning A' },
        { date: '2026-12-21', startTime: '11:30', endTime: '13:30', label: 'Day 2 Morning B' },
        { date: '2026-12-21', startTime: '14:30', endTime: '16:30', label: 'Day 2 Afternoon' },
        { date: '2026-12-21', startTime: '17:00', endTime: '19:00', label: 'Day 2 Evening' },
        { date: '2026-12-22', startTime: '09:00', endTime: '11:00', label: 'Day 3 Morning A' },
        { date: '2026-12-22', startTime: '11:30', endTime: '13:30', label: 'Day 3 Morning B' },
        { date: '2026-12-22', startTime: '14:30', endTime: '16:30', label: 'Day 3 Afternoon' },
        { date: '2026-12-22', startTime: '17:00', endTime: '19:00', label: 'Day 3 Evening' },
      ],
    },
    lowBudgetWarningPct: {
      type: Number,
      default: 80,
      min: 10,
      max: 99,
    },
    lowBudgetCriticalPct: {
      type: Number,
      default: 92,
      min: 10,
      max: 100,
    },
    maxVolunteerHoursPerDay: {
      type: Number,
      default: 8,
      min: 1,
      max: 24,
    },
    maxEventsPerVolunteer: {
      type: Number,
      default: 5,
      min: 1,
      max: 20,
    },
    startDate: {
      type: String,
      default: '2026-12-20',
    },
    endDate: {
      type: String,
      default: '2026-12-22',
    },
    eventTypes: {
      type: [String],
      default: ['Technical', 'Cultural', 'Sports'],
    },
    currency: {
      type: String,
      default: 'INR',
    },
  },
  { timestamps: true }
);

export default mongoose.model('FestivalSettings', festivalSettingsSchema);
