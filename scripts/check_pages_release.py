"""Compare deployed Intercepted snapshots with the files built for Pages."""
import argparse
import hashlib
import json
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sys
import time
from urllib.error import URLError
from urllib.parse import urlencode, urljoin
from urllib.request import Request, urlopen


def rollover_needs_odds(previous, current, odds):
    old_slate = (previous["season"], previous["week"])
    new_slate = (current["season"], current["week"])
    if old_slate == new_slate:
        return False
    saved = odds.get("games", {})
    return any(game["game_id"] not in saved for game in current["games"])


def manifest(directory):
    predictions = json.loads((directory / "predictions.json").read_bytes())
    season, week = predictions["season"], predictions["week"]
    paths = ["predictions.json", "odds.json", "refresh_status.json"]
    for path in (f"research/{season}-week-{week}.json", f"same_game/{season}-week-{week}.json"):
        if (directory / path).is_file():
            paths.append(path)
    return {path: hashlib.sha256((directory / path).read_bytes()).hexdigest() for path in paths}


def mismatches(base_url, expected, nonce):
    def verify(item):
        path, expected_digest = item
        url = urljoin(base_url.rstrip("/") + "/", path) + "?" + urlencode({"release_check": nonce})
        try:
            request = Request(url, headers={"Cache-Control": "no-cache"})
            with urlopen(request, timeout=10) as response:
                digest = hashlib.sha256(response.read()).hexdigest()
            if digest != expected_digest:
                return f"{path}: deployed bytes differ from the build"
        except (URLError, TimeoutError) as error:
            return f"{path}: {error}"

    with ThreadPoolExecutor() as pool:
        return [problem for problem in pool.map(verify, expected.items()) if problem]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    build = commands.add_parser("manifest")
    build.add_argument("directory", type=Path)
    rollover = commands.add_parser("rollover-odds")
    rollover.add_argument("directory", type=Path)
    verify = commands.add_parser("verify")
    verify.add_argument("base_url")
    verify.add_argument("manifest", type=json.loads)
    verify.add_argument("run", help="Unique run identifier for cache busting.")
    args = parser.parse_args()
    if args.command == "manifest":
        print(json.dumps(manifest(args.directory), separators=(",", ":")))
        return
    if args.command == "rollover-odds":
        previous = json.load(sys.stdin)
        current = json.loads((args.directory / "predictions.json").read_bytes())
        odds_file = args.directory / "odds.json"
        odds = json.loads(odds_file.read_bytes()) if odds_file.is_file() else {}
        if rollover_needs_odds(previous, current, odds):
            with open(os.environ["GITHUB_OUTPUT"], "a") as output:
                print("refresh=true", file=output)
        return
    for attempt in range(5):
        problems = mismatches(args.base_url, args.manifest, f"{args.run}-{attempt}")
        if not problems:
            print(f"Verified {len(args.manifest)} published snapshots against the build.")
            return
        print(f"Attempt {attempt + 1}: {'; '.join(problems)}", flush=True)
        if attempt < 4:
            time.sleep(15)
    parser.exit(1, "Pages still serves missing or mismatched snapshots.\n")


if __name__ == "__main__":
    main()
