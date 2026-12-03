// Capture mic frames without blocking the audio rendering thread.
class Capture extends AudioWorkletProcessor {
  process(inputs) {
    const ch=inputs[0]?.[0];
    if(ch?.length)this.port.postMessage(ch.slice());
    return true;
  }
}
registerProcessor('reachy-capture',Capture);
