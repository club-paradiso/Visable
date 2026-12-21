// Collect mono input in bounded batches. Outputs stay silent (no mic feedback).
class PCM extends AudioWorkletProcessor {
  constructor(){
    super()
    this.frames=new Float32Array(512)
    this.offset=0
    this.left=15*sampleRate
  }
  process(inputs){
    const channel=inputs[0]?.[0]
    if(!channel)return true
    for(const value of channel){
      this.frames[this.offset++]=value
      this.left--
      if(this.offset===this.frames.length || !this.left){
        const chunk=this.frames.slice(0,this.offset)
        this.port.postMessage(chunk,[chunk.buffer])
        this.offset=0
        if(!this.left)return false
      }
    }
    return true
  }
}
registerProcessor('edge-pcm',PCM)
