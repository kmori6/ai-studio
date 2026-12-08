"""Generate the Decision demo audio and image using the standard library."""

import math
import random
import struct
import wave
import zlib
from pathlib import Path

OUTPUT = Path(__file__).resolve().parents[2] / "web/public/decision"


def write_workshop_audio(path: Path) -> None:
    sample_rate = 16_000
    samples = [0.0] * (5 * sample_rate)
    texture = random.Random(47)
    strikes = [(0.62, 0.82), (1.58, 1.0), (2.74, 0.88), (3.92, 0.95)]
    for onset, strength in strikes:
        start = round(onset * sample_rate)
        for offset in range(round(0.28 * sample_rate)):
            age = offset / sample_rate
            strike = texture.uniform(-0.19, 0.19) * math.exp(-age * 150)
            body = 0.52 * math.sin(math.tau * 235 * age) * math.exp(-age * 24)
            edge = 0.24 * math.sin(math.tau * 692 * age) * math.exp(-age * 45)
            attack = min(age * 1200, 1.0)
            samples[start + offset] += strength * attack * (strike + body + edge)

    frames = [round(sample * 32_767) for sample in samples]
    with wave.open(str(path), "wb") as output:
        output.setparams((1, 2, sample_rate, 0, "NONE", "not compressed"))
        output.writeframes(struct.pack(f"<{len(frames)}h", *frames))


def png_chunk(kind: bytes, data: bytes) -> bytes:
    return (
        struct.pack(">I", len(data))
        + kind
        + data
        + struct.pack(">I", zlib.crc32(kind + data))
    )


def write_marker_board(path: Path) -> None:
    width, height = 512, 320
    rows = bytearray()
    for y in range(height):
        rows.append(0)
        for x in range(width):
            color = (249, 246, 236)
            if x % 24 == 12 and y % 24 == 12:
                color = (222, 218, 205)

            # An amber triangle, two green diamonds, and a violet circle.
            if 44 <= y <= 148 and abs(x - 90) * 54 <= (y - 44) * 29:
                color = (237, 146, 23)
            if abs(x - 239) + abs(y - 101) <= 46 or abs(x - 384) + abs(y - 220) <= 57:
                color = (23, 155, 105)
            if (x - 230) ** 2 + (y - 234) ** 2 <= 34**2:
                color = (125, 83, 180)
            rows.extend(color)

    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    image = b"\x89PNG\r\n\x1a\n"
    image += png_chunk(b"IHDR", header)
    image += png_chunk(b"IDAT", zlib.compress(rows, level=9))
    image += png_chunk(b"IEND", b"")
    path.write_bytes(image)


def main() -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    write_workshop_audio(OUTPUT / "workshop-taps.wav")
    write_marker_board(OUTPUT / "marker-board.png")


if __name__ == "__main__":
    main()
