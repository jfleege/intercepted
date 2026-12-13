"""Check installed artwork in a running Intercepted frontend with Playwright and Chromium."""

import argparse
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "frontend/src"
HOME_TEAMS = {
    "state-farm": "ARI",
    "mercedes-benz": "ATL",
    "mt-bank": "BAL",
    "highmark": "BUF",
    "bank-of-america": "CAR",
    "soldier-field": "CHI",
    "paycor": "CIN",
    "huntington-bank": "CLE",
    "att": "DAL",
    "empower": "DEN",
    "ford-field": "DET",
    "lambeau": "GB",
    "nrg": "HOU",
    "lucas-oil": "IND",
    "everbank-2026": "JAX",
    "arrowhead": "KC",
    "sofi": "LA",
    "allegiant": "LV",
    "hard-rock": "MIA",
    "us-bank": "MIN",
    "gillette": "NE",
    "metlife": "NYG",
    "lincoln-financial": "PHI",
    "acrisure": "PIT",
    "lumen": "SEA",
    "levis": "SF",
    "raymond-james": "TB",
    "nissan": "TEN",
    "northwest": "WAS",
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", help="Running frontend URL, including its base path")
    parser.add_argument("output", type=Path)
    parser.add_argument(
        "--chromium", help="Optional path to an installed Chromium binary"
    )
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    payload = json.loads((ROOT / "frontend/public/predictions.json").read_text())
    current = json.loads((SRC / "stadiumRenderProfiles.json").read_text())
    neutral = json.loads((SRC / "neutralStadiumProfiles.json").read_text())
    archive = json.loads((SRC / "historicalStadiumProfiles.json").read_text())
    sightlines = json.loads((SRC / "stadiumBoardSightlines.json").read_text())
    assert set(HOME_TEAMS) == set(current)
    catalog = {
        **current,
        **neutral,
        **archive,
        "caesars-superdome": {"venue": "Caesars Superdome"},
    }
    teams = {
        **HOME_TEAMS,
        "caesars-superdome": "NO",
        "highmark-1973": "BUF",
        "everbank-pre-renovation": "JAX",
    }
    cases = [(slug, teams.get(slug, "JAX"), 1440) for slug in catalog]
    cases += [
        ("metlife", "NYJ", 375),
        ("sofi", "LAC", 390),
        ("wembley", "JAX", 320),
        ("allegiant", "LV", 390),
    ]
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=args.chromium, args=["--disable-gpu"]
        )
        for slug, team, width in cases:
            venue = catalog[slug]["venue"]
            mobile = width < 500
            ctx = browser.new_context(
                viewport={"width": width, "height": 900},
                reduced_motion="reduce" if mobile else "no-preference",
            )
            page = ctx.new_page()
            game = dict(
                payload["games"][0],
                home_team=team,
                away_team="CHI" if team == "KC" else "KC",
                venue=venue,
                season=2025 if slug in archive else 2026,
                game_id="preview",
                neutral_site=slug in neutral,
            )
            page.route(
                "**/predictions.json*",
                lambda route: route.fulfill(json={**payload, "games": [game]}),
            )
            page.goto(args.url, wait_until="domcontentloaded")
            hero = page.locator(".hero-playbook")
            hero.scroll_into_view_if_needed()
            page.wait_for_function(
                "v => document.querySelector('.hero-playbook')?.dataset.stadium === v",
                arg=venue,
                timeout=20000,
            )
            href = hero.get_attribute("data-artwork")
            assert href and slug in href, (slug, href)
            assert bool(hero.locator(".hp-midfield-logo").count()) == (
                slug not in neutral and slug != "caesars-superdome"
            )
            visible = 0 if slug == "caesars-superdome" else len(sightlines[slug])
            assert hero.locator(".hp-video-screen").count() == visible, slug
            assert (
                hero.locator(".hp-stadium-artwork .hp-video-screen[clip-path]").count()
                == visible
            ), slug
            assert hero.locator(".hp-screen-cabinet").count() == 0, slug
            if slug == "allegiant":
                assert (
                    hero.locator(
                        '[data-screen-id="north-far"], [data-screen-id="south-main"]'
                    ).count()
                    == 2
                )
                assert not hero.locator('[data-screen-id="north-near"]').count()
                if not mobile:
                    page.wait_for_function(
                        "document.querySelector('.hp-scoreboards')?.dataset.phase === 'result'"
                    )
            if mobile:
                assert hero.get_attribute("data-paused") == "true"
            if slug == "metlife" and not mobile:
                page.wait_for_function(
                    "document.querySelector('.hp-scoreboards')?.dataset.phase === 'play'"
                )
            hero.locator("svg.hp-field").screenshot(
                path=str(args.output / f"{slug}-{team.lower()}-{width}.png")
            )
            print(f"Verified {slug} at {width}px ({team})", flush=True)
            ctx.close()
        browser.close()


if __name__ == "__main__":
    main()
