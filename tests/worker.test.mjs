import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker,{QuizSession} from '../cloudflare/worker.mjs';
import {geojson,foods} from '../cloudflare/catalog.mjs';
import {scoreGuess,covers,centroid,pythonRound} from '../cloudflare/scoring.mjs';
const fixtures=JSON.parse(await readFile(new URL('./fixtures/python-scores.json',import.meta.url)));
for(const c of fixtures)assert.deepEqual(scoreGuess(geojson.features,c.accepted,c.latitude,c.longitude),c.expected);
const polygon={type:'Polygon',coordinates:[[[0,0],[10,0],[10,10],[0,10],[0,0]],[[2,2],[4,2],[4,4],[2,4],[2,2]]]};
assert(covers(polygon,0,5));assert(!covers(polygon,3,3));assert(covers(polygon,2,3));assert(!covers(polygon,11,5));assert(covers(polygon,5,5));
const multi={type:'MultiPolygon',coordinates:[polygon.coordinates,[[[20,0],[22,0],[22,2],[20,2],[20,0]]]]};assert(covers(multi,21,1));assert(!covers(multi,15,1));assert(Math.abs(centroid(polygon).latitude-5.083333333333333)<1e-9);assert(Math.abs(centroid(multi).longitude-5.72)<1e-9);
assert.equal(pythonRound(2.5),2);assert.equal(pythonRound(3.5),4);
const instances=new Map(),stores=new Map();
const makeDO=id=>{
 const store=stores.get(id)||new Map();stores.set(id,store);let pending=Promise.resolve();
 return new QuizSession({storage:{get:async key=>structuredClone(store.get(key)),put:async(key,v)=>store.set(key,structuredClone(v))},blockConcurrencyWhile:fn=>{const task=pending.then(fn);pending=task.catch(()=>{});return task;}});
};
const env={QUIZ_SESSIONS:{idFromName:id=>id,get(id){if(!instances.has(id))instances.set(id,makeDO(id));return instances.get(id);}},ASSETS:{fetch:async()=>new Response('asset')}};
const call=(path,body,method=body===undefined?'GET':'POST')=>worker.fetch(new Request('https://quiz.test'+path,{method,...(body===undefined?{}:{body:JSON.stringify(body),headers:{'Content-Type':'application/json'}})}),env);
const start=await(await call('/api/session/start',{})).json();assert.equal(start.total_rounds,8);const sid=start.session_id;
assert.equal((await call('/api/session/00000000-0000-4000-8000-000000000000/round')).status,404);
assert.equal((await call('/api/session/'+sid+'/guess',{round_id:'suya',latitude:91,longitude:0})).status,422);
assert.equal((await call('/api/session/'+sid+'/guess',{round_id:'wrong',latitude:0,longitude:0})).status,409);
let total=0;
for(let i=0;i<foods.length;i++){
 const round=await(await call('/api/session/'+sid+'/round')).json();assert.equal(round.round.round_id,foods[i].id);
 const shape=geojson.features.find(f=>f.properties.id===foods[i].accepted_states[0]);const c=centroid(shape.geometry);
 const guess={round_id:foods[i].id,latitude:c.latitude,longitude:c.longitude};
 const replies=await Promise.all([call('/api/session/'+sid+'/guess',guess),call('/api/session/'+sid+'/guess',guess)]);
 assert.deepEqual(replies.map(r=>r.status).sort(),[200,409]);const scored=await replies.find(r=>r.status===200).json();assert(scored.is_correct);total+=scored.points_earned;assert.equal(scored.total_points,total);assert.equal(scored.quiz_complete,i===foods.length-1);
 // Recreate the instance to prove state comes from storage, not a global object.
 instances.set(sid,makeDO(sid));
}
const summary=await(await call('/api/session/'+sid+'/round')).json();assert.equal(summary.status,'finished');assert.equal(summary.summary.accuracy,100);assert.equal(summary.summary.total_points,total);assert.equal(summary.summary.rounds.length,8);
const another=await(await call('/api/session/start',{})).json();assert.equal((await(await call('/api/session/'+another.session_id+'/round')).json()).round.round_number,1);
assert.equal((await call('/api/session/'+sid+'/guess',{round_id:'suya',latitude:0,longitude:0})).status,409);
assert.equal((await(await call('/api/states')).json()).features.length,7);
console.log(`PASS: ${fixtures.length} Python parity cases, polygon holes/boundaries/MultiPolygon centroids, eight-round API flow, durable reloads, concurrent duplicate protection, isolation and errors.`);
