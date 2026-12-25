# SeatLedger

**Which notifications are still due after a duplicate payment, a late installment and a cancellation arrive out of order?** This small, offline exercise pairs each enrollment decision with a rule retrieved through Knolo. It plans actions only. No mail, payment or classroom service is connected.

Open [the offline review](evidence/review.html) locally to inspect the six decisions and expand their evidence. The [input](fixtures/six-studios.json) is fictional. No money, real people, email addresses or payment credentials appear in the trace.

## Reproduce the review

Tested on Windows with Node 24 and pnpm 11. From the repository root, install once, then run the remaining commands offline.

```sh
pnpm install --frozen-lockfile --ignore-scripts
node --test
node scripts/verify.mjs
node scripts/replay.mjs
```

- Tests cover timing, conflicting identities, retries and a six-by-six matrix. All 30 wrong-rule pairings must fail even when using genuine receipts from this exact image.
- Verify checks the committed image, runs the official CLI on each receipt, compares both outputs to the saved records and recreates the HTML in memory.
- Replay builds a new image from an explicit allowlist of six [policy notes](rules), exports only the files scope, mounts it via the stdio MCP server and captures six new searches. It uses the CLI to export, verify and cite each result. The output path under `.scratch/` is printed at the end. New IDs and timestamps can differ. The two image pins must match. No account, model or remote database is required.

## What the example should do

At **2027-03-10 12:00 UTC** ten synthetic event rows describe six independent reservations.

| Seat | Condition | Rule | Pending intents |
| --- | --- | --- | --- |
| S01 | Replayed payment and another installment | EARLY | welcome, once |
| S02 | Exactly 168 hours left, already welcomed | WEEK | access, week |
| S03 | Exactly 24 hours left, earlier steps recorded | DAY | day |
| S04 | An installment arrives after cancellation | HOLD_CANCELLED | none |
| S05 | First payment is in the future | HOLD_UNPAID | none |
| S06 | Start time reached | HOLD_STARTED | none |

After simulating four successful actions, a repeat plan at the same instant produces zero actions. The fixture intentionally tests a cancellation reported later in the file than the subsequent payment. Input order has no authority.

### Operating assumptions

A seat is an opaque reservation identifier unique across the ledger, never an email address. Use distinct seats for separate bookings by the same person. Each event has an immutable ID, a seat, cohort, UTC start time, effective UTC time and a paid or cancelled label. Conflicting rows fail the batch, including conflicts in future events. Effective cancellation is final for a seat. The success ledger accepts keys of the form `seat:kind`. Only confirmed successes go in it.

Use this planner only after reconciling ambiguous prior deliveries. It assumes a consistent event snapshot and one consumer. A real dispatcher needs durable delivery tracking, concurrency control, retry policies and access revocation. Intervals are exact elapsed UTC hours. This demo makes no local business-day or daylight-saving assumptions.

## Where the evidence matters

The [planner](src/planner.mjs) determines eligibility. It sends no event fields to the search engine. Only six fixed policy phrases ever enter retrieval. The MCP service authorizes one chunk per search. The [evidence check](src/evidence.mjs) resolves that exact authorized object in the pinned image and compares its source and full note against the rule the planner selected. A valid week receipt cannot stand in for a final-day reminder.

A receipt establishes retrieval integrity and the query authorization decision. Event authenticity, actual delivery and business policy correctness remain outside that proof. See [the six bundles and CLI outputs](evidence). To check one case after installation, use these commands.

```sh
pnpm exec knolo receipt verify evidence/DAY.receipt.json --pack evidence/files.v5
pnpm exec knolo receipt cite evidence/DAY.receipt.json --pack evidence/files.v5
```

| Pinned image | Value |
| --- | --- |
| File | `evidence/files.v5` |
| SHA-256 | `ba3a5202a34038d3ed960e98ed867f9720a3009409ce6bf71264c04ddf2273cf` |
| State root | `sha256-362dc6fa87d8e35804ab9c5d7d636e9244626a35f8f6ac70900e3fc86197a704` |

The lockfile pins @knolo/box 0.1.2, @knolo/mcp 0.2.4, @knolo/cli 6.2.11 and @knolo/core 6.2.4. The builder uses a fresh local staging area. Private scopes are disabled. Only synthetic data and original policy notes are used.

## Origin and license

Prepared for [Knolo challenge 294, Lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294). The generic enrollment scenario, six notes, fixture, report, planner and test harness were authored and tested by OpenAI Codex with AI subagents. No independent human code review is claimed. No customer material or exported conversation was included. This project and its original pack are offered under [Apache-2.0](LICENSE). Dependencies retain their respective licenses. The workflow follows Knolo's public [pack sharing](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [receipt](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md) guides.
