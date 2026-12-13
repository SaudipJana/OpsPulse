import test from 'node:test';
import assert from 'node:assert/strict';
import https from 'node:https';
import { Resolver } from 'node:dns/promises';
import { allowedTargets, normalizeTarget, isPublicIPv4, nextHealthState, summarize, checkHealth } from '../src/monitoring/health.js';

test('allowlist rejects insecure URLs, credentials and nonstandard ports', () => {
  for (const url of ['http://example.com','https://user:pass@example.com','https://example.com:444','https://example.com/#x']) {
    assert.throws(() => allowedTargets(url));
  }
  assert.deepEqual(allowedTargets('https://example.com,https://example.com/'), ['https://example.com/']);
});
test('private and special-purpose IPs are rejected', () => {
  for (const ip of ['127.0.0.1','10.0.0.1','169.254.169.254','192.168.1.1','172.16.1.1','100.64.0.1','198.18.0.1','::1','224.0.0.1','203.0.113.1']) assert.equal(isPublicIPv4(ip), false);
  assert.equal(isPublicIPv4('8.8.8.8'), true);
});
test('two failures create a stable outage key and recovery clears it', () => {
  const start = new Date('2026-12-13T00:00:00Z');
  const first = nextHealthState({ failures: 0, failureSince: null }, { ok:false }, start);
  assert.equal(first.status, 'degraded');
  const second = nextHealthState(first, { ok:false }, new Date(start.getTime()+60000));
  assert.equal(second.status, 'down');
  assert.equal(second.outageKey, start.toISOString());
  assert.equal(nextHealthState(second,{ok:false},new Date()).outageKey,second.outageKey);
  assert.equal(nextHealthState(second,{ok:true},new Date()).outageKey,null);
});
test('sample statistics exclude simulated latency', () => {
  assert.deepEqual(summarize([{ok:true,durationMs:100},{ok:false,durationMs:200},{ok:true,durationMs:null}]),
    {samples:3,successRate:200/3,averageMs:150});
  assert.equal(summarize([]).successRate,null);
});
test('demo results are explicitly simulated', async () => {
  assert.deepEqual(await checkHealth({target:'demo',demoHealthy:false}),{ok:false,statusCode:503,durationMs:null,reason:'Simulated failure'});
});

test('a nonexistent live hostname never returns a simulated success', async () => {
  const previous = process.env.MONITOR_ALLOWED_URLS;
  const target = 'https://opspulse-nonexistent.invalid/';
  process.env.MONITOR_ALLOWED_URLS = target;
  try {
    const result = await checkHealth({target,demoHealthy:true});
    assert.equal(result.ok,false);
    assert.equal(result.statusCode,null);
    assert.equal(typeof result.durationMs,'number');
  } finally {
    if (previous === undefined) delete process.env.MONITOR_ALLOWED_URLS;
    else process.env.MONITOR_ALLOWED_URLS = previous;
  }
});

test('DNS answers containing a prohibited address are rejected before connecting', async t => {
  const target = 'https://monitor.example/';
  const previous = process.env.MONITOR_ALLOWED_URLS;
  process.env.MONITOR_ALLOWED_URLS = target;
  t.after(() => {
    if (previous === undefined) delete process.env.MONITOR_ALLOWED_URLS;
    else process.env.MONITOR_ALLOWED_URLS = previous;
  });
  t.mock.method(Resolver.prototype, 'resolve4', async () => ['8.8.8.8', '169.254.169.254']);
  const request = t.mock.method(https, 'request', () => {
    throw new Error('A prohibited DNS answer must not be contacted');
  });

  const result = await checkHealth({ target });

  assert.equal(result.ok, false);
  assert.equal(result.reason, 'Endpoint resolves to a prohibited address');
  assert.equal(request.mock.callCount(), 0);
});

