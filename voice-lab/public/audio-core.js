// Streaming average resampler. Preserves phase across input blocks.
export class PcmEncoder {
  constructor(inputRate, outputRate, packetMs=40) {
    if(inputRate<outputRate || outputRate<8000)throw new Error('Unsupported capture sample rate');
    this.ratio=inputRate/outputRate; this.phase=0; this.sum=0;this.count=0;
    this.packetSize=Math.round(outputRate*packetMs/1000);this.packet=new Int16Array(this.packetSize);this.pos=0;
  }
  push(floats,send) {
    for(const sample of floats){
      this.sum+=sample;this.count++;this.phase+=1;
      if(this.phase+1e-9>=this.ratio){
        this.phase-=this.ratio;
        const v=Math.max(-1,Math.min(1,this.sum/this.count));this.sum=0;this.count=0;
        this.packet[this.pos++]=Math.round(v*(v<0?32768:32767));
        if(this.pos===this.packetSize){
          const bytes=new Uint8Array(this.packetSize*2),dv=new DataView(bytes.buffer);
          for(let j=0;j<this.packetSize;j++)dv.setInt16(j*2,this.packet[j],true);
          send(bytes);this.pos=0;
        }
      }
    }
  }
}
export function pcmRate(format) {
  const m=/^pcm_(\d+)$/.exec(format||'');
  const n=m?Number(m[1]):0;
  if(![8000,16000,22050,24000,32000,44100,48000].includes(n))throw new Error('Unsupported audio format: '+String(format));
  return n;
}
export function decodePcm(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const data=new Float32Array(Math.floor(bytes.byteLength/2));
  for(let i=0;i<data.length;i++)data[i]=view.getInt16(i*2,true)/32768;
  return data;
}
export function stats(values){
  if(!values.length)return {median:null,p90:null};
  const a=[...values].sort((x,y)=>x-y),n=a.length;
  return {median:n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2,p90:a[Math.max(0,Math.ceil(n*.9)-1)]};
}
