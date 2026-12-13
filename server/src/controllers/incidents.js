import mongoose from 'mongoose';
import { Incident } from '../models.js';
import { incidentInput, statusInput, deadline, canTransition, isBreached } from '../domain.js';
import { fail, validate } from '../middleware/http.js';
import { buildPostmortem } from '../monitoring/blackBox.js';

export async function list(req, res) {
  const incidents = await Incident.find({ owner: req.userId }).sort({ createdAt: -1 }).limit(200).lean();
  res.json(incidents.map(i => ({ ...i, breached: isBreached(i) })));
}

export async function create(req, res) {
  const data = validate(incidentInput, req.body, res);
  if (!data) return;
  const incident = await Incident.create({ ...data, owner: req.userId, dueAt: deadline(data.severity),
    activity: [{ message: 'Incident reported' }] });
  res.status(201).json(incident);
}

export async function updateStatus(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 400, 'Invalid incident ID');
  const data = validate(statusInput, req.body, res);
  if (!data) return;
  const incident = await Incident.findOne({ _id: req.params.id, owner: req.userId });
  if (!incident) return fail(res, 404, 'Incident not found');
  if (!canTransition(incident.status, data.status)) return fail(res, 409, 'Invalid status transition');
  if (data.status === 'resolved' && !data.resolution) return fail(res, 400, 'Resolution notes are required');
  const previous = incident.status;
  const changes = { status: data.status };
  if (data.status === 'resolved') { changes.resolvedAt = new Date(); changes.resolution = data.resolution; }
  if (data.status === 'open') { changes.resolvedAt = null; changes.resolution = ''; }
  const updated = await Incident.findOneAndUpdate(
    { _id: incident._id, owner: req.userId, status: previous },
    { $set: changes, $push: { activity: { message: previous + ' → ' + data.status, at: new Date() } } },
    { new: true, runValidators: true }
  );
  if (!updated) return fail(res, 409, 'Incident changed; refresh and try again');
  res.json(updated);
}

export async function blackBox(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 400, 'Invalid incident ID');
  const incident = await Incident.findOne({ _id: req.params.id, owner: req.userId })
    .select('+blackBox').lean();
  if (!incident) return fail(res, 404, 'Incident not found');
  res.json(buildPostmortem(incident));
}
