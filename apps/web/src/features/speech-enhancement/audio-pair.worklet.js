class AudioPairProcessor extends AudioWorkletProcessor {
  constructor({ processorOptions: { maxSeconds } }) {
    super();
    this.remaining = Math.round(sampleRate * maxSeconds);
    this.offset = 0;
    this.original = new Float32Array(2048);
    this.enhanced = new Float32Array(2048);
    this.port.onmessage = () => this.finish();
  }

  send() {
    if (!this.offset) return;
    const original = this.original.subarray(0, this.offset);
    const enhanced = this.enhanced.subarray(0, this.offset);
    this.port.postMessage({ type: "audio", original, enhanced }, [
      original.buffer,
      enhanced.buffer,
    ]);
    this.offset = 0;
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    this.send();
    this.port.postMessage({ type: "done" });
  }

  process(inputs, outputs) {
    if (this.finished) return false;
    const original = inputs[0]?.[0];
    const enhanced = inputs[1]?.[0];
    const frames = Math.min(outputs[0][0].length, this.remaining);
    for (let frame = 0; frame < frames; frame++) {
      this.original[this.offset] = original?.[frame] ?? 0;
      this.enhanced[this.offset] = enhanced?.[frame] ?? 0;
      this.offset++;
      if (this.offset === this.original.length) {
        this.send();
        this.original = new Float32Array(2048);
        this.enhanced = new Float32Array(2048);
      }
    }
    this.remaining -= frames;
    if (!this.remaining) this.finish();
    return !this.finished;
  }
}

registerProcessor("studio-audio-pair", AudioPairProcessor);
