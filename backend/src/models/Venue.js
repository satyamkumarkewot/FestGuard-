import mongoose from 'mongoose';

const venueSchema = new mongoose.Schema(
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
      required: [true, 'Venue name is required'],
      trim: true,
      maxlength: 120,
    },
    capacity: {
      type: Number,
      required: [true, 'Venue capacity is required'],
      min: [1, 'Capacity must be at least 1'],
    },
    type: {
      type: String,
      enum: ['Auditorium', 'Hall', 'Lab', 'Outdoor', 'Sports', 'Seminar'],
      default: 'Hall',
    },
    status: {
      type: String,
      enum: ['Available', 'Closed'],
      default: 'Available',
    },
    hourlyOperatingCost: {
      type: Number,
      default: 2000,
      min: [0, 'Operating cost cannot be negative'],
    },
    facilities: {
      type: [String],
      default: [],
    },
    location: {
      type: String,
      default: 'Main Campus',
      trim: true,
    },
    closedReason: {
      type: String,
      default: '',
      trim: true,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { timestamps: true }
);

venueSchema.index({ status: 1, capacity: 1 });

export default mongoose.model('Venue', venueSchema);
