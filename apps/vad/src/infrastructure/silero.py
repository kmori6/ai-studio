import numpy as np
import onnxruntime as ort
from numpy.typing import NDArray

from domain.voice import FRAME_SAMPLES, SAMPLE_RATE

CONTEXT_SAMPLES = 64


def load_session(path: str) -> ort.InferenceSession:
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    options.inter_op_num_threads = 1
    return ort.InferenceSession(
        path, sess_options=options, providers=["CPUExecutionProvider"]
    )


class SpeechScorer:
    def __init__(self, session: ort.InferenceSession):
        self.session = session
        self.state = np.zeros((2, 1, 128), dtype=np.float32)
        self.context = np.zeros((1, CONTEXT_SAMPLES), dtype=np.float32)
        self.rate = np.array(SAMPLE_RATE, dtype=np.int64)

    def score(self, samples: NDArray[np.float32]) -> float:
        frame = np.zeros((1, CONTEXT_SAMPLES + FRAME_SAMPLES), dtype=np.float32)
        frame[:, :CONTEXT_SAMPLES] = self.context
        frame[:, CONTEXT_SAMPLES : CONTEXT_SAMPLES + len(samples)] = samples
        probability, self.state = self.session.run(
            None, {"input": frame, "state": self.state, "sr": self.rate}
        )
        self.context = frame[:, -CONTEXT_SAMPLES:]
        return float(probability.item())
