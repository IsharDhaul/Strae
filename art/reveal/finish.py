"""Turns rendered frames into a finished clip for the app.

    python art/reveal/finish.py out/train assets/reveal/train.mp4

Every clip opens and closes on the same picture, "the pass": a dark flank with one soft streak of
bone light. The last frames of a clip settle into it and the first frames slide out of it to the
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


# The pass, as colours down the frame from top (0) to bottom (1). It is modelled on what the train's
# own last frame becomes when it is smeared sideways: a band of bone window light high in the frame,
# the dark flank below it, and the faintest line of tide where the stripe runs.
PASS = [(0.00, 0.32, 0.305, 0.275), (0.04, 0.64, 0.61, 0.55), (0.12, 0.84, 0.80, 0.72), (0.20, 0.78, 0.74, 0.67), (0.26, 0.43, 0.41, 0.37),
        (0.34, 0.20, 0.19, 0.175), (0.42, 0.085, 0.085, 0.08), (0.50, 0.045, 0.052, 0.056), (0.56, 0.04, 0.075, 0.095),
        (0.60, 0.042, 0.052, 0.057), (0.80, 0.036, 0.044, 0.048), (1.00, 0.028, 0.036, 0.04)]


def pass_plate(width: int, height: int) -> np.ndarray:
    """The picture every clip begins and ends on, in the same values as a rendered frame."""
    y = np.linspace(0.0, 1.0, height)
    stops = np.array(PASS)
    column = np.stack([np.interp(y, stops[:, 0], stops[:, c]) for c in (1, 2, 3)], axis=1)
    soft = np.exp(-np.linspace(-2, 2, max(3, height // 24 * 2 + 1)) ** 2)
    soft /= soft.sum()
    pad = len(soft) // 2
    column = np.stack([np.convolve(np.pad(column[:, c], pad, mode="edge"), soft, mode="valid") for c in range(3)], axis=1)
    # Anything smeared sideways leaves fine lines along the smear. The same lines every time.
    lines = np.random.default_rng(7).normal(0.0, 1.0, height)
    lines = np.convolve(np.pad(lines, 2, mode="edge"), np.ones(5) / 5, mode="valid")
    column = column * (1.0 + 0.05 * lines[:, None])
    x = np.linspace(0.0, 1.0, width)[None, :, None]
    drift = 0.96 + 0.04 * np.sin(x * 4.1 + 0.7)
    return np.clip(column[:, None, :] * drift, 0.0, 1.0)


def _ease(t: float) -> float:
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


BLACK = np.array([11, 12, 14], np.float32) / 255.0  # the app's own black (DESIGN.md, bg)
SEA_FOG = np.array([143, 180, 200], np.float32) / 255.0  # tide, the one hint colour
BONE = np.array([236, 230, 216], np.float32) / 255.0  # ink: every lit window and lamp


def scheme(picture: np.ndarray) -> np.ndarray:
    """Holds every shot to the Black scheme: the dark settles on the app's own black, cool tones are
    drawn toward sea fog, lights come up in bone, and warm lamplight keeps its colour. One grade for
    every clip, so the train, the boat and the plane share one night."""
    weights = np.array([0.2126, 0.7152, 0.0722], np.float32)
    luma = (picture @ weights)[..., None]
    warmth = np.clip((picture[..., :1] - picture[..., 2:]) / (luma + 0.04) * 1.6, 0.0, 1.0)
    light = np.clip((luma - 0.5) / 0.4, 0.0, 1.0)
    light = light * light * (3.0 - 2.0 * light)
    fog, bone = luma * (SEA_FOG / (SEA_FOG @ weights)), luma * (BONE / (BONE @ weights))
    out = picture + (fog - picture) * 0.6 * (1.0 - warmth) * (1.0 - light) + (bone - picture) * 0.85 * light
    # Colours outside the scheme, a green or red navigation lamp and what it throws on wet steel, are kept but quietened.
    stray = np.maximum((picture[..., 1:2] - np.maximum(picture[..., :1], picture[..., 2:])) * 3.0, (picture[..., :1] - 1.35 * picture[..., 1:2]) * 2.0)
    stray = np.clip(stray / (luma + 0.04), 0.0, 1.0)
    out = out + ((out @ weights)[..., None] * (SEA_FOG / (SEA_FOG @ weights)) - out) * 0.65 * stray
    # A little more weight in the shadows, then lift the floor to the app's black so the film melts into the screen.
    out = np.clip(out, 0.0, 1.0) ** 1.18
    return BLACK + out * (1.0 - BLACK)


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
        yield grain(scheme(picture), i)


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
