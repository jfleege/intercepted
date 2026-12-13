"""Render individual Blender scenes and encode the hero's 1800×636 alpha WebPs."""

import argparse
import json
from pathlib import Path
import subprocess

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SCENES = json.loads(Path(__file__).with_name("stadium-scenes.json").read_text())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "output", type=Path, help="Directory for PNG, Blender scene and per-venue log"
    )
    parser.add_argument("venues", nargs="*", help="Venue slugs; default is the full catalog")
    parser.add_argument("--threads", type=int, default=4)
    parser.add_argument(
        "--encode-only", action="store_true", help="Re-encode previously rendered PNGs"
    )
    args = parser.parse_args()
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    for slug in args.venues or SCENES:
        if slug not in SCENES:
            parser.error(f"Unknown stadium {slug}")
        if not args.encode_only:
            with (output / f"{slug}.log").open("w") as log:
                subprocess.run(
                    [
                        "blender",
                        "-b",
                        "-t",
                        str(args.threads),
                        "--python-exit-code",
                        "1",
                        "-P",
                        str(ROOT / "scripts/render_stadium_bowls.py"),
                        "--",
                        str(output),
                        slug,
                        "--save-scene",
                    ],
                    check=True,
                    stdout=log,
                    stderr=log,
                )
        destination = output if SCENES[slug].get("benchmark") else ROOT / "frontend/public/stadiums"
        asset = destination / f"{slug}.webp"
        with Image.open(output / f"{slug}.png") as im:
            assert im.size == (1800, 636) and im.mode == "RGBA"
            temporary = asset.with_suffix(".webp.tmp")
            # Bound transfer size by the largest bowl in the original 29-image catalog.
            for quality in range(84, 59, -2):
                im.save(temporary, format="WEBP", quality=quality, method=6)
                if temporary.stat().st_size <= 149572:
                    break
            else:
                raise ValueError(f"{slug} exceeds the bowl image budget")
            temporary.replace(asset)
        print(f"{slug}  {asset.stat().st_size:,} bytes", flush=True)


if __name__ == "__main__":
    main()
