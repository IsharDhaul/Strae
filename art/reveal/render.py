"""Renders frames of the reveal's films.

    python art/reveal/render.py --list art/reveal/render-list.json --out out

The list names shots and frames. A frame that is already in the output folder is skipped, so a
stopped render carries on where it left off. `--chunk 2 --of 12` renders every twelfth frame,
starting from the second, which is how the GitHub workflow shares the work between machines.
"""

import argparse
import importlib
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from reveal import common  # noqa: E402

MOST_JOBS = 12


def frames_of(text: str) -> list[int]:
    """ "1-4,10,20-40/5" as frame numbers."""
    frames: list[int] = []
    for part in str(text).split(","):
        span, _, step = part.partition("/")
        first, _, last = span.partition("-")
        frames += range(int(first), int(last or first) + 1, int(step or 1))
    return frames


def tasks_of(listed: dict) -> list[dict]:
    tasks = []
    for entry in listed["renders"]:
        for frame in frames_of(entry["frames"]):
            tasks.append({**entry, "frame": frame})
    return tasks


def jobs_of(listed: dict) -> int:
    return max(1, min(MOST_JOBS, int(listed.get("jobs", MOST_JOBS)), len(tasks_of(listed))))


def folder_of(task: dict) -> str:
    return task["shot"] + ("-" + task["view"] if task.get("view") else "")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--list", type=Path, default=Path(__file__).parent / "render-list.json")
    parser.add_argument("--out", type=Path, default=Path("out"))
    parser.add_argument("--chunk", type=int, default=1)
    parser.add_argument("--of", type=int, default=1)
    parser.add_argument("--jobs", action="store_true", help="print how many machines the list asks for, and stop")
    # Blender passes its own arguments first when the script is run inside it.
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    args = parser.parse_args(argv)

    listed = json.loads(args.list.read_text())
    if args.jobs:
        print(jobs_of(listed))
        return

    mine = tasks_of(listed)[args.chunk - 1 :: args.of]
    built: tuple | None = None
    scene = None
    for task in mine:
        path = args.out / folder_of(task) / f"{folder_of(task)}_{task['frame']:04d}.png"
        if path.exists():
            print(f"have {path}", flush=True)
            continue
        settings = {k: v for k, v in task.items() if k not in ("frame", "frames")}
        key = tuple(sorted(settings.items()))
        if key != built:
            started = time.time()
            shot = importlib.import_module(f"reveal.shots.{task['shot']}")
            scene = shot.build(**{k: v for k, v in settings.items() if k != "shot"})
            built = key
            print(f"built {folder_of(task)} in {time.time() - started:.0f} s", flush=True)
        started = time.time()
        common.render_frame(scene, task["frame"], path)
        print(f"frame {task['frame']} of {folder_of(task)} in {time.time() - started:.0f} s", flush=True)


if __name__ == "__main__":
    main()
