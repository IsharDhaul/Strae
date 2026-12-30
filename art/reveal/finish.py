"""Turns rendered frames into a finished clip for the app.

    python art/reveal/finish.py out/train assets/reveal/train.mp4

Every clip opens and closes on the same picture, "the pass": near-black with one soft streak of
warm light. The last frames of a clip settle into it and the first frames slide out of it to the
right, so any clip can follow any other and the cut cannot be seen. Fine grain is added so the
dark has no bands, and the clip is written as 10-bit HEVC with no sound."""

import argparse
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image

FPS = 30
SETTLE = 9  # frames over which a clip becomes the pass
CLEAR = 11  # frames over which the pass slides away


def pass_plate(width: int, height: int) -> np.ndarray:
    """The picture every clip begins and ends on. Linear values from 0 to 1."""
    y = np.linspace(0.0, 1.0, height)[:, None]
    x = np.linspace(0.0, 1.0, width)[None, :]
    streak = np.exp(-(((y - 0.3) / 0.075) ** 2))
    halo = 0.22 * np.exp(-(((y - 0.3) / 0.2) ** 2))
    # A streak is never quite even along its length.
    drift = 0.9 + 0.1 * np.sin(x * 5.3 + 0.7) * np.sin(x * 1.9 + 2.0)
    light = (streak + halo) * drift
    warm = np.array([0.95, 0.74, 0.5])
    base = np.array([0.012, 0.014, 0.018])
    return np.clip(base[None, None, :] + light[:, :, None] * warm[None, None, :] * 0.62, 0.0, 1.0)


def _ease(t: float) -> float:
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def grain(picture: np.ndarray, frame: int, amount: float = 0.014) -> np.ndarray:
    """Fine film grain, strongest in the mid-tones and different on every frame."""
    rng = np.random.default_rng(1000 + frame)
    noise = rng.normal(0.0, 1.0, picture.shape[:2])[:, :, None]
    luma = picture.mean(axis=2, keepdims=True)
    return np.clip(picture + noise * amount * (0.35 + 1.3 * np.sqrt(np.clip(luma, 0, 1)) * (1 - luma)), 0.0, 1.0)


def load(path: Path) -> np.ndarray:
    picture = np.asarray(Image.open(path))
    scale = 65535.0 if picture.dtype == np.uint16 else 255.0
    return picture[:, :, :3].astype(np.float32) / scale


def frames_of(folder: Path, first: int | None, last: int | None) -> list[Path]:
    paths = sorted(folder.glob("*.png"))
    number = lambda p: int(p.stem.rsplit("_", 1)[-1])
    return [p for p in paths if (first is None or number(p) >= first) and (last is None or number(p) <= last)]


def finished(paths: list[Path], opens: bool = True, closes: bool = True):
    """Yields each frame with the pass at both ends and the grain on."""
    plate = None
    for i, path in enumerate(paths):
        picture = load(path)
        if plate is None:
            plate = pass_plate(picture.shape[1], picture.shape[0]).astype(np.float32)
        if opens and i < CLEAR:
            # The dark side slides off to the right behind a soft edge, as something passing close does.
            edge = _ease(i / CLEAR) * 1.5 - 0.25
            x = np.linspace(0.0, 1.0, picture.shape[1])[None, :, None]
            cover = np.clip((x - edge) / 0.25, 0.0, 1.0)
            cover = cover * cover * (3 - 2 * cover)
            picture = picture * (1 - cover) + plate * cover
        left = len(paths) - 1 - i
        if closes and left < SETTLE:
            mix = _ease(1 - left / SETTLE)
            picture = picture * (1 - mix) + plate * mix
        yield grain(picture, i)


def encode(frames, path: Path, width: int, height: int, fps: int = FPS, quality: int = 21, codec: str = "hevc") -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if codec == "hevc":
        video = ["-c:v", "libx265", "-preset", "slow", "-crf", str(quality), "-pix_fmt", "yuv420p10le", "-tag:v", "hvc1", "-x265-params", "log-level=error"]
    else:
        video = ["-c:v", "libx264", "-preset", "slow", "-crf", str(quality), "-pix_fmt", "yuv420p"]
    command = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb48le", "-s", f"{width}x{height}", "-r", str(fps), "-i", "-",
               *video, "-an", "-movflags", "+faststart", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", str(path)]
    process = subprocess.Popen(command, stdin=subprocess.PIPE)
    for picture in frames:
        process.stdin.write((np.clip(picture, 0, 1) * 65535.0 + 0.5).astype("<u2").tobytes())
    process.stdin.close()
    if process.wait() != 0:
        raise SystemExit("ffmpeg failed")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("frames", type=Path)
    parser.add_argument("clip", type=Path)
    parser.add_argument("--first", type=int)
    parser.add_argument("--last", type=int)
    parser.add_argument("--quality", type=int, default=21)
    args = parser.parse_args()
    paths = frames_of(args.frames, args.first, args.last)
    height, width = load(paths[0]).shape[:2]
    # Video needs even sizes.
    encode((p[: height - height % 2, : width - width % 2] for p in finished(paths)), args.clip, width - width % 2, height - height % 2, quality=args.quality)
    print(f"{args.clip}: {len(paths)} frames, {args.clip.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
