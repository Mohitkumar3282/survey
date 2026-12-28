import { Schema, model, ref, pointSchema } from './shared.js';

const polygonSchema = new Schema(
  { type: { type: String, enum: ['Polygon'], required: true }, coordinates: { type: [[[Number]]], required: true } },
  { _id: false },
);

const areaSchema = new Schema(
  {
    areaId: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true },
    market: String,
    city: { type: String, required: true, index: true },
    district: String,
    state: { type: String, required: true },
    pinCode: String,
    center: { type: pointSchema, required: true },
    radius: { type: Number, required: true, min: 25, max: 100000 },
    boundary: { type: polygonSchema, default: undefined },
    assignedAgents: [ref('User')],
    startDate: Date,
    endDate: Date,
    dailyTarget: { type: Number, default: 0, min: 0 },
    monthlyTarget: { type: Number, default: 0, min: 0 },
    priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    status: { type: String, enum: ['active', 'inactive', 'completed'], default: 'active', index: true },
    instructions: String,
  },
  { timestamps: true },
);
areaSchema.index({ center: '2dsphere' });
areaSchema.index({ boundary: '2dsphere' });
areaSchema.index({ assignedAgents: 1 });

export const Area = model('Area', areaSchema);
