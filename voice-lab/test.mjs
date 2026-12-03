import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PcmEncoder,pcmRate,decodePcm,stats} from './public/audio-core.js';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
test('48kHz to 16kHz phase and packet length',()=>{
  const enc=new PcmEncoder(48000,16000);let packets=[];
  const source=new Float32Array(48000).fill(.5);
  for(let i=0;i<source.length;i+=128)enc.push(source.subarray(i,i+128),x=>packets.push(x));
  assert.equal(packets.length,25);assert.equal(packets[0].length,1280);assert.ok(Math.abs(decodePcm(packets[0])[0]-.5)<.0001);
});
test('44.1kHz resampling preserves duration',()=>{
  const enc=new PcmEncoder(44100,16000);let packets=0;
  enc.push(new Float32Array(44100),()=>packets++);assert.equal(packets,25);
});
test('audio format validation and signed PCM',()=>{
  assert.equal(pcmRate('pcm_24000'),24000);assert.throws(()=>pcmRate('ulaw_8000'));
  assert.deepEqual([...decodePcm(Uint8Array.of(0,128,0,0,255,127))],[-1,0,32767/32768]);
});
test('median and P90',()=>{assert.deepEqual(stats([]),{median:null,p90:null});assert.deepEqual(stats([100,500,200,300]),{median:250,p90:500});});
test('server serves UI, locally guards API calls, does not expose keys or .env',async()=>{
  const port=18765;const address='http://127.0.0.1:'+port;
  const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),OPENAI_API_KEY:'',ELEVENLABS_API_KEY:'',ELEVENLABS_AGENT_ID:''},stdio:['ignore','pipe','pipe']});
  try {
    await Promise.race([once(child.stdout,'data'),new Promise((_,reject)=>setTimeout(()=>reject(Error('server startup timeout')),3000))]);
    const homepage=await fetch(address);assert.equal(homepage.status,200);assert.match(await homepage.text(),/Reachy Voice Lab/);
    assert.equal((await fetch(address+'/app.js')).status,200);
    const state=await(await fetch(address+'/api/status')).json();assert.equal(state.openai,false);assert.equal(state.eleven,false);
    assert.equal((await fetch(address+'/.env')).status,404);
    assert.equal((await fetch(address+'/api/openai',{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).status,403);
    const r=await fetch(address+'/api/openai',{method:'POST',headers:{origin:address,'content-type':'application/json'},body:'{}'});assert.equal(r.status,400);assert.match((await r.json()).error,/OPENAI_API_KEY/);
  }finally{child.kill();await once(child,'exit');}
});
test('provider routes construct correct requests against mock upstream (no live calls)',async()=>{
  const port=18766,address='http://127.0.0.1:'+port;
  const mock=`globalThis.fetch=async (url,options)=>{
    if(url==='https://api.openai.com/v1/realtime/calls'){
      const config=JSON.parse(options.body.get('session'));
      if(options.headers.Authorization!=='Bearer fake-api-key'||config.model!=='gpt-realtime-2.1-mini'||config.audio.output.voice!=='cedar'||config.audio.input.turn_detection.silence_duration_ms!==200||options.body.get('sdp')!=='v=0\\r\\n')throw new Error('Wrong OpenAI request');
      return new Response('v=0 answer',{status:200});
    }
    if(url==='https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=agent_test'&&options.headers['xi-api-key']==='fake-eleven-key'){
      return Response.json({signed_url:'wss://api.elevenlabs.io/v1/convai/conversation?token=mock'});
    }
    throw new Error('Unexpected upstream');
  };`;
  const child=spawn(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(mock),'server.mjs'],{env:{...process.env,PORT:String(port),OPENAI_API_KEY:'fake-api-key',ELEVENLABS_API_KEY:'fake-eleven-key',ELEVENLABS_AGENT_ID:'agent_test'},stdio:['ignore','pipe','pipe']});
  try{
    await Promise.race([once(child.stdout,'data'),new Promise((_,rej)=>setTimeout(()=>rej(Error('server startup timeout')),3000))]);
    const send=(route,data)=>fetch(address+route,{method:'POST',headers:{origin:address,'content-type':'application/json'},body:JSON.stringify(data)});
    const oa=await send('/api/openai',{sdp:'v=0\r\n',model:'gpt-realtime-2.1-mini',voice:'cedar',silence:200});assert.equal(oa.status,200);assert.deepEqual(await oa.json(),{sdp:'v=0 answer'});
    const el=await send('/api/eleven',{});assert.equal(el.status,200);assert.match((await el.json()).signed_url,/^wss:\/\/api.elevenlabs.io\//);
  }finally{child.kill();await once(child,'exit');}
});
