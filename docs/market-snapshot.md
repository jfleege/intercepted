# Market Snapshot

The existing scheduled NFL game-odds export requests moneylines, spreads and totals for DraftKings, FanDuel, BetMGM and BetRivers in one call. This is still three credits per non-empty refresh on The Odds API; the dashboard reads the saved JSON and does not make any API requests to the provider. The win models and existing prop budget caps are unchanged.

The dashboard compares the four saved moneylines for both sides and leaves missing quotes blank (shown as a dash). The snapshot timestamp is the export time, not a claim of live pricing. A best price is only highlighted when at least two books have a quote for that side. The primary spread and total still come from the original single-book summary. No arbitrage detector, claim, alert, or wager is generated.

Book branding identifies quote sources, not sponsors. FanDuel artwork: [Flutter media library](https://flutter.com/news-media/media-library/). BetMGM artwork: [BetMGM corporate site](https://www.betmgminc.com/who-we-are/about-betmgm/). BetRivers artwork: [Rush Street Interactive April 2026 investor presentation](https://s26.q4cdn.com/794539746/files/doc_financials/2026/q1/RSI-Q1-2026-Investor-Presentation-vF.pdf).

## Same-game picks

The sportsbook selector reads the existing public game and prop JSON snapshots. It shows individual American prices only for an exact, unambiguous pregame match, with quotes older than 24 hours visibly labeled. A user-entered stake estimates regular-parlay return and profit by multiplying the saved decimal leg prices, only if the selected book has every exact leg. Its timestamp describes the stored quote, not a live inquiry. Missing lines stay visibly unpriced. This is not a sportsbook SGP quote; the calculator does not account for correlation adjustments, sportsbook eligibility, boosts, or bonuses.

The prop refresh includes the same four books in one request and adds alternate receptions for threshold picks (e.g. 1+ means Over 0.5). The existing 64-credit weekly and 320-credit monthly limits and 100-credit reserve still apply. Ten requested markets now reserve 10 credits per game, so up to six games can be attempted per slate instead of seven. No forced refetch or charge is made to populate old snapshots.

**Projections → Bet of the Game** ranks the existing candidates by the model's lower all-hit bound (upper bound breaks ties). Each book shows the best candidate with an exact price for every leg and all quotes no older than 24 hours, applying one hypothetical stake shared across books. It does not recommend a stake, calculate an expected edge from the rough return, or invent odds for incomplete coverage.
