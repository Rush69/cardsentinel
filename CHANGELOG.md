# Changelog

All versions below shipped on 27 Dec 2026 as the honest sandbox demo.

## v6 — micro-patch

- Ledger cap never drops today's approved rows (no daily-limit reset
  via spam).
- Corrupt/expired pending timestamps never resurrect a request (expired
  while away fails closed into the ledger); a future timestamp cannot
  stretch the countdown beyond 5 minutes.
- Balance is recomputed as startToday − spentToday so corrupt stored
  figures cannot mix with seed values.
- Service worker uses a single `index.html` cache key with
  `logic.js?v=6`.
- Sub-cent amounts (0.005) are invalid instead of rounding up;
  stored-state money must be real numbers (no "0x10"/[10] coercion);
  `fmt(-0.001)` is $0.00.
- Merchant check accepts .ai/.sh/.net/.org/.co and caps labels at
  63 chars; simulate has a 400ms double-tap cooldown.
- Webhook badge and revoke button say simulated/demo.
- Tests: 147 checks.

## v5 — internal-audit fix

- Seed ledger reason matches guard order; prototype-named merchants
  ("constructor" etc.) no longer crash sanitize.
- Zero/negative/NaN/huge amounts are blocked as invalid before any
  other check; approve/deny re-check the pending expiry synchronously
  at tap time.
- Sanitize caps amounts/timestamps/history/ledger length, rejects
  negative/phantom spend, and never resurrects the seed pending
  request; sample top-ups cap at $100,000.
- A failed save rolls the mutation back instead of showing success;
  money math is integer cents.
- The "Other" rule toggle is a real control; auto-approve cannot
  exceed the daily limit; double-tap guards on decide/simulate.
- Sandbox claims softened (agent key is a demo label, webhook match
  simulated, real enforcement needs server-side Vibed integration).
- Tests: 119 checks.

## v4 — toast patch

- Opening any modal dismisses the active toast and the modal layer sits
  above toasts, so confirm buttons are never covered.
- Balance sublabel reads "Funds today" (start + top-ups) instead of
  "Starting balance today".

## v3 — micro-polish

- Revoked/frozen are separate non-wrapping status chips with stronger
  frozen-card styling; Approvals shows a one-line revoked/frozen
  warning.
- Ledger merchants are consistently domains (legacy names migrate);
  US spelling ("recognized").
- Toasts lift above the on-screen keyboard / dismiss on input focus.

## v2 — live-review fix

- Revoked/frozen reported before daily limit; destructive
  confirmations are rose.
- Card status shows `AGENT REVOKED · CARD FROZEN` together and the
  revoke button syncs to its revoked state.
- Toasts sit above the bottom nav; controls use `user-select:none`.
