import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { User, Incident, Monitor } from '../src/models.js';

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
    assert.equal((await req('/auth/login','POST',{email:'a@example.com',password:'incorrect'})).status,401);
    assert.equal((await req('/incidents','POST',{title:'x'},token)).status,400);
    const manual=await req('/incidents','POST',{title:'Checkout issue',description:'Checkout failed',service:'Checkout',severity:'high'},token);
    assert.equal(manual.status,201);
    const incidentPath='/incidents/'+manual.body._id+'/status';
    assert.equal((await req(incidentPath,'PATCH',{status:'investigating'},other)).status,404);
    assert.equal((await req(incidentPath,'PATCH',{status:'closed'},token)).status,409);
    assert.equal((await req(incidentPath,'PATCH',{status:'resolved'},token)).status,400);
    assert.equal((await req(incidentPath,'PATCH',{status:'resolved',resolution:'Fixed'},token)).status,200);
    assert.equal((await req('/monitors','POST',{name:'Forbidden',target:'http://127.0.0.1'},token)).status,400);
    const created=await req('/monitors','POST',{name:'Demo API',target:'demo'},token);
    assert.equal(created.status,201);
    const id=created.body._id, path='/monitors/'+id;
    assert.equal((await req(path,'PATCH',{paused:true},other)).status,404);
    assert.equal((await req(path,'PATCH',{name:'Renamed API'},token)).body.name,'Renamed API');
    assert.equal((await req(path,'PATCH',{target:'https://example.com/'},token)).status,400);
    assert.equal((await req(path,'PATCH',{paused:true},token)).body.paused,true);
    assert.equal((await req(path+'/check','POST',undefined,token)).status,409);
    assert.equal((await req('/monitors','GET',undefined,token)).body[0].history.length,0);
    assert.equal((await req(path,'PATCH',{paused:false},token)).body.paused,false);
    assert.equal((await req(path+'/check','POST',undefined,other)).status,404);
    assert.equal((await req(path+'/demo','PATCH',{healthy:false},token)).status,200);
    async function check(){
      // Bypass only the cooldown in the isolated test database, not in the public API.
      await Monitor.updateOne({_id:id},{$set:{lastCheckedAt:new Date(0)}});
      const r=await req(path+'/check','POST',undefined,token);
      assert.equal(r.status,200); return r.body;
    }
    assert.equal((await check()).status,'degraded');
    assert.equal((await check()).status,'down');
    assert.equal((await check()).failures,3);
    let incidents=await req('/incidents','GET',undefined,token);
    const automatic=incidents.body.filter(i=>i.monitorId===id);
    assert.equal(automatic.length,1);assert.equal(automatic[0].status,'open');
    assert.equal((await req('/incidents','GET',undefined,other)).body.length,0);
    assert.equal((await req(path+'/demo','PATCH',{healthy:true},token)).status,200);
    assert.equal((await check()).status,'up');
    incidents=await req('/incidents','GET',undefined,token);
    assert.equal(incidents.body.find(i=>i.monitorId===id).status,'resolved');
    assert.equal((await req('/monitors','GET',undefined,other)).body.length,0);
    assert.equal((await req(path,'DELETE',undefined,other)).status,404);
    assert.equal((await req(path,'DELETE',undefined,token)).status,200);
    assert.equal((await req('/monitors','GET',undefined,token)).body.length,0);
    assert.equal((await req('/incidents','GET',undefined,token)).body.filter(i=>i.monitorId===id).length,1);
    const analytics=await req('/incidents/analytics','GET',undefined,token);
    assert.equal(analytics.status,200);
    assert.equal(analytics.body.total,2);
    assert.equal(analytics.body.bySeverity.high,2);
    assert.equal(analytics.body.resolvedSamples,2);
    assert.equal((await req('/incidents/analytics','GET',undefined,other)).body.total,0);
  } finally {
    if(server)await new Promise(resolve=>server.close(resolve));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
