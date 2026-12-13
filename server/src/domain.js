import { z } from 'zod';

export const credentials = z.object({
  email: z.string().trim().email().max(254).transform(v => v.toLowerCase()),
  password: z.string().min(8).max(72).refine(v => Buffer.byteLength(v) <= 72, 'Password exceeds 72 bytes')
});
export const incidentInput = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(3).max(2000),
  service: z.string().trim().min(1).max(100),
  severity: z.enum(['critical', 'high', 'medium', 'low'])
}).strict();
export const statusInput = z.object({
  status: z.enum(['open', 'investigating', 'resolved', 'closed']),
  resolution: z.string().trim().max(2000).optional()
}).strict();

const SLA_HOURS = { critical: 4, high: 8, medium: 24, low: 72 };
export function deadline(severity, start = new Date()) {
  return new Date(start.getTime() + SLA_HOURS[severity] * 3600000);
}

export function canTransition(from, to) {
  return ({ open: ['investigating', 'resolved'], investigating: ['open', 'resolved'],
    resolved: ['closed', 'open'], closed: ['open'] }[from] || []).includes(to);
}

export function isBreached(incident, now = new Date()) {
  return new Date(incident.resolvedAt || now) > new Date(incident.dueAt);
}