test('DNS timeout is reported as a failed health check', async t => {
  const target = 'https://monitor.example/';
  const previous = process.env.MONITOR_ALLOWED_URLS;
  process.env.MONITOR_ALLOWED_URLS = target;
  t.after(() => {
    if (previous === undefined) delete process.env.MONITOR_ALLOWED_URLS;
    else process.env.MONITOR_ALLOWED_URLS = previous;
  });
  t.mock.method(Resolver.prototype, 'resolve4', async () => {
    const error = new Error('DNS timed out');
    error.code = 'ETIMEOUT';
    throw error;
  });

  const result = await checkHealth({ target });

  assert.equal(result.ok, false);
  assert.equal(result.statusCode, null);
  assert.equal(result.reason, 'Request timed out');
});

test('the approved DNS answer is pinned to the HTTPS request', async t => {
  const target = 'https://monitor.example/health';
  const previous = process.env.MONITOR_ALLOWED_URLS;
  process.env.MONITOR_ALLOWED_URLS = target;
  t.after(() => {
    if (previous === undefined) delete process.env.MONITOR_ALLOWED_URLS;
    else process.env.MONITOR_ALLOWED_URLS = previous;
  });
  t.mock.method(Resolver.prototype, 'resolve4', async () => ['8.8.8.8']);
  let requestOptions;
  const timeoutSignal = new AbortController().signal;
  let timeoutMs;
  t.mock.method(AbortSignal, 'timeout', milliseconds => {
    timeoutMs = milliseconds;
    return timeoutSignal;
  });
  t.mock.method(https, 'request', (_url, options, callback) => {
    requestOptions = options;
    callback({ statusCode: 200, destroy() {} });
    return { on() { return this; }, end() {} };
  });

  const result = await checkHealth({ target });
  let pinned;
  requestOptions.lookup('monitor.example', {}, (_error, address, family) => {
    pinned = { address, family };
  });

  assert.equal(result.ok, true);
  assert.deepEqual(pinned, { address: '8.8.8.8', family: 4 });
  assert.equal(timeoutMs, 5000);
  assert.equal(requestOptions.signal, timeoutSignal);
});

test('typed HTTPS hostnames normalize and unsafe URL forms are rejected', () => {
  assert.equal(normalizeTarget('www.example.org'),'https://www.example.org/');
  assert.equal(normalizeTarget('https://www.example.org/health'),'https://www.example.org/health');
  for(const target of ['http://example.org','https://localhost','https://127.0.0.1','https://[::1]','https://169.254.169.254','https://example.org:8443','https://user:pass@example.org','https://example.org/#x','https://service.internal','https://demo']) assert.throws(()=>normalizeTarget(target));
});
test('optional operator allowlist still restricts typed targets', () => {
  const old=process.env.MONITOR_RESTRICT_TARGETS, list=process.env.MONITOR_ALLOWED_URLS;
  process.env.MONITOR_RESTRICT_TARGETS='true';process.env.MONITOR_ALLOWED_URLS='https://example.org/';
  try {assert.equal(normalizeTarget('example.org'),'https://example.org/');assert.throws(()=>normalizeTarget('other.example.org'));}
  finally {if(old===undefined)delete process.env.MONITOR_RESTRICT_TARGETS;else process.env.MONITOR_RESTRICT_TARGETS=old;if(list===undefined)delete process.env.MONITOR_ALLOWED_URLS;else process.env.MONITOR_ALLOWED_URLS=list;}
});

