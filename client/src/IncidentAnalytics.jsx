import React from 'react';
import { BarChart3, Clock3, ShieldCheck } from 'lucide-react';
import { summarizeIncidents } from './incidentAnalytics.js';

const formatDuration = ms => {
  if (ms == null) return '—';
  const minutes = Math.round(ms / 60000);
  return minutes < 60 ? minutes + 'm' : Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm';
};
export default function IncidentAnalytics({items}) {
  const stats = summarizeIncidents(items);
  return <section className="analytics-grid" aria-label="Incident analytics">
    <article className="panel analytics-panel">
      <div className="history-heading"><h2><BarChart3 size={18}/> Severity breakdown</h2><small>{items.length} recent incidents</small></div>
      {Object.entries(stats.severity).map(([key,count])=><div className="severity-row" key={key}>
        <span className={'tag '+key}>{key}</span><div className="severity-track"><div className={'severity-fill '+key} style={{width:(items.length?count/items.length*100:0)+'%'}}/></div><strong>{count}</strong>
      </div>)}
    </article>
    <article className="panel analytics-panel">
      <div className="history-heading"><h2><Clock3 size={18}/> Resolution performance</h2></div>
      <div className="analytics-numbers"><div><small>Mean time to resolve</small><strong>{formatDuration(stats.meanMs)}</strong><small>{stats.resolved} resolved incidents</small></div>
      <div><small><ShieldCheck size={13}/> Resolved within SLA</small><strong>{stats.slaRate==null?'—':Math.round(stats.slaRate)+'%'}</strong><small>{stats.withinSla} of {stats.resolved}</small></div></div>
      <p className="analytics-note">Based on the latest 200 incidents, including any demo incidents. MTTR measures creation to most recent resolution; open incidents are excluded.</p>
    </article>
  </section>;
}
