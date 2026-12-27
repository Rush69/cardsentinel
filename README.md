# CardSentinel

**Every Transaction, Watched.** A guard layer for AI agents spending with a
Vibed virtual card: daily limit, category rules, merchant check,
auto-approve threshold, owner approval above it, freeze/revoke, and a
ledger matched to (simulated) webhooks. Design goal: fail closed —
no approval, no payment; the agent only asks and never receives the
card number. That enforcement is not real yet (see sandbox status).

Built for the Vibed Hackathon (Cards API, Solana USDC). Deadline
7 Jan 2027 end of day UTC. Prizes $25,000 USDC across four tracks.

## Honest sandbox status

This build is a **sandbox**: sample data only, running on-device.
It is **not** connected to the Vibed Cards API, no real virtual card
exists, and no money moves. The webhook match is simulated.

Kill-test (27 Dec 2026) against Vibed's public docs/pricing:

- API is real and documented; public pricing endpoint answers.
- Standard virtual card: $20.10 issue + 3% top-up (first load min $10)
  → cheapest usable card ≈ $30.40 for $10 spendable.
- Online card: $10.05 issue + 3.8% + $0.10 top-ups (min $5).
- Freeze/unfreeze and sandbox endpoints are documented but unproven
  without a dashboard test key; no account was created and no money
  was spent for the kill-test.
- "No KYC" still means real phone (standard card) and possible issuer
  rejection; supported countries/issuer are not published.

Next step to go live: get a Vibed test key, run the sandbox
end-to-end (issue → top-up → payment → webhook → freeze), then wire
the guard decisions in `logic.js` to the real endpoints.

## Run

Static PWA, zero dependencies. Serve the folder over HTTPS (or
localhost) and open `index.html`. Installable via the web manifest;
works offline after first load.

Tests: `node test.js` (147 checks: guard order revoked → frozen →
category → merchant → daily limit → threshold, limits, blocked
categories, amount parsing, state sanitising, UI regression locks).

v2 (27 Dec 2026, Gemini live review): revoked/frozen now reported
before daily limit, destructive confirmations are rose, card status
shows `AGENT REVOKED · CARD FROZEN` together and the revoke button
syncs to its revoked state, toasts sit above the bottom nav, and
controls use `user-select:none`.

v3 micro-polish (27 Dec 2026, Gemini live 8.9 freeze): revoked/frozen
are separate non-wrapping status chips with stronger frozen-card
styling, Approvals shows a one-line revoked/frozen warning, ledger
merchants are consistently domains (legacy names migrate), US
spelling ("recognized"), and toasts lift above the on-screen
keyboard / dismiss on input focus.

## Demo flow (60 seconds)

1. Guard: $241.60 available, $8.40/$25.00 today, pending $12.00.
2. Approvals: $12.00 request, 5 checks, countdown → Approve.
3. Simulate $80.00 → blocked by daily limit, lands in the ledger.
4. Slide to freeze → agent requests are blocked.
5. Activity: ledger + simulated webhook match, revoke agent key.

v4 toast patch (27 Dec 2026, Gemini live 9.1 freeze): opening any
modal dismisses the active toast and the modal layer sits above
toasts, so confirm buttons are never covered; balance sublabel
reads "Funds today" (start + top-ups) instead of "Starting
balance today".

v5 internal-audit fix (27 Dec 2026, Gemini dalaman 74/100 sandbox):
seed ledger reason now matches guard order; prototype-named merchants
("constructor" etc.) no longer crash sanitize; zero/negative/NaN/huge
amounts are blocked as invalid before any other check; approve/deny
re-check the pending expiry synchronously at tap time; sanitize caps
amounts/timestamps/history/ledger length, rejects negative/phantom
spend, and never resurrects the seed pending request; sample top-ups
cap at $100,000; a failed save rolls the mutation back instead of
showing success; money math is integer cents; the "Other" rule toggle
is a real control; auto-approve cannot exceed the daily limit;
double-tap guards on decide/simulate; sandbox claims softened (agent
key is a demo label, webhook match simulated, real enforcement needs
server-side Vibed integration). Tests: 119 checks.

v6 micro-patch (27 Dec 2026, Gemini delta v5 83/100 sandbox): ledger
cap never drops today's approved rows (no daily-limit reset via spam);
corrupt/expired pending timestamps never resurrect a request (expired
while away fails closed into the ledger) and a future timestamp cannot
stretch the countdown; balance is recomputed as startToday − spentToday
so corrupt stored figures cannot mix with seed values; service worker
uses a single index.html cache key with logic.js?v=6; sub-cent amounts
(0.005) are invalid instead of rounding up; stored-state money must be
real numbers (no "0x10"/[10] coercion); fmt(-0.001) is $0.00; merchant
check accepts .ai/.sh/.net/.org/.co and caps labels at 63 chars;
simulate has a 400ms double-tap cooldown; webhook badge and revoke
button say simulated/demo. Tests: 147 checks.
