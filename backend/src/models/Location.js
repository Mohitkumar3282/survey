import { Schema, model, ref, pointSchema } from './shared.js';

const locationSchema = new Schema({
  agent: ref('User', { required: true }),
  session: ref('Attendance', { required: true }),
  location: { type: pointSchema, required: true },
  accuracy: { type: Number, required: true },
  speed: Number,
  heading: Number,
  deviceTimestamp: { type: Date, required: true },
  serverTimestamp: { type: Date, default: Date.now },
});
locationSchema.index({ agent: 1, serverTimestamp: 1 });
locationSchema.index({ session: 1, serverTimestamp: 1 });
locationSchema.index({ serverTimestamp: 1 });
locationSchema.index({ location: '2dsphere' });

const currentSchema = new Schema({
  agent: ref('User', { required: true, unique: true }),
  session: ref('Attendance'),
  location: { type: pointSchema },
  accuracy: Number,
  speed: Number,
  heading: Number,
  deviceTimestamp: Date,
  lastSeen: Date,
  lastHistoryAt: Date,
  dutyStatus: { type: String, enum: ['on', 'off'], default: 'off', index: true },
  lossNotified: { type: Boolean, default: false },
});
currentSchema.index({ location: '2dsphere' });

export const AgentLocation = model('AgentLocation', locationSchema);
export const AgentCurrentLocation = model('AgentCurrentLocation', currentSchema);
