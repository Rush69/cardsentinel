# CardSentinel

**Every Transaction, Watched.**

- **Live sandbox demo:** https://cardsentinel.vercel.app
- **Repository:** https://github.com/Rush69/cardsentinel

CardSentinel is a **sandbox prototype** of a guard layer for AI agents
spending with a Vibed virtual card: daily limit, category rules, merchant
check, auto-approve threshold, owner approval above it, freeze/revoke
(demo), and a ledger shown against simulated webhook matches.

The target design is fail closed — no approval, no payment; the agent
only asks and never receives the card number. **That enforcement is not
real yet:** this build runs on-device with sample data, is not connected
to the Vibed Cards API, no real virtual card exists, and no money moves.

Built for the Vibed Hackathon (Cards API, Solana USDC). Submission
deadline 7 Jan 2027 end of day UTC. Prizes $25,000 USDC across four
tracks.

## Demo flow (60 seconds, sandbox)

Seed state: $241.60 available ($250.00 funds today − $8.40 spent),
$8.40 / $25.00 daily limit used, auto-approve ≤ $10.00/tx, a $12.00
request pending, 30-day sample spend $41.60.

1. **Guard** — virtual card •••• 4821 (masked sample), daily-limit gauge
   with the pending $12.00 segment, category rule toggles.
2. **Approvals** — the $12.00 request shows 5 guard checks and a real
   5-minute countdown (expiry auto-denies). Approve it: spent today
   becomes $20.40 / $25.00, balance $229.60.
3. **Simulate agent request** (Approvals tab, defaults
   `api.example.com` / API credits) — enter `80.00` → blocked by the
   daily limit and recorded in the ledger. Try `2.50` for auto-approve
   and `12.00` to ask the owner (after the seed request is decided).
4. **Guard** — slide to freeze (sandbox), then simulate `2.50`: blocked
   because the card is frozen, even though it is under the threshold.
5. **Activity** — ledger with blocked amounts struck through, simulated
   webhook match, revoke agent key (demo label), and **Reset demo data**
   at the bottom to restore the seed state.

## How it works

Every sample request runs the same guard order in `logic.js`:

```
invalid amount → agent key revoked → card frozen → category allowed
→ merchant recognized → daily limit → auto-approve threshold
```

- At or under the threshold (and passing every check): auto-approved.
- Above the threshold: owner approval with a 5-minute countdown;
  expiry, denial, freeze, or revocation blocks it (simulated
  fail-closed).
- Money math is integer cents; state is sanitised on load so corrupt
  stored values cannot resurrect pending requests or reset the daily
  spend; a failed save rolls the mutation back.

## Honest sandbox status and limitations

- **On-device only:** state lives in one browser's `localStorage`.
  There is no backend enforcer, no owner/agent authentication, and the
  "agent key" is a demo label, not a credential.
- **Categories are self-declared** in the simulation and the merchant
  check is a hostname/TLD regex — not issuer MCC/allowlist validation.
- **Webhooks are simulated:** no real Vibed webhook is received or
  verified here; real wiring needs server-side signature and
  idempotency checks.
- **No date rollover** of "today" and no real users, revenue, or
  partnership/endorsement by Vibed is claimed.

### Vibed Cards API kill-test (27 Dec 2026)

Checked against Vibed's published docs and pricing (no account or test
key was created, and no money was spent):

- Standard virtual card: $20.10 issue + 3% top-up (first load min $10)
  → cheapest usable **standard** card ≈ $30.40 for $10 spendable.
- Online card: $10.05 issue + 3.8% + $0.10 top-ups (min $5)
  → ≈ $15.34 for $5 spendable.
- Freeze/unfreeze and sandbox endpoints are documented but unproven
  without a dashboard test key.
- "No KYC" still means a real phone number (standard card) and possible
  issuer rejection; supported countries/issuer are not published.

## Run and test

Static PWA, zero dependencies. Serve the folder over HTTPS (or
localhost) and open `index.html`. Installable via the web manifest;
works offline after first load. Note: the `icons/` PNGs are not in this
repository snapshot, so a fresh clone may 404 the PWA icons; the live
demo serves them.

Tests: `node test.js` — **147/147 PASS** (27 Dec 2026): guard order,
limits, blocked categories, amount parsing, state sanitising, expiry,
save rollback, and UI regression locks.

## Roadmap to real enforcement

1. Get a Vibed test key and run the sandbox end-to-end (issue → top-up
   → payment → webhook → freeze), including duplicate/out-of-order
   webhook delivery and freeze during a pending transaction.
2. Move guard decisions to a **server-side backend** that owns state,
   authenticates owner and agent credentials, verifies webhook
   signatures/idempotency, and calls the Vibed endpoints — never wire
   browser `logic.js` directly to Vibed.
3. Replace self-declared categories/regex merchants with issuer
   MCC/allowlist data, and add date rollover and audit logging.

Version history: see [CHANGELOG.md](CHANGELOG.md).
