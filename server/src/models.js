import mongoose from 'mongoose';

const { Schema } = mongoose;
const userSchema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false }
}, { timestamps: true });

const activitySchema = new Schema({
  message: { type: String, required: true },
  at: { type: Date, default: Date.now }
}, { _id: false });

const incidentSchema = new Schema({
  owner: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, required: true, maxlength: 2000 },
  service: { type: String, required: true, trim: true, maxlength: 100 },
  severity: { type: String, enum: ['critical', 'high', 'medium', 'low'], required: true },
  status: { type: String, enum: ['open', 'investigating', 'resolved', 'closed'], default: 'open' },
  dueAt: { type: Date, required: true },
  resolvedAt: { type: Date, default: null },
  resolution: { type: String, default: '', maxlength: 2000 },
  activity: [activitySchema]
}, { timestamps: true });
incidentSchema.index({ owner: 1, createdAt: -1 });
export const User = mongoose.model('User', userSchema);
export const Incident = mongoose.model('Incident', incidentSchema);
