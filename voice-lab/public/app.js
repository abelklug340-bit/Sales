import {PcmEncoder,pcmRate,decodePcm,stats} from './audio-core.js';
const $=id=>document.getElementById(id);
const radio=()=>document.querySelector('input[name=provider]:checked').value;
let current=null, readiness={}, samples=[];
const providerName=p=>({openai:'OpenAI',eleven:'ElevenLabs',mic:'Microphone'})[p];
const text=(id,v)=>{$(id).textContent=v};
function notice(v='') { $('notice').hidden=!v;text('notice',v); }
function configure(){
  $('openaiFields').hidden=radio()!=='openai';
  $('elevenHint').hidden=radio()!=='eleven';
  text('thresholdLabel',Number($('threshold').value).toFixed(3));
  if(!current) text('hint',radio()==='mic'?'Test your microphone locally. No audio leaves this computer.':'Choose a provider and start a conversation.');
  $('start').textContent=radio()==='mic'?'Test microphone':'Start conversation';
  renderMetrics();
}
function lock(on){
  document.querySelectorAll('input[name=provider],#model,#voice,#silence,#prompt').forEach(e=>e.disabled=on);
  $('start').disabled=on;$('stop').disabled=!on;
}
function status(s,label,hint){
  $('status').classList.toggle('live',s==='live');
  $('status').replaceChildren(document.createElement('i'),document.createTextNode(' '+label));
  if(hint)text('hint',hint);
}
function motion(s,state){
  if(s.state===state)return;s.state=state;$('portrait').dataset.state=state;
  text('stateLabel',({idle:'Ready to talk',listening:'Listening',thinking:'Thinking',speaking:'Speaking',connecting:'Connecting'})[state]||state);
}
function appendTranscript(role,value){
  if(!value)return;const container=$('transcript');
  if(container.querySelector('.muted'))container.replaceChildren();
  const p=document.createElement('p'),b=document.createElement('b');b.textContent=role;p.append(b,document.createTextNode(value));container.append(p);container.scrollTop=container.scrollHeight;
}
function renderMetrics(){
  const format=n=>n===null||n===undefined?'—':(n/1000).toFixed(2)+' s';
  for(const [p,id] of [['openai','openai'],['eleven','eleven']]){
    const nums=samples.filter(s=>s.provider===p).map(s=>s.ms);
    text(id+'Median',format(stats(nums).median));text(id+'Count',nums.length+' sample'+(nums.length===1?'':'s'));
  }
  text('last',format(samples.at(-1)?.ms));text('p90',format(stats(samples.filter(s=>s.provider===radio()).map(s=>s.ms)).p90));
  const body=$('results');body.replaceChildren();
  if(!samples.length){const row=body.insertRow();const cell=row.insertCell();cell.colSpan=4;cell.textContent='No measured turns yet. Ask a short question to begin.';}
  else for(const s of [...samples].reverse()){
    const row=body.insertRow();for(const v of [providerName(s.provider),s.turn,format(s.ms),s.config])row.insertCell().textContent=v;
  }
  $('export').disabled=!samples.length;
}
function record(s,ms){
  if(!Number.isFinite(ms)||ms<0||ms>30000||s.provider==='mic')return;
  const turn=samples.filter(x=>x.provider===s.provider).length+1;
  samples.push({provider:s.provider,turn,ms:Math.round(ms),config:s.config,date:new Date().toISOString()});
  renderMetrics();
}
function rms(a,b){
  a.getFloatTimeDomainData(b);let sum=0;for(const x of b)sum+=x*x;return Math.sqrt(sum/b.length);
}
function monitor(s){
  if(current!==s)return;
  const now=performance.now();
  const mic=rms(s.micMeter,s.micBuf),out=rms(s.outMeter,s.outBuf);
  $('mic').value=Math.min(1,mic*12);$('out').value=Math.min(1,out*12);
  const heard=mic>Number($('threshold').value),playing=out>.009;
  // Eligible turn starts only once connected and not during the AI's own reply.
  if(heard){
    if(!s.voiceStart){s.voiceStart=now;s.eligible=s.connected&&!playing&&!s.wasPlaying&&now-s.lastPlayback>220;s.pending=null;}
    if(playing)s.eligible=false;
    s.lastVoice=now;
  }else if(s.voiceStart&&now-s.lastVoice>=135){
    if(s.eligible&&s.provider!=='mic'&&s.lastVoice-s.voiceStart>=160)s.pending={end:s.lastVoice}; // mic check has no AI, so never show "Thinking"
    s.voiceStart=0;s.eligible=false;
  }
  if(playing){
    if(!s.wasPlaying&&s.pending&&!s.voiceStart){
      record(s,now-s.pending.end);s.pending=null;
    }
    s.lastPlayback=now;
  }
  if(s.pending&&now-s.pending.end>30000)s.pending=null;
  s.wasPlaying=playing;
  if(s.connected)motion(s,playing||now-s.lastPlayback<100?'speaking':heard||s.voiceStart?'listening':s.pending?'thinking':'idle');
  const seconds=Math.floor((now-s.started)/1000);
  text('duration',String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0'));
  s.frame=requestAnimationFrame(()=>monitor(s));
}
function clearPlayback(s){for(const src of s.sources){try{src.stop();}catch{}}s.sources.clear();s.nextAudio=s.ctx.currentTime;}
function cleanup(s){
  if(!s)return;
  s.abort.abort();cancelAnimationFrame(s.frame);clearTimeout(s.timeout);clearTimeout(s.limit);
  if(s.ws){s.ws.onclose=null;s.ws.onerror=null;s.ws.close();}
  if(s.pc){s.pc.onconnectionstatechange=null;s.pc.close();}
  s.stream?.getTracks().forEach(t=>t.stop());
  if(s.ctx){clearPlayback(s);s.ctx.close().catch(()=>{});}
}
function end(message=''){
  const s=current;current=null;cleanup(s);lock(false);
  $('portrait').dataset.state='idle';text('stateLabel','Ready to talk');status('idle','Ready');
  $('mic').value=0;$('out').value=0;text('duration','00:00');configure();notice(message);
}
function check(s){if(current!==s)throw new Error('Session ended');}
async function request(s,route,data){
  const r=await fetch(route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:s.abort.signal});
  const result=await r.json();if(!r.ok)throw new Error(result.error||'Request failed');check(s);return result;
}
function connected(s){
  if(current!==s)return;s.connected=true;clearTimeout(s.timeout);
  status('live',s.provider==='mic'?'Local microphone test':providerName(s.provider)+' connected',
    s.provider==='mic'?'Speak and watch the microphone meter. Nothing is transmitted.':'Go ahead, talk naturally. Use End session when you are done.');
  motion(s,'idle');s.limit=setTimeout(()=>{if(current===s)end('Session ended after 10 minutes to limit cost. Start again if needed.');},600000);
}
async function startOpenAI(s){
  s.pc=new RTCPeerConnection();
  s.pc.ontrack=e=>{
    if(current!==s)return;
    const stream=e.streams[0]||new MediaStream([e.track]);
    s.remote=s.ctx.createMediaStreamSource(stream);
    s.remote.connect(s.outMeter); // Analyser -> speakers; shared meter sees both providers.
  };
  s.pc.addTrack(s.stream.getAudioTracks()[0],s.stream);
  s.channel=s.pc.createDataChannel('oai-events');
  s.channel.onopen=()=>{if(current===s)connected(s);};
  s.channel.onmessage=e=>{
    if(current!==s)return;let d;try{d=JSON.parse(e.data);}catch{return;}
    if(d.type==='conversation.item.input_audio_transcription.completed')appendTranscript('You',d.transcript);
    if(d.type==='response.output_audio_transcript.done'||d.type==='response.audio_transcript.done')appendTranscript('AI',d.transcript);
    if(d.type==='error')notice(d.error?.message||'OpenAI reported a session error.');
  };
  s.channel.onclose=()=>{if(current===s)end('OpenAI session closed.');};
  s.pc.onconnectionstatechange=()=>{
    if(current===s&&['failed','closed'].includes(s.pc.connectionState))end('OpenAI connection ended. Try again.');
  };
  await s.pc.setLocalDescription(await s.pc.createOffer());check(s);
  const result=await request(s,'/api/openai',{sdp:s.pc.localDescription.sdp,model:s.model,voice:s.voice,silence:s.silence,prompt:s.prompt});
  check(s);await s.pc.setRemoteDescription({type:'answer',sdp:result.sdp});
}
function encode64(bytes){let str='';for(const b of bytes)str+=String.fromCharCode(b);return btoa(str);}
function playAudio(s,b64){
  if(!b64)return;
  const raw=atob(b64),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)),floats=decodePcm(bytes);
  if(!floats.length)return;
  const buffer=s.ctx.createBuffer(1,floats.length,s.outputRate);buffer.copyToChannel(floats,0);
  const src=s.ctx.createBufferSource();src.buffer=buffer;src.connect(s.outMeter);
  s.sources.add(src);src.onended=()=>{s.sources.delete(src);try{src.disconnect();}catch{}};
  s.nextAudio=Math.max(s.ctx.currentTime+.025,s.nextAudio||0);
  src.start(s.nextAudio);s.nextAudio+=buffer.duration;
}
async function startEleven(s){
  await s.ctx.audioWorklet.addModule('/capture.js');check(s);
  s.capture=new AudioWorkletNode(s.ctx,'reachy-capture');
  s.capture.port.onmessage=e=>{
    if(current!==s||!s.encoder||s.ws?.readyState!==WebSocket.OPEN)return;
    s.encoder.push(e.data,bytes=>{
      if(s.ws.readyState!==WebSocket.OPEN)return;
      if(s.ws.bufferedAmount>1000000){end('Audio network buffer filled. Check connection and retry.');return;}
      s.ws.send(JSON.stringify({user_audio_chunk:encode64(bytes)}));
    });
  };
  s.micSource.connect(s.capture);const silent=s.ctx.createGain();silent.gain.value=0;s.capture.connect(silent).connect(s.ctx.destination);
  const result=await request(s,'/api/eleven',{});check(s);
  s.ws=new WebSocket(result.signed_url);
  const send=d=>{if(s.ws.readyState===WebSocket.OPEN)s.ws.send(JSON.stringify(d));};
  s.ws.onopen=()=>send({type:'conversation_initiation_client_data'});
  s.ws.onmessage=e=>{
    if(current!==s)return;
    try{
      const d=JSON.parse(e.data);
      switch(d.type){
        case 'conversation_initiation_metadata':{
          const meta=d.conversation_initiation_metadata_event||{};
          const inputRate=pcmRate(meta.user_input_audio_format||'pcm_16000');
          s.outputRate=pcmRate(meta.agent_output_audio_format||'pcm_16000');
          s.encoder=new PcmEncoder(s.ctx.sampleRate,inputRate);connected(s);break;
        }
        case 'ping':send({type:'pong',event_id:d.ping_event.event_id});break;
        case 'audio':playAudio(s,d.audio_event?.audio_base_64);break;
        case 'interruption':clearPlayback(s);break;
        case 'user_transcript':appendTranscript('You',d.user_transcription_event?.user_transcript);break;
        case 'agent_response':appendTranscript('AI',d.agent_response_event?.agent_response);break;
        case 'agent_response_correction':appendTranscript('AI (correction)',d.agent_response_correction_event?.corrected_agent_response);break;
        case 'error':notice('ElevenLabs reported a session error. Check agent configuration.');break;
      }
    }catch(err){end(err.message);}
  };
  s.ws.onerror=()=>{if(current===s)end('ElevenLabs connection failed. Check your internet and agent settings.');};
  s.ws.onclose=e=>{if(current===s)end('ElevenLabs session closed ('+e.code+'). Check the agent configuration if it ended unexpectedly.');};
}
async function start(){
  if(current)return;notice();
  const provider=radio();
  if(provider!=='mic'&&!readiness[provider]){
    notice(provider==='openai'?'Add your OpenAI API key to the local .env file, then restart the app.':'Add your ElevenLabs API key and private agent ID to .env, then restart the app.');return;
  }
  if(!navigator.mediaDevices?.getUserMedia){notice('Microphone access requires localhost in a supported browser. Open the URL from the launcher.');return;}
  const s={provider,model:$('model').value,voice:$('voice').value,silence:Number($('silence').value),prompt:$('prompt').value,
    started:performance.now(),lastPlayback:-Infinity,lastVoice:0,voiceStart:0,wasPlaying:false,sources:new Set(),connected:false,abort:new AbortController(),outputRate:16000};
  s.config=provider==='openai'?s.model+' / '+s.voice+' / '+s.silence+' ms VAD':provider==='eleven'?'Configured ElevenLabs agent':'Local';
  current=s;lock(true);motion(s,'connecting');status('idle','Connecting','Waiting for microphone and provider...');
  try{
    s.ctx=new AudioContext();await s.ctx.resume();check(s);
    s.stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
    if(current!==s){s.stream.getTracks().forEach(t=>t.stop());return;}
    s.micSource=s.ctx.createMediaStreamSource(s.stream);
    s.micMeter=s.ctx.createAnalyser();s.outMeter=s.ctx.createAnalyser();
    s.micMeter.fftSize=512;s.outMeter.fftSize=512;
    s.micBuf=new Float32Array(512);s.outBuf=new Float32Array(512);
    s.micSource.connect(s.micMeter);s.outMeter.connect(s.ctx.destination);
    s.frame=requestAnimationFrame(()=>monitor(s));
    s.timeout=setTimeout(()=>{if(current===s&&!s.connected)end('Connection timed out. Check your credentials and internet.');},40000);
    if(provider==='mic')connected(s);else if(provider==='openai')await startOpenAI(s);else await startEleven(s);
  }catch(err){if(current===s)end(err.name==='NotAllowedError'?'Microphone permission denied. Allow the microphone in your browser and retry.':err.message);}
}
$('start').onclick=start;$('stop').onclick=()=>end();
$('threshold').oninput=()=>text('thresholdLabel',Number($('threshold').value).toFixed(3));
document.querySelectorAll('input[name=provider]').forEach(e=>e.onchange=configure);
$('clear').onclick=()=>{samples=[];renderMetrics();};
$('export').onclick=()=>{
  const q=v=>'"'+String(v).replaceAll('"','""')+'"';
  const csv=['provider,turn,latency_ms,configuration,timestamp',...samples.map(s=>[s.provider,s.turn,s.ms,s.config,s.date].map(q).join(','))].join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download='reachy-latency.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
window.addEventListener('pagehide',()=>{const s=current;current=null;cleanup(s);});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&current){current.pending=null;current.eligible=false;current.voiceStart=0;}});
configure();
fetch('/api/status').then(r=>r.json()).then(d=>{readiness=d;text('openaiSetup',d.openai?'KEY SET':'SETUP');text('elevenSetup',d.eleven?'KEY SET':'SETUP');if([...$('model').options].some(o=>o.value===d.model))$('model').value=d.model;}).catch(()=>notice('Cannot connect to local server. Restart the launcher.'));
