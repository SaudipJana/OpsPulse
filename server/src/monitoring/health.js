import https from 'node:https';
import { Resolver } from 'node:dns/promises';
import { isIPv4, isIP } from 'node:net';
import { performance } from 'node:perf_hooks';

export function allowedTargets(raw = process.env.MONITOR_ALLOWED_URLS || 'https://example.com/') {
  return [...new Set(raw.split(',').map(value => value.trim()).filter(Boolean).map(value => {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash) {
      throw new Error('Monitor allowlist must contain plain HTTPS URLs on port 443');
    }
    return url.href;
  }))];
}

export function isPublicIPv4(ip) {
  if (!isIPv4(ip)) return false;
  const [a,b,c] = ip.split('.').map(Number);
  return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 0 || b === 168 || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113));
}

// Free-entry monitors accept public DNS hostnames over HTTPS only.
export function normalizeTarget(raw) {
  if (raw === 'demo') return raw;
  if (typeof raw !== 'string') throw new Error('Enter a website URL');
  const value = raw.trim();
  if (!value || value.length > 500 || /[\s\\\x00-\x1f\x7f]/.test(value)) throw new Error('Enter a valid HTTPS website URL');
  let url;
  try { url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(value) ? value : 'https://' + value); }
  catch { throw new Error('Enter a valid HTTPS website URL'); }
  const host = url.hostname.toLowerCase().replace(/\.$/,'');
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash ||
      isIP(host) || host.startsWith('[') || !host.includes('.') ||
      /(^|\.)(localhost|local|internal|lan|onion)$/.test(host) || host.endsWith('.home.arpa') ||
      url.href.length > 500) {
    throw new Error('Use a public HTTPS hostname on port 443, without credentials or fragments');
  }
  if (process.env.MONITOR_RESTRICT_TARGETS === 'true' && !allowedTargets().includes(url.href)) {
    throw new Error('This endpoint is not approved by the server operator');
  }
  return url.href;
}

export async function checkHealth(monitor) {
  if (monitor.target === 'demo') {
    return { ok: monitor.demoHealthy, statusCode: monitor.demoHealthy ? 200 : 503,
      durationMs: null, reason: monitor.demoHealthy ? 'Simulated success' : 'Simulated failure' };
  }
  const started = performance.now();
  const result = (ok, statusCode, reason, extra = {}) => ({
    ok, statusCode, reason, durationMs: Math.round(performance.now() - started), ...extra
  });
  const seen = new Set();
  let redirects = 0;
  try {
    let target;
    try { target = normalizeTarget(monitor.target); }
    catch (error) { return result(false, null, error.message); }
    while (true) {
      if (performance.now() - started >= 15000) return result(false, null, 'Overall check timed out');
      if (seen.has(target)) return result(false, null, 'Redirect loop detected');
      seen.add(target);
      const url = new URL(target);
      const resolver = new Resolver({ timeout: 2000, tries: 1 });
      const addresses = await resolver.resolve4(url.hostname);
      if (!addresses.length || addresses.some(ip => !isPublicIPv4(ip))) {
        return result(false, null, 'Endpoint resolves to a prohibited address');
      }
      const remaining = Math.floor(15000 - (performance.now() - started));
      if (remaining <= 0) return result(false, null, 'Overall check timed out');
      // Validate and pin DNS independently for every hop. Never forward credentials or read bodies.
      const response = await new Promise((resolve, reject) => {
        const req = https.request(url, {
          method: 'GET', family: 4, agent: false, signal: AbortSignal.timeout(Math.min(5000, remaining)),
          lookup: (_hostname, options, callback) => options.all
            ? callback(null, [{ address: addresses[0], family: 4 }])
            : callback(null, addresses[0], 4)
        }, res => { resolve({ status:res.statusCode, location:res.headers?.location }); res.destroy(); });
        req.on('error', reject);
        req.end();
      });
      const {status,location}=response;
      if ([301,302,303,307,308].includes(status) && location) {
        if (redirects >= 3) return result(false,status,'Redirect limit exceeded');
        try {
          target = normalizeTarget(new URL(location,url).href);
          if(target==='demo') throw new Error('Invalid redirect');
        } catch {
          return result(false,status,'Redirect blocked by URL security policy',{inconclusive:true});
        }
        redirects++;
        continue;
      }
      const suffix=redirects?' after '+redirects+' redirect(s)':'';
      if ([401,403,407,429,451].includes(status)) {
        return result(false,status,'HTTP '+status+': access restricted or rate limited'+suffix,{inconclusive:true});
      }
      return result(status >= 200 && status < 300,status,'HTTP '+status+suffix+(status===404?': endpoint not found':''));
    }
  } catch (error) {
    return result(false, null, ['ENOTFOUND','ENODATA'].includes(error.code) ? 'DNS lookup failed: host not found or no IPv4 address' : error.name === 'AbortError' || error.code === 'ETIMEOUT' ? 'Request timed out' : 'Network or TLS error');
  }
}

export function nextHealthState(previous, sample, now) {
  // An access restriction is not proof of an outage or recovery. Preserve existing evidence.
  if (sample.inconclusive) return { failures: previous.failures, failureSince: previous.failureSince, status:'restricted', outageKey:null };
  const failures = sample.ok ? 0 : previous.failures + 1;
  const failureSince = sample.ok ? null : previous.failureSince || now;
  return { failures, failureSince, status: sample.ok ? 'up' : failures >= 2 ? 'down' : 'degraded',
    outageKey: failures >= 2 ? new Date(failureSince).toISOString() : null };
}

export function summarize(history) {
  const confirmed = history.filter(x => !x.inconclusive);
  const successes = confirmed.filter(x => x.ok).length;
  const measured = history.filter(x => Number.isFinite(x.durationMs));
  return { samples: history.length, successRate: confirmed.length ? 100 * successes / confirmed.length : null,
    averageMs: measured.length ? Math.round(measured.reduce((s,x) => s+x.durationMs,0) / measured.length) : null };
}
