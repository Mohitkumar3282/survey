import { Schema, model, ref } from './shared.js';

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['admin', 'agent'], required: true, index: true },
    phone: { type: String, trim: true },
    profilePhoto: ref('Upload'),
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
    mustChangePassword: { type: Boolean, default: false },
    failedLogins: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, select: false },
    lastLogin: Date,
    passwordChangedAt: Date,
  },
  { timestamps: true },
);

userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.passwordHash;
    delete ret.failedLogins;
    delete ret.lockUntil;
    delete ret.__v;
    return ret;
  },
});

export const User = model('User', userSchema);
