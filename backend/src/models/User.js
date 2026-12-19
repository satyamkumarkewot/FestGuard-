import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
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
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['admin', 'coordinator'],
      default: 'admin',
    },
    avatarInitials: {
      type: String,
      trim: true,
      maxlength: 3,
    },
  },
  { timestamps: true }
);

userSchema.pre('save', function (next) {
  if (!this.avatarInitials && this.name) {
    const parts = this.name.trim().split(/\s+/);
    this.avatarInitials = parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('');
  }
  next();
});

export default mongoose.model('User', userSchema);
