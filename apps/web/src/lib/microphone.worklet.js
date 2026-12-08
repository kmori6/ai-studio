class MicrophoneProcessor extends AudioWorkletProcessor {
  constructor({ processorOptions }) {
    super();
    this.channels = processorOptions.channels;
    this.chunk = new ArrayBuffer(
      Math.round(sampleRate * 0.08) * this.channels * 2,
    );
    this.view = new DataView(this.chunk);
    this.offset = 0;
    this.stopped = false;
    this.port.onmessage = () => {
      this.stopped = true;
      this.flush();
      this.port.postMessage("finished");
    };
  }

  flush() {
    if (this.offset === 0) return;
    const bytes = this.chunk.slice(0, this.offset);
    this.port.postMessage(bytes, [bytes]);
    this.offset = 0;
  }

  process(inputs) {
    const channels = inputs[0];
    if (!channels?.[0] || this.stopped) return true;
    for (let i = 0; i < channels[0].length; i++) {
      for (let channel = 0; channel < this.channels; channel++) {
        const sample = channels[channel]?.[i] ?? 0;
        this.view.setInt16(
          this.offset,
          Math.max(-1, Math.min(1, sample)) * 32767,
          true,
        );
        this.offset += 2;
      }
      if (this.offset === this.chunk.byteLength) this.flush();
    }
    return true;
  }
}

registerProcessor("studio-microphone", MicrophoneProcessor);
