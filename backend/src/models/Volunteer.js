import mongoose from 'mongoose';

const volunteerSchema = new mongoose.Schema(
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
      required: [true, 'Volunteer name is required'],
      trim: true,
      maxlength: 100,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      default: '',
      trim: true,
    },
    department: {
      type: String,
      required: [true, 'Department is required'],
      trim: true,
    },
    role: {
      type: String,
      required: [true, 'Responsibility/role is required'],
      trim: true,
    },
    skills: {
      type: [String],
      default: [],
    },
    availability: {
      type: String,
      enum: ['Available', 'Busy', 'Unavailable'],
      default: 'Available',
    },
    availableDays: {
      type: [String],
      default: ['2026-12-20', '2026-12-21', '2026-12-22'],
    },
    maxHours: {
      type: Number,
      default: 12,
      min: [1, 'Max hours must be at least 1'],
      max: [48, 'Max hours cannot exceed 48'],
    },
    shiftStart: {
      type: String,
      default: '08:00',
      match: [/^\d{2}:\d{2}$/, 'Shift start must be HH:mm'],
    },
    shiftEnd: {
      type: String,
      default: '22:00',
      match: [/^\d{2}:\d{2}$/, 'Shift end must be HH:mm'],
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { timestamps: true }
);

export default mongoose.model('Volunteer', volunteerSchema);
