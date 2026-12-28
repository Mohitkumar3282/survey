import { Schema, model, ref } from './shared.js';

const agentProfileSchema = new Schema(
  {
    user: ref('User', { required: true, unique: true }),
    agentId: { type: String, required: true, unique: true },
    alternatePhone: String,
    address: String,
    city: { type: String, index: true },
    state: String,
    pinCode: String,
    assignedAreas: [ref('Area')],
    dailyTarget: { type: Number, default: 10, min: 0 },
    monthlyTarget: { type: Number, default: 250, min: 0 },
    joiningDate: { type: Date, default: Date.now },
    employmentStatus: { type: String, enum: ['active', 'inactive'], default: 'active' },
  },
  { timestamps: true },
);

export const AgentProfile = model('AgentProfile', agentProfileSchema);
