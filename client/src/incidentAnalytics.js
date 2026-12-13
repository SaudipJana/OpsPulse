export function summarizeIncidents(items) {
  const severity = { critical: 0, high: 0, medium: 0, low: 0 };
  let resolved = 0, total = 0, withinSla = 0;
  for (const item of items) {
    if (Object.hasOwn(severity,item.severity)) severity[item.severity]++;
    if (!['resolved','closed'].includes(item.status) || !item.resolvedAt || !item.createdAt || !item.dueAt) continue;
    const start = Date.parse(item.createdAt), end = Date.parse(item.resolvedAt), due = Date.parse(item.dueAt);
    if (![start,end,due].every(Number.isFinite) || end < start) continue;
    resolved++; total += end-start;
    if (end <= due) withinSla++;
  }
  return { severity, resolved, withinSla, meanMs: resolved ? total/resolved : null,
    slaRate: resolved ? withinSla/resolved*100 : null };
}
