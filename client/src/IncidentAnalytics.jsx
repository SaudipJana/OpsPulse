import React from 'react';
import { BarChart3, Timer, AlertTriangle, CheckCircle2 } from 'lucide-react';

function duration(minutes) {
  if (minutes == null) return '—';
  if (minutes < 1) return '<1 min';
  if (minutes < 60) return Math.round(minutes) + ' min';
  return (minutes / 60).toFixed(1) + ' h';
}
export default function IncidentAnalytics({data}) {
  if (!data) return null;
  const {total,bySeverity,mttrMinutes,resolvedSamples,overdue,breached}=data;
  return <section className="analytics-grid" aria-label="Incident analytics">
    <article className="panel analytics-card">
      <div className="analytics-heading"><BarChart3 size={19}/><h2>Incident severity</h2><small>{total} incidents</small></div>
      {Object.entries(bySeverity).map(([key,value])=><div className="severity-row" key={key}>
        <span className={'tag '+key}>{key}</span><div className="severity-track"><div className={'severity-fill '+key} style={{width:(total?value/total*100:0)+'%'}}/></div><strong>{value}</strong>
      </div>)}
    </article>
    <article className="panel analytics-card">
      <div className="analytics-heading"><Timer size={19}/><h2>Resolution performance</h2></div>
      <div className="performance-grid">
        <div><span>Mean time to resolve</span><strong>{duration(mttrMinutes)}</strong><small>{resolvedSamples} resolved samples</small></div>
        <div><span><AlertTriangle size={14}/> Active overdue</span><strong>{overdue}</strong><small>Requires attention</small></div>
        <div><span><CheckCircle2 size={14}/> SLA breaches</span><strong>{breached}</strong><small>Across recent incidents</small></div>
      </div>
      <small>Latest 200 incidents, including demos. MTTR measures time from creation to latest resolution.</small>
    </article>
  </section>;
}
