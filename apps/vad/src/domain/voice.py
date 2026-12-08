from dataclasses import dataclass

SAMPLE_RATE = 16_000
FRAME_SAMPLES = 512
MIN_SILENCE = SAMPLE_RATE * 100 // 1000
MIN_SPEECH = SAMPLE_RATE * 250 // 1000
PADDING = SAMPLE_RATE * 30 // 1000


@dataclass
class SpeechActivity:
    threshold: float
    start: int | None = None
    silence_start: int | None = None

    @property
    def speaking(self) -> bool:
        return self.start is not None

    def update(self, probability: float, offset: int) -> tuple[int, int] | None:
        if probability >= self.threshold:
            self.silence_start = None
            if self.start is None:
                self.start = offset
        elif self.start is not None and probability < max(0.01, self.threshold - 0.15):
            if self.silence_start is None:
                self.silence_start = offset
            if offset + FRAME_SAMPLES - self.silence_start >= MIN_SILENCE:
                segment = (self.start, self.silence_start)
                self.start = None
                self.silence_start = None
                return segment
        return None


def pad_segments(segments: list[tuple[int, int]], length: int) -> list[tuple[int, int]]:
    padded: list[tuple[int, int]] = []
    for start, end in segments:
        if end - start < MIN_SPEECH:
            continue
        start, end = max(0, start - PADDING), min(length, end + PADDING)
        if padded and start <= padded[-1][1]:
            padded[-1] = (padded[-1][0], end)
        else:
            padded.append((start, end))
    return padded
