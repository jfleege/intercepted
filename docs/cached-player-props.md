# Cached sportsbook player props

`python -m src.ml.refresh_props` uses the existing server-side `ODDS_API_KEY`. The browser reads saved `player_props.json`; it never calls a sportsbook or receives a key. The cache covers DraftKings, FanDuel, BetMGM and BetRivers, plus Caesars only if separately enabled on a supported plan. It requests ten markets: passing, rushing and receiving yards (main and alternate), anytime rushing/receiving TD, and alternate passing attempts, passing TDs and receptions. Combined parlay quotes are outside this fetch.

The production workflow fetches props only when explicitly dispatched with `refresh_props` enabled. Each game is requested at most once per season/week, even if its response is empty or fails. Later checks can discover missing games without refetching cached games. No prop calls happen on push deploys, scheduled runs, or results-only runs. Manual `refresh_props` bypasses the weekday gate, not the cache or limits.

Budget guards:

- Reserve ten credits before each request, up to 64 per NFL slate and 320 per Central calendar month. Reservations remain consumed on failed or empty responses; actual reported charges may be lower.
- Read the account's real remaining balance using the documented zero-credit `/sports` endpoint. Event discovery is also zero-credit.
- Before each charged request, require enough remaining account credits to preserve a 100-credit reserve. This covers up to 31 existing daily three-credit calls with a small margin. Missing balance or unverified charge information stops the batch.
- No request retries. A manual prop run checks out the latest main after it leaves the workflow queue, then verifies the latest main is an ancestor of its checkout immediately before calling the provider. If not, it stops without requesting props. Persist reservations before requests, then upload a named recovery artifact with the three JSON files (quote cache, quota response metadata, and reservations) before trying to commit them. If main advances again and rejects the push, recover the three files from that run’s seven-day artifact and reconcile them against current main before publishing; do not re-request quotes. Runner termination before artifact upload or an artifact-service failure can still lose the local reservation record. Check the provider’s balance before deciding whether to fetch again.

The 320-credit cap is by calendar month, **not** an assumed subscription renewal date. The provider's remaining count is authoritative for its current quota period. `odds_usage.json` stores only timestamp, remaining/used credits, last cost, and request kind. Daily game-odds requests also update this file. No key, URL, account identity, or response body is logged to public data.

Provider events must match home/away teams and the exact trusted research kickoff. A saved quote must come from the selected book. Player matching uses exact normalized names within the same game and rejects ambiguous names; there is no fuzzy matching. An unmatched/missing market stays a projection guide. Stored prices retain event ID, outcome identity, market update time, and observation time when added to a draft.

Both available yardage sides use the exact book line, while retaining the model mean/range. The app does not derive a model hit probability from the book price or projected mean. An anytime-TD Yes quote attaches only to the rushing/receiving TD probability; it never prices the passing-TD event. Editing a target clears its quote and provenance. Prices older than 24 hours, future timestamps, and post-kickoff quotes are explicitly stale/unverified. A weekly cache is not a live feed.

The next explicit `refresh_props` dispatch can populate source-backed quotes, subject to provider coverage, schedule matches and available credits. Combined parlay pricing remains manual; standalone prices and marginal probabilities are never multiplied.

Validation: Python budget/cache/provider tests, TypeScript price-binding tests, and browser-only synthetic provider contracts at 375/650/900/1440px. Synthetic prices are never written to production public JSON. The existing Markets and unified dashboard browser suites remain in CI.
