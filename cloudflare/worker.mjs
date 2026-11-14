import { foods, geojson } from './catalog.mjs';
import { scoreGuess, pythonRound } from './scoring.mjs';
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export class QuizSession {
  constructor(state) { this.state=state; }
  async fetch(request) {
    return this.state.blockConcurrencyWhile(async()=>{
      const path=new URL(request.url).pathname;
      let session=await this.state.storage.get('quiz');
      if(path==='/start' && request.method==='POST') {
        session={current_index:0,total_points:0,results:[]};
        await this.state.storage.put('quiz',session);
        return json({total_rounds:foods.length});
      }
      if(!session)return json({detail:'Unknown session'},404);
      if(path==='/round' && request.method==='GET') {
        const food=foods[session.current_index];
        if(!food)return json({status:'finished',summary:{total_rounds:foods.length,correct_rounds:session.results.filter(r=>r.is_correct).length,accuracy:pythonRound(session.results.filter(r=>r.is_correct).length/foods.length*1000)/10,total_points:session.total_points,rounds:session.results}});
        return json({status:'active',round:{round_id:food.id,round_number:session.current_index+1,total_rounds:foods.length,food_title:food.title,prompt:food.prompt,image_url:'/static/'+food.image_path}});
      }
      if(path==='/guess' && request.method==='POST') {
        let guess;try{guess=await request.json();}catch{return json({detail:'Invalid JSON body'},422);}
        if(typeof guess?.round_id!=='string' || typeof guess.latitude!=='number' || !Number.isFinite(guess.latitude) || Math.abs(guess.latitude)>90 || typeof guess.longitude!=='number' || !Number.isFinite(guess.longitude) || Math.abs(guess.longitude)>180)return json({detail:'A round_id and valid latitude/longitude are required'},422);
        const food=foods[session.current_index];
        if(!food)return json({detail:'Quiz is already complete'},409);
        if(guess.round_id!==food.id)return json({detail:'Submitted round does not match the active round'},409);
        const score=scoreGuess(geojson.features,food.accepted_states,guess.latitude,guess.longitude);
        const result={round_id:food.id,food_title:food.title,...score,total_points:session.total_points+score.points_earned,quiz_complete:session.current_index+1>=foods.length};
        session.results.push({round_id:food.id,food_title:food.title,guessed_state:score.guessed_state,accepted_states:score.accepted_states,is_correct:score.is_correct,distance_km:score.distance_km,points_earned:score.points_earned});
        session.current_index++;session.total_points=result.total_points;
        await this.state.storage.put('quiz',session);
        return json(result);
      }
      return json({detail:'Not found'},404);
    });
  }
}
export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(url.pathname==='/api/states' && request.method==='GET')return json(geojson);
    if(url.pathname==='/api/session/start' && request.method==='POST') {
      const id=crypto.randomUUID(),stub=env.QUIZ_SESSIONS.get(env.QUIZ_SESSIONS.idFromName(id));
      const response=await stub.fetch(new Request('https://quiz/start',{method:'POST'}));
      if(!response.ok)return response;
      return json({session_id:id,...await response.json()});
    }
    const match=url.pathname.match(/^\/api\/session\/([0-9a-f-]{36})\/(round|guess)$/);
    if(match) {
      const stub=env.QUIZ_SESSIONS.get(env.QUIZ_SESSIONS.idFromName(match[1]));
      return stub.fetch(new Request('https://quiz/'+match[2],request));
    }
    if(url.pathname.startsWith('/api/'))return json({detail:'Not found'},404);
    return env.ASSETS.fetch(request);
  }
};
