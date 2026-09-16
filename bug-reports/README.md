# Bug reports

One file per QA round, named by the date it was run.

| Report | Found | Status |
|---|---|---|
| [2026-09-16.md](2026-09-16.md) | 24 (7 high, 8 medium, 9 low) | Open — not yet fixed |
| [2026-09-15.md](2026-09-15.md) | 70 (1 critical, 8 high, 20 medium, 41 low) | All fixed and verified |

## How a round is run

1. **Isolated copy only.** The app is built and served from a scratch copy with its own `PEAK_DATA_DIR`. The real `data/` folder — account, PINs, portfolio databases — is never read or written by tests.
2. **Four areas in parallel:** the daily ledger, portfolio mathematics, prices and database writes, and real browser journeys.
3. **Evidence or it isn't a bug.** Each finding must be reproduced by a script against throwaway SQLite files, or in a real browser, or traced to exact `file:line`. Anything that can't be substantiated is dropped.
4. **Independent re-verification.** Every reported finding is reproduced a second time before it goes in the file.
5. **Build freshness matters.** Serve a build of the *current* source — a stale build caused a false positive on 16 Sep.

Each bug carries how it was confirmed: 🧪 script · ✅ running app · 🔍 code trace.
