"""Lays finished frames out as the app's screen, to watch a draft before anything is built in.

    python art/reveal/preview.py draft.json draft.mp4

It imitates the reveal's screen (DESIGN.md): the film in the middle, a small quiet map melting into
black at the top, and the plan's words on plain dark ground at the bottom. The map here is a
stand-in drawn from public-domain coastlines, because Mapbox only runs on an iPhone."""

import argparse
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, str(Path(__file__).parent))
import finish  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
BG, BLACK, LAND, SEA = (11, 12, 14), (0, 0, 0), (27, 30, 34), (9, 10, 12)
INK, INK2, INK3, TIDE = (236, 230, 216), (188, 195, 204), (149, 159, 172), (143, 180, 200)
SCREEN = (390, 844)
FILM_TOP, MAP_FOOT, WORDS_TOP = 96, 214, 664


def font(kind: str, size: float, scale: float) -> ImageFont.FreeTypeFont:
    if kind == "serif":
        face = ImageFont.truetype(str(REPO / "assets/fonts/newsreader.ttf"), round(size * scale))
        try:
            face.set_variation_by_axes([min(size, 72), 400])
        except Exception:
            pass
        return face
    if kind == "mono":
        return ImageFont.truetype(str(REPO / "assets/fonts/b612-mono.ttf"), round(size * scale))
    # The app uses the iPhone's own typeface. Inter stands in for it here, as it does in the screen PDFs.
    for path in ("/usr/share/fonts/opentype/inter/Inter-Regular.otf", "/System/Library/Fonts/SFNS.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"):
        if Path(path).exists():
            return ImageFont.truetype(path, round(size * scale))
    return ImageFont.load_default()


def _ease(t: float) -> float:
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


