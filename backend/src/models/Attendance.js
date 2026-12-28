import { Schema, model, ref, pointSchema } from './shared.js';

const attendanceSchema = new Schema(
  {
    agent: ref('User', { required: true }),
    date: { type: String, required: true },
    checkIn: { type: Date, required: true },
    checkOut: Date,
    checkInLocation: { type: pointSchema, required: true },
    checkInAccuracy: Number,
    checkOutLocation: { type: pointSchema },
    checkOutAccuracy: Number,
    workingMinutes: { type: Number, default: 0 },
    dutyStatus: { type: String, enum: ['on', 'off'], default: 'on' },
    autoClosed: { type: Boolean, default: false },
  },
  { timestamps: true },
);
// At most one open duty session per agent.
attendanceSchema.index({ agent: 1 }, { unique: true, partialFilterExpression: { dutyStatus: 'on' } });
attendanceSchema.index({ agent: 1, date: -1 });
attendanceSchema.index({ date: -1 });

export const Attendance = model('Attendance', attendanceSchema);
