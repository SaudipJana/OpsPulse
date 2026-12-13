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

const checkSchema = new Schema({
  ok: { type: Boolean, required: true },
  statusCode: { type: Number, default: null },
  inconclusive: { type: Boolean, default: false },
  durationMs: { type: Number, default: null },
  reason: String,
  at: { type: Date, required: true }
}, { _id: false });
const evidenceSchema = new Schema({
  mode: { type: String, enum: ['demo','live'], required: true },
  firstFailureAt: { type: Date, required: true },
  capturedAt: { type: Date, required: true },
  recoveredAt: { type: Date, default: null },
  baseline: { type: [checkSchema], default: [] },
  samples: { type: [checkSchema], default: [] },
  totalChecks: { type: Number, required: true },
  failedChecks: { type: Number, required: true },
  restrictedChecks: { type: Number, default: 0 },
  peakMs: { type: Number, default: null },
  incompleteAtStart: { type: Boolean, default: false }
}, { _id: false });

const incidentSchema = new Schema({
  owner: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, required: true, maxlength: 2000 },
  service: { type: String, required: true, trim: true, maxlength: 100 },
  severity: { type: String, enum: ['critical', 'high', 'medium', 'low'], required: true },
  status: { type: String, enum: ['open', 'investigating', 'resolved', 'closed'], default: 'open' },
  dueAt: { type: Date, required: true },
  escalatedAt: { type: Date, default: null },
  resolvedAt: { type: Date, default: null },
  resolution: { type: String, default: '', maxlength: 2000 },
  monitorId: { type: Schema.Types.ObjectId, ref: 'Monitor' },
  outageKey: String,
  blackBox: { type: evidenceSchema, select: false },
  activity: [activitySchema]
}, { timestamps: true });
incidentSchema.index({ owner: 1, createdAt: -1 });
incidentSchema.index({ status: 1, dueAt: 1, escalatedAt: 1 });
incidentSchema.index({ monitorId: 1, outageKey: 1 }, { unique: true,
  partialFilterExpression: { monitorId: { $exists: true }, outageKey: { $exists: true } } });

const monitorSchema = new Schema({
  owner: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, maxlength: 100 },
  target: { type: String, required: true },
  paused: { type: Boolean, default: false },
  demoHealthy: { type: Boolean, default: true },
  status: { type: String, enum: ['pending','up','degraded','down','restricted'], default: 'pending' },
  failures: { type: Number, default: 0 },
  failureSince: { type: Date, default: null },
  lastCheckedAt: { type: Date, default: null, index: true },
  history: { type: [checkSchema], default: [] }
}, { timestamps: true });
export const Monitor = mongoose.model('Monitor', monitorSchema);
export const User = mongoose.model('User', userSchema);
export const Incident = mongoose.model('Incident', incidentSchema);
