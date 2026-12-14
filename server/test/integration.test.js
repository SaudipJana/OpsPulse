import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { User, Incident, Monitor } from '../src/models.js';
import { escalateOverdueIncidents } from '../src/monitoring/service.js';

test('authenticated incident and monitor workflow, isolation and outage recovery', {skip: !process.env.TEST_MONGODB_URI}, async () => {
  process.env.JWT_SECRET = 'integration-test-only-secret-not-for-production';
  const dbName = 'opspulse_test_' + Date.now() + '_' + process.pid;
  await mongoose.connect(process.env.TEST_MONGODB_URI,{dbName});
  let server;
  try {
    await Promise.all([User.init(),Incident.init(),Monitor.init()]);
    server = await new Promise(resolve=>{const listener=app.listen(0,'127.0.0.1',()=>resolve(listener));});
    const base = 'http://127.0.0.1:' + server.address().port + '/api';
    async function req(path,method='GET',body,token) {
      const response=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
      return {status:response.status,body:await response.json()};
    }
    assert.equal((await req('/incidents')).status,401);
    const a=await req('/auth/register','POST',{email:'a@example.com',password:'password123'});
    const b=await req('/auth/register','POST',{email:'b@example.com',password:'password123'});
    assert.equal(a.status,201);assert.equal(b.status,201);
    const token=a.body.token, other=b.body.token;
    const login=await req('/auth/login','POST',{email:'A@EXAMPLE.COM',password:'password123'});
    assert.equal(login.status,200);
    assert.equal((await req('/auth/me','GET',undefined,login.body.token)).body.email,'a@example.com');
    assert.equal((await req('/auth/me')).status,401);
    assert.equal((await req('/auth/me','GET',undefined,'malformed.token.value')).status,401);
    assert.equal((await req('/auth/login','POST',{email:'a@example.com',password:'incorrect'})).status,401);
    assert.equal((await req('/incidents','POST',{title:'x'},token)).status,400);
    const manual=await req('/incidents','POST',{title:'Checkout issue',description:'Checkout failed',service:'Checkout',severity:'high'},token);
    assert.equal(manual.status,201);
    const now = new Date();
    const owner = await User.findOne({ email: 'a@example.com' }).select('_id').lean();
    const overdue = await Incident.create([
      { owner: owner._id, title: 'Overdue open', description: 'SLA passed', service: 'Checkout',
        severity: 'high', status: 'open', dueAt: new Date(now.getTime() - 60000), activity: [] },
      { owner: owner._id, title: 'Overdue resolved', description: 'Already resolved', service: 'Checkout',
        severity: 'high', status: 'resolved', dueAt: new Date(now.getTime() - 60000), resolvedAt: now, activity: [] }
    ]);
    assert.equal(await escalateOverdueIncidents(now), 1);
    assert.equal(await escalateOverdueIncidents(new Date(now.getTime() + 1000)), 0);
    const escalated = await Incident.findById(overdue[0]._id).lean();
    const notEscalated = await Incident.findById(overdue[1]._id).lean();
    assert.equal(escalated.escalatedAt.toISOString(), now.toISOString());
    assert.deepEqual(escalated.activity, [{
      message: 'Incident automatically escalated after exceeding SLA deadline', at: now
    }]);
    assert.equal(notEscalated.escalatedAt, null);
    const incidentPath='/incidents/'+manual.body._id+'/status';
    assert.equal((await req(incidentPath,'PATCH',{status:'investigating'},other)).status,404);
    assert.equal((await req(incidentPath,'PATCH',{status:'closed'},token)).status,409);
    assert.equal((await req(incidentPath,'PATCH',{status:'resolved'},token)).status,400);
    assert.equal((await req(incidentPath,'PATCH',{status:'resolved',resolution:'Fixed'},token)).status,200);
    assert.equal((await req('/monitors','POST',{name:'Forbidden',target:'http://127.0.0.1'},token)).status,400);
    const typed=await req('/monitors','POST',{name:'Typed URL',target:'www.example.org'},token);
    assert.equal(typed.status,201);assert.equal(typed.body.target,'https://www.example.org/');
    assert.equal((await req('/monitors/'+typed.body._id,'DELETE',undefined,token)).status,200);
    const created=await req('/monitors','POST',{name:'Demo API',target:'demo'},token);
    assert.equal(created.status,201);
    const id=created.body._id, path='/monitors/'+id;
    assert.equal((await req(path+'/check','POST',undefined,other)).status,404);
    assert.equal((await req(path,'PATCH',{paused:true},other)).status,404);
    assert.equal((await req(path+'/demo','PATCH',{healthy:false},other)).status,404);
    assert.equal((await req(path,'PATCH',{target:'http://127.0.0.1'},token)).status,400);
    const paused=await req(path,'PATCH',{name:'Renamed demo',paused:true},token);
    assert.equal(paused.status,200);
    assert.equal(paused.body.name,'Renamed demo');
    assert.equal(paused.body.paused,true);
    assert.equal((await req(path+'/check','POST',undefined,token)).status,409);
    assert.equal((await req(path,'PATCH',{paused:false},token)).body.paused,false);
    assert.equal((await req(path+'/demo','PATCH',{healthy:false},token)).status,200);
    async function check(){
      // Bypass only the cooldown in the isolated test database, not in the public API.
      await Monitor.updateOne({_id:id},{$set:{lastCheckedAt:new Date(0)}});
      const r=await req(path+'/check','POST',undefined,token);
      assert.equal(r.status,200); return r.body;
    }
    assert.equal((await req(path+'/demo','PATCH',{healthy:true},token)).status,200);
    assert.equal((await check()).status,'up');
    assert.equal((await req(path+'/demo','PATCH',{healthy:false},token)).status,200);
    assert.equal((await check()).status,'degraded');
    assert.equal((await check()).status,'down');
    assert.equal((await check()).failures,3);
    let incidents=await req('/incidents','GET',undefined,token);
    const automatic=incidents.body.filter(i=>i.monitorId===id);
    assert.equal(automatic.length,1);assert.equal(automatic[0].status,'open');
    assert.equal(automatic[0].blackBox,undefined);
    const evidencePath='/incidents/'+automatic[0]._id+'/black-box';
    assert.equal((await req(evidencePath)).status,401);
    assert.equal((await req(evidencePath,'GET',undefined,other)).status,404);
    const captured=await req(evidencePath,'GET',undefined,token);
    assert.equal(captured.status,200);
    assert.equal(captured.body.available,true);
    assert.equal(captured.body.baselineCount,1);
    assert.equal(captured.body.totalChecks,3);
    assert.equal(captured.body.failedChecks,3);
    assert.equal(captured.body.recoveredAt,null);
    assert.equal(captured.body.peakMs,null);
    assert.equal(captured.body.analysis.latency.available,false);
    assert.match(captured.body.analysis.latency.reason,/Simulated/);
    assert.equal(captured.body.analysis.flapping.mode,'simulated');
    assert.equal(captured.body.analysis.failures.mode,'simulated');
    assert.equal(captured.body.analysis.failures.categories[0].type,'simulated');
    assert.equal((await req(path,'PATCH',{target:'https://example.com/'},token)).status,409);
    assert.equal((await req('/incidents','GET',undefined,other)).body.length,0);
    assert.equal((await req(path+'/demo','PATCH',{healthy:true},token)).status,200);
    assert.equal((await check()).status,'up');
    incidents=await req('/incidents','GET',undefined,token);
    const firstOutage=incidents.body.find(i=>i.monitorId===id);
    assert.equal(firstOutage.status,'resolved');
    const recoveredReport=(await req(evidencePath,'GET',undefined,token)).body;
    assert.equal(recoveredReport.totalChecks,4);
    assert.equal(recoveredReport.failedChecks,3);
    assert.ok(recoveredReport.recoveredAt);
    assert.ok(recoveredReport.events.some(e=>e.phase==='Recovery'));
    assert.equal((await req(path+'/demo','PATCH',{healthy:false},token)).status,200);
    assert.equal((await check()).status,'degraded');
    assert.equal((await check()).status,'down');
    incidents=await req('/incidents','GET',undefined,token);
    const outages=incidents.body.filter(i=>i.monitorId===id);
    assert.equal(outages.length,2);
    assert.equal(outages.find(i=>i._id===firstOutage._id).status,'resolved');
    const secondOutage=outages.find(i=>i._id!==firstOutage._id);
    assert.equal(secondOutage.status,'open');
    assert.notEqual(secondOutage.outageKey,firstOutage.outageKey);
    assert.equal((await req('/monitors','GET',undefined,other)).body.length,0);
    assert.equal((await req(path,'PATCH',{target:'https://example.com/'},token)).status,409);
    assert.equal((await req(path+'/demo','PATCH',{healthy:true},token)).status,200);
    assert.equal((await check()).status,'up');
    incidents=await req('/incidents','GET',undefined,token);
    assert.equal(incidents.body.find(i=>i._id===secondOutage._id).status,'resolved');
    const edited=await req(path,'PATCH',{target:'https://example.com/'},token);
    assert.equal(edited.status,200);
    assert.equal(edited.body.status,'pending');
    assert.equal(edited.body.history.length,0);
    assert.equal(edited.body.target,'https://example.com/');
    assert.equal((await req(path,'DELETE',undefined,other)).status,404);
    assert.equal((await req(path,'DELETE',undefined,token)).status,200);
    assert.equal((await req('/monitors','GET',undefined,token)).body.length,0);
    assert.equal((await req('/incidents','GET',undefined,token)).body.filter(i=>i.monitorId===id).length,2);
    const retained=(await req(evidencePath,'GET',undefined,token)).body;
    assert.deepEqual(retained,recoveredReport);
    assert.equal((await req('/incidents/'+manual.body._id+'/black-box','GET',undefined,token)).body.available,false);
  } finally {
    if(server)await new Promise(resolve=>server.close(resolve));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