test('restricted HTTP responses do not advance or clear an outage', async t => {
  t.mock.method(Resolver.prototype,'resolve4',async()=>['8.8.8.8']);
  t.mock.method(https,'request',(_url,_options,callback)=>{
    callback({statusCode:403,headers:{},destroy(){}});
    return {on(){return this;},end(){}};
  });
  const sample=await checkHealth({target:'https://monitor.example/'});
  assert.equal(sample.statusCode,403);
  assert.equal(sample.ok,false);
  assert.equal(sample.inconclusive,true);
  const previous={failures:2,failureSince:new Date('2026-12-13T00:00:00Z')};
  const next=nextHealthState(previous,sample,new Date());
  assert.equal(next.status,'restricted');
  assert.equal(next.failures,2);
  assert.equal(next.failureSince,previous.failureSince);
  assert.equal(next.outageKey,null);
  const recovered=nextHealthState(next,{ok:true},new Date());
  assert.equal(recovered.status,'up');
  assert.equal(recovered.failureSince,null);
  assert.equal(summarize([sample]).successRate,null);
  assert.equal(summarize([sample,{ok:true,durationMs:10}]).successRate,100);
});
test('HTTPS redirects are independently resolved and pinned', async t => {
  const resolved=[];
  t.mock.method(Resolver.prototype,'resolve4',async host=>{
    resolved.push(host);return [host==='monitor.example'?'8.8.8.8':'1.1.1.1'];
  });
  const requests=[];
  t.mock.method(https,'request',(url,options,callback)=>{
    options.lookup(url.hostname,{},(_err,address)=>requests.push([url.href,address]));
    callback({statusCode:requests.length===1?302:200,headers:requests.length===1?{location:'https://other.example/health'}:{},destroy(){}});
    return {on(){return this;},end(){}};
  });
  const sample=await checkHealth({target:'https://monitor.example/'});
  assert.equal(sample.ok,true);
  assert.equal(sample.statusCode,200);
  assert.match(sample.reason,/1 redirect/);
  assert.deepEqual(resolved,['monitor.example','other.example']);
  assert.deepEqual(requests,[['https://monitor.example/','8.8.8.8'],['https://other.example/health','1.1.1.1']]);
});
test('redirects to private IP literals never open a second connection', async t => {
  t.mock.method(Resolver.prototype,'resolve4',async()=>['8.8.8.8']);
  const request=t.mock.method(https,'request',(_url,_options,callback)=>{
    callback({statusCode:302,headers:{location:'https://127.0.0.1/'},destroy(){}});
    return {on(){return this;},end(){}};
  });
  const sample=await checkHealth({target:'https://monitor.example/'});
  assert.equal(sample.ok,false);
  assert.equal(sample.inconclusive,true);
  assert.equal(request.mock.callCount(),1);
});
test('redirect DNS answers are checked before connecting', async t => {
  t.mock.method(Resolver.prototype,'resolve4',async host=>host==='monitor.example'?['8.8.8.8']:['10.0.0.1']);
  const request=t.mock.method(https,'request',(_url,_options,callback)=>{
    callback({statusCode:302,headers:{location:'https://other.example/'},destroy(){}});
    return {on(){return this;},end(){}};
  });
  const sample=await checkHealth({target:'https://monitor.example/'});
  assert.equal(sample.ok,false);
  assert.equal(sample.reason,'Endpoint resolves to a prohibited address');
  assert.equal(request.mock.callCount(),1);
});
test('redirect loops stop without a repeated network connection', async t => {
  t.mock.method(Resolver.prototype,'resolve4',async()=>['8.8.8.8']);
  const request=t.mock.method(https,'request',(_url,_options,callback)=>{
    callback({statusCode:302,headers:{location:'/'},destroy(){}});
    return {on(){return this;},end(){}};
  });
  const sample=await checkHealth({target:'https://monitor.example/'});
  assert.equal(sample.ok,false);
  assert.equal(sample.reason,'Redirect loop detected');
  assert.equal(request.mock.callCount(),1);
});
test('redirect chain cannot exceed three hops', async t => {
  t.mock.method(Resolver.prototype,'resolve4',async()=>['8.8.8.8']);
  let calls=0;
  t.mock.method(https,'request',(_url,_options,callback)=>{
    calls++;
    callback({statusCode:302,headers:{location:'/hop'+calls},destroy(){}});
    return {on(){return this;},end(){}};
  });
  const sample=await checkHealth({target:'https://monitor.example/'});
  assert.equal(sample.ok,false);
  assert.equal(sample.reason,'Redirect limit exceeded');
  assert.equal(calls,4);
});
