import mongoose from 'mongoose';

export const { Schema, model } = mongoose;
export const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });

/** GeoJSON Point; coordinates are stored as [longitude, latitude]. */
export const pointSchema = new Schema(
  {
    type: { type: String, enum: ['Point'], required: true, default: 'Point' },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: (c) => c.length === 2 && Math.abs(c[0]) <= 180 && Math.abs(c[1]) <= 90,
        message: 'coordinates must be [longitude, latitude]',
      },
    },
  },
  { _id: false },
);
