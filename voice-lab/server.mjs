import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createHash } from 'node:crypto';

const root=path.dirname(fileURLToPath(import.meta.url));
try { process.loadEnvFile(path.join(root,'.env')); } catch (e) { if(e.code!=='ENOENT') throw e; }
const port=Number(process.env.PORT||8765);
const origin='http://127.0.0.1:'+port;
const env=process.env;
const assets=new Map([['/','index.html'],['/app.js','app.js'],['/style.css','style.css'],['/capture.js','capture.js'],['/audio-core.js','audio-core.js']]);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
const defaultPrompt='You are a friendly, sharp desk companion for Abel. Be natural and concise, like a helpful colleague. Reply directly. Ask at most one question at a time. Do not claim to see or control anything you cannot access. If uncertain, say so.';
const models=new Set(['gpt-realtime-2.1','gpt-realtime-2.1-mini']);
const voices=new Set(['marin','cedar','alloy','ash','ballad','coral','echo','sage','shimmer','verse']);
function respond(res,status,data,type='application/json; charset=utf-8'){
  res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self' wss://api.elevenlabs.io; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});
  res.end(type.startsWith('application/json')?JSON.stringify(data):data);
}
async function body(req) {
  let n=0; const chunks=[];
  for await (const chunk of req) { n+=chunk.length; if(n>200000) throw new Error('Request too large'); chunks.push(chunk); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
function safeError(status){return ({401:'API key rejected. Check your local .env file.',403:'API key lacks permission or model access.',404:'Model or agent not found. Check your configuration.',429:'Provider rate limit or credits exhausted.'})[status]||'Provider request failed (HTTP '+status+').';}
const server=http.createServer(async(req,res)=>{
  try {
    const host=req.headers.host;
    if(host!=='127.0.0.1:'+port && host!=='localhost:'+port) return respond(res,403,{error:'Localhost only.'});
    const url=new URL(req.url,origin);
    if(req.method==='GET' && assets.has(url.pathname)){
      const name=assets.get(url.pathname);
      return respond(res,200,await readFile(path.join(root,'public',name)),mime[path.extname(name)]);
    }
    if(req.method==='GET' && url.pathname==='/api/status') return respond(res,200,{openai:!!env.OPENAI_API_KEY,eleven:!!env.ELEVENLABS_API_KEY&&!!env.ELEVENLABS_AGENT_ID,model:env.OPENAI_REALTIME_MODEL||'gpt-realtime-2.1'});
    if(req.method!=='POST') return respond(res,404,{error:'Not found'});
    // Local browser only; never expose a general-purpose credential proxy.
    if(![origin,'http://localhost:'+port].includes(req.headers.origin)||!req.headers['content-type']?.startsWith('application/json')) return respond(res,403,{error:'Open this app from its localhost URL.'});
    if(url.pathname==='/api/openai'){
      if(!env.OPENAI_API_KEY) return respond(res,400,{error:'Set OPENAI_API_KEY in .env and restart.'});
      const b=await body(req);
      if(typeof b.sdp!=='string'||!b.sdp.startsWith('v=0'))return respond(res,400,{error:'Invalid WebRTC offer.'});
      const model=models.has(b.model)?b.model:'gpt-realtime-2.1';
      const voice=voices.has(b.voice)?b.voice:'marin';
      const silence=[200,350,600].includes(b.silence)?b.silence:350;
      const session={type:'realtime',model,instructions:typeof b.prompt==='string'&&b.prompt.trim()?b.prompt.trim().slice(0,6000):defaultPrompt,
        audio:{input:{transcription:{model:'gpt-4o-mini-transcribe'},turn_detection:{type:'server_vad',threshold:0.5,prefix_padding_ms:300,silence_duration_ms:silence,create_response:true,interrupt_response:true}},output:{voice}}};
      const fd=new FormData();fd.set('sdp',b.sdp);fd.set('session',JSON.stringify(session));
      const r=await fetch('https://api.openai.com/v1/realtime/calls',{method:'POST',headers:{Authorization:'Bearer '+env.OPENAI_API_KEY,'OpenAI-Safety-Identifier':createHash('sha256').update('reachy-voice-lab-local').digest('hex')},body:fd,signal:AbortSignal.timeout(30000)});
      if(!r.ok)return respond(res,r.status,{error:safeError(r.status)});
      return respond(res,200,{sdp:await r.text()});
    }
    if(url.pathname==='/api/eleven'){
      if(!env.ELEVENLABS_API_KEY||!env.ELEVENLABS_AGENT_ID)return respond(res,400,{error:'Set ELEVENLABS_API_KEY and ELEVENLABS_AGENT_ID in .env and restart.'});
      await body(req);
      const r=await fetch('https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id='+encodeURIComponent(env.ELEVENLABS_AGENT_ID),{headers:{'xi-api-key':env.ELEVENLABS_API_KEY},signal:AbortSignal.timeout(20000)});
      if(!r.ok)return respond(res,r.status,{error:safeError(r.status)});
      const d=await r.json();const ws=new URL(d.signed_url);
      if(ws.protocol!=='wss:'||ws.hostname!=='api.elevenlabs.io')throw new Error('Unexpected signed URL');
      return respond(res,200,{signed_url:d.signed_url});
    }
    respond(res,404,{error:'Not found'});
  }catch(e){console.error('Request failed:',e.name);if(!res.headersSent)respond(res,500,{error:'Local server or network error. Check the terminal and internet connection.'});else res.end();}
});
server.listen(port,'127.0.0.1',()=>console.log('Reachy Voice Lab ready: '+origin+'\nCtrl+C stops the server. Microphone audio goes directly to the selected provider only when a live session starts.'));
