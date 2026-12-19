import mongoose from 'mongoose';

const resourceAllocationSchema = new mongoose.Schema(
  {
    resource: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resource',
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: [1, 'Quantity must be at least 1'],
    },
  },
  { _id: false }
);

const eventSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    title: {
      type: String,
      required: [true, 'Event title is required'],
      trim: true,
      maxlength: 120,
    },
    type: {
      type: String,
      enum: ['Technical', 'Cultural', 'Sports'],
      required: [true, 'Event type is required'],
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    venue: {
      type: String,
      required: [true, 'Venue is required'],
      trim: true,
    },
    venueRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Venue',
      default: null,
    },
    venueCapacity: {
      type: Number,
      default: 0,
      min: 0,
    },
    date: {
      type: String,
      required: [true, 'Event date is required'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'],
    },
    startTime: {
      type: String,
      required: [true, 'Start time is required'],
      match: [/^\d{2}:\d{2}$/, 'Start time must be HH:mm'],
    },
    endTime: {
      type: String,
      required: [true, 'End time is required'],
      match: [/^\d{2}:\d{2}$/, 'End time must be HH:mm'],
    },
    plannedBudget: {
      type: Number,
      required: [true, 'Planned budget is required'],
      min: [0, 'Planned budget cannot be negative'],
    },
    operatingCost: {
      type: Number,
      default: 0,
      min: [0, 'Operating cost cannot be negative'],
    },
    requiredVolunteers: {
      type: Number,
      default: 2,
      min: [0, 'Required volunteers cannot be negative'],
    },
    priority: {
      type: String,
      enum: ['Critical', 'High', 'Medium', 'Low'],
      default: 'Medium',
    },
    status: {
      type: String,
      enum: ['Planned', 'Active', 'Completed', 'Rescheduled', 'At Risk', 'Cancelled'],
      default: 'Planned',
    },
    speakerName: {
      type: String,
      default: '',
      trim: true,
    },
    speakerRequired: {
      type: Boolean,
      default: false,
    },
    speakerStatus: {
      type: String,
      enum: ['Confirmed', 'Cancelled', 'Not Required'],
      default: 'Not Required',
    },
    isLocked: {
      type: Boolean,
      default: false,
    },
    wasRescheduled: {
      type: Boolean,
      default: false,
    },
    cancelReason: {
      type: String,
      default: '',
      trim: true,
    },
    isDemoWorkshop: {
      type: Boolean,
      default: false,
    },
    originalVenue: {
      type: String,
      default: '',
      trim: true,
    },
    originalDate: {
      type: String,
      default: '',
      trim: true,
    },
    originalStartTime: {
      type: String,
      default: '',
      trim: true,
    },
    originalEndTime: {
      type: String,
      default: '',
      trim: true,
    },
    assignedVolunteers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Volunteer',
      },
    ],
    resourceAllocations: {
      type: [resourceAllocationSchema],
      default: [],
    },
    expectedAttendance: {
      type: Number,
      default: 100,
      min: 0,
    },
  },
  { timestamps: true }
);

eventSchema.index({ type: 1, status: 1 });
eventSchema.index({ date: 1, venue: 1 });

export default mongoose.model('Event', eventSchema);
