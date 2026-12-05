const frameSamples = 3200;

class HaruAudioProcessor extends globalThis.AudioWorkletProcessor {
  input = new Float32Array(frameSamples);
  inputOffset = 0;
  queue = [];
  outputOffset = 0;

  constructor() {
    super();
    this.port.onmessage = ({ data }) => {
      this.queue.push(new Float32Array(data));
      if (this.queue.length > 3) {
        this.queue.shift();
        this.outputOffset = 0;
      }
    };
  }

  process(inputs, outputs) {
    const input = inputs[0]?.[0];
    const output = outputs[0][0];
    for (let i = 0; i < output.length; i++) {
      this.input[this.inputOffset++] = input?.[i] ?? 0;
      if (this.inputOffset === frameSamples) {
        this.port.postMessage(this.input.buffer, [this.input.buffer]);
        this.input = new Float32Array(frameSamples);
        this.inputOffset = 0;
      }
      const frame = this.queue[0];
      if (frame) {
        output[i] = frame[this.outputOffset++];
        if (this.outputOffset === frame.length) {
          this.queue.shift();
          this.outputOffset = 0;
        }
      }
    }
    return true;
  }
}

globalThis.registerProcessor("haru-audio", HaruAudioProcessor);