class Map:
    """One leg's line on a dark map, with a dot that moves along it."""

    def __init__(self, line, land_file, scale):
        self.scale = scale
        self.size = (round(SCREEN[0] * scale), round(MAP_FOOT * scale))
        lons, lats = [p[1] for p in line], [p[0] for p in line]
        mid_lat = (min(lats) + max(lats)) / 2
        squeeze = math.cos(math.radians(mid_lat))
        width, height = max(1e-4, (max(lons) - min(lons)) * squeeze), max(1e-4, max(lats) - min(lats))
        # Fit the line into the clear part of the map: below the status bar and above the fade.
        box = (60 * scale, 62 * scale, (SCREEN[0] - 60) * scale, (MAP_FOOT - 62) * scale)
        zoom = min((box[2] - box[0]) / width, (box[3] - box[1]) / height)
        cx, cy = (min(lons) + max(lons)) / 2, mid_lat
        self.at = lambda lat, lon: ((box[0] + box[2]) / 2 + (lon - cx) * squeeze * zoom, (box[1] + box[3]) / 2 - (lat - cy) * zoom)
        self.line = [self.at(lat, lon) for lat, lon in line]
        base = Image.new("RGB", self.size, SEA)
        draw = ImageDraw.Draw(base)
        if land_file and Path(land_file).exists():
            span = max(width / squeeze, height) * 3 + 0.5
            for feature in json.loads(Path(land_file).read_text())["features"]:
                geometry = feature["geometry"]
                polygons = geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]
                for polygon in polygons:
                    ring = polygon[0]
                    if not any(abs(lon - cx) < span and abs(lat - cy) < span for lon, lat in ring[:: max(1, len(ring) // 400)]):
                        continue
                    near = [self.at(lat, lon) for lon, lat in ring]
                    draw.polygon(near, fill=LAND)
        else:
            draw.rectangle((0, 0, *self.size), fill=LAND)
        self.base = base.filter(ImageFilter.GaussianBlur(0.7 * scale))
        lengths = [math.dist(a, b) for a, b in zip(self.line, self.line[1:])]
        self.lengths, self.total = lengths, sum(lengths) or 1.0

    def point(self, share):
        left = share * self.total
        for (a, b), length in zip(zip(self.line, self.line[1:]), self.lengths):
            if left <= length:
                t = left / max(length, 1e-9)
                return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
            left -= length
        return self.line[-1]

    def picture(self, share):
        s = self.scale
        image = self.base.copy()
        draw = ImageDraw.Draw(image)
        draw.line(self.line, fill=(70, 72, 74), width=round(1.5 * s), joint="curve")
        done = [p for i, p in enumerate(self.line) if sum(self.lengths[:i]) <= share * self.total] + [self.point(share)]
        if len(done) > 1:
            draw.line(done, fill=INK, width=round(1.5 * s), joint="curve")
        for end in (self.line[0], self.line[-1]):
            draw.ellipse((end[0] - 2.5 * s, end[1] - 2.5 * s, end[0] + 2.5 * s, end[1] + 2.5 * s), outline=INK, width=round(1 * s), fill=SEA)
        x, y = self.point(share)
        draw.ellipse((x - 3.5 * s, y - 3.5 * s, x + 3.5 * s, y + 3.5 * s), fill=TIDE)
        small = font("sans", 9, s)
        # Where Mapbox's own logo and credit sit on a real map.
        draw.text((20 * s, (MAP_FOOT - 76) * s), "mapbox", font=font("sans", 11, s), fill=(150, 156, 164))
        credit = "© Mapbox © OpenStreetMap"
        draw.text(((SCREEN[0] - 20) * s - draw.textlength(credit, font=small), (MAP_FOOT - 74) * s), credit, font=small, fill=(150, 156, 164))
        return np.asarray(image).astype(np.float32) / 255.0


def words_layer(words, scale):
    """The plan's facts, set straight on the dark ground. Returns colour and coverage."""
    image = Image.new("RGBA", (round(SCREEN[0] * scale), round(SCREEN[1] * scale)), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    s, left, column = scale, 20 * scale, 72 * scale
    y = WORDS_TOP * s
    for row in words:
        if row["kind"] == "place":
            serif, mono = font("serif", 28, s), font("mono", 13, s)
            # The time sits on the place's own baseline, as in a timetable.
            draw.text((left, y + 12.5 * s), row["time"], font=mono, fill=INK2)
            draw.text((column, y), row["name"], font=serif, fill=INK)
            y += 35 * s
        elif row["kind"] == "line":
            draw.text((column, y + 2 * s), row["text"], font=font("sans", 15, s), fill=INK2)
            y += 31 * s
        elif row["kind"] == "facts":
            sans = font("sans", 13, s)
            x = column
            for part in row["parts"]:
                draw.text((x, y + 5 * s), part, font=sans, fill=INK3)
                x += draw.textlength(part, font=sans) + 18 * s
            y += 24 * s
    array = np.asarray(image).astype(np.float32) / 255.0
    return array[:, :, :3], array[:, :, 3:4]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("film", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--scale", type=float, default=2.0)
    parser.add_argument("--land", type=Path, default=None)
    parser.add_argument("--stills", type=Path, default=None, help="also save every 15th frame here, to look at")
    args = parser.parse_args()
    film = json.loads(args.film.read_text())
    s = args.scale
    width, height = round(SCREEN[0] * s) // 2 * 2, round(SCREEN[1] * s) // 2 * 2
    rows = np.arange(height, dtype=np.float32)[:, None, None] / s

    def frames():
        count = 0
        for index, part in enumerate(film["parts"]):
            paths = finish.frames_of(Path(part["frames"]), part.get("first"), part.get("last"))
            the_map = Map(part["line"], args.land, s)
            colour, cover = words_layer(part["words"], s)
            for i, clip in enumerate(finish.finished(paths, opens=True, closes=True)):
                screen = np.zeros((height, width, 3), np.float32) + np.array(BG, np.float32) / 255.0
                picture = Image.fromarray((np.clip(clip, 0, 1) * 255).astype(np.uint8))
                tall = round(width * picture.height / picture.width)
                picture = np.asarray(picture.resize((width, tall), Image.LANCZOS)).astype(np.float32) / 255.0
                top = round(FILM_TOP * s)
                room = min(tall, height - top)
                # The film rises out of black at the top and sinks into it under the words.
                rise = np.clip((rows[top : top + room] - FILM_TOP) / 86.0, 0, 1)
                fall = np.clip((WORDS_TOP - 6 - rows[top : top + room]) / 84.0, 0, 1)
                veil = (rise * rise * (3 - 2 * rise)) * (fall * fall * (3 - 2 * fall))
                screen[top : top + room] = screen[top : top + room] * (1 - veil) + picture[:room] * veil
                # The map lies over the film's sky and melts into it: full at the top, gone by its foot.
                progress = _ease(i / max(1, len(paths) - 1))
                chart = the_map.picture(progress)
                fade = np.clip((MAP_FOOT - 8 - rows[: chart.shape[0]]) / 96.0, 0, 1)
                fade = fade * fade * (3 - 2 * fade) * 0.92
                screen[: chart.shape[0]] = screen[: chart.shape[0]] * (1 - fade) + chart * fade
                # Words change inside the pass, never in the middle of a shot.
                show = _ease((i - finish.CLEAR + 3) / 9.0) * _ease((len(paths) - 1 - i - 2) / (finish.SETTLE - 2))
                screen = screen * (1 - cover * show) + colour * cover * show
                count += 1
                if args.stills and count % 15 == 1:
                    args.stills.mkdir(parents=True, exist_ok=True)
                    Image.fromarray((np.clip(screen, 0, 1) * 255).astype(np.uint8)).save(args.stills / f"draft_{count:04d}.jpg", quality=90)
                yield screen

    finish.encode(frames(), args.out, width, height, quality=20, codec="h264")
    print(f"{args.out}: {args.out.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
