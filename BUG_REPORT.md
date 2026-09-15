# PeaK — QA Bug Report

> **Status: all 69 issues fixed and verified** — see [Fix status](#fix-status--all-69-fixed-15-sep-2026).

**Date:** 15 Sep 2026 · **Build tested:** current working tree (Next.js 16.3.5, production build) · **Tester:** Claude (automated + code review)

## Summary

| Severity | Count | Meaning |
|---|---|---|
| 🔴 Critical | 1 | Defeats a security control |
| 🟠 High | 8 | Silent data loss, wrong headline numbers, or users blocked |
| 🟡 Medium | 20 | Wrong numbers in specific cases, crashes on edge input, security gaps with preconditions |
| ⚪ Low | 40 | Cosmetic, docs, hardening, rare edge cases |
| **Total** | **69** | |

**Fix first:** SEC-01, DATA-01, DATA-02, AUTH-01, SEC-02, DAILY-01, DAILY-02, DAILY-03, DAILY-04.

## Fix status — all 69 fixed (15 Sep 2026)

| Check | Result |
|---|---|
| `npm run typecheck`, `eslint`, `next build` | Clean, no warnings |
| Unit checks (`tsx`) | 25 / 25 pass |
| Daily ledger, scheduler and migration checks | 14 / 14 pass |
| Storage and registry checks | 6 / 6 pass |
| Browser tests, production build on port 3310 | First run: 32 / 35. After fixing 2 test selectors and 1 mobile regression, all 35 pass |
| Migration on a copy of the real Vin database | 1,428 ledger rows backfilled, 0 missing |

- **Test corrections:** in the first browser run, FMT-05 and DATA-02 failed because of test selectors, not the app; both passed on re-run. The third failure, mobile overflow, was a real regression and is listed below.
- **Issues found while verifying the fixes** (all fixed and re-tested):
  - Tables on Holdings and Monthly updates overflowed sideways on phones: hidden "Actions" header text escaped the table's scroll area.
  - Restoring `profiles.json` from `.bak` could lose the most recent change. The backup now mirrors the latest good version.
  - Negative axis labels used "-" while chart labels used "−". Both now use "−".
- **What changes for you:**
  - You'll be asked to sign in again once, and to re-enter each profile's PIN: tokens now carry a revocation version.
  - Each profile's database gets two new columns on first open. This happens automatically.
  - A copy of `data/` from before the fixes is kept at `data.backup-20260915-123518/`.
  - Fresh installs name the first profile `main`. Your existing profiles keep their ids.

Each bug below now has a **Status** line (or column) naming how the fix was verified:
- **browser test:** Playwright against the production build
- **script:** `tsx` checks against throwaway databases
- **code review:** traced in the changed code

### How this was tested

- **Isolated environment.** A copy of the project was built with `next build` and run with `next start` on port 3310, using an empty `PEAK_DATA_DIR` in a scratch folder. **Your real `data/` folder, account and dev server were never touched.**
- **End-to-end browser tests** (Playwright + Chrome) against that production server covered:
  - signup, login, logout, lockout
  - PIN setup, lock and unlock; token replay
  - every route, including bad ids
  - data-entry edge cases
  - locked-profile payload leaks
  - mobile at 390 px in dark mode
- **Scripted checks** ran pure functions and the daily ledger against throwaway SQLite files (`tsx`).
- **Three parallel code reviews** covered calculations, security and UI. Their key claims were re-checked at runtime or by tracing the code before inclusion.
- **Static checks:** `tsc`, `eslint`, `next build`.

**How each bug was confirmed:**
- ✅ reproduced in the running app
- 🧪 reproduced by a script
- 🔍 confirmed by tracing the code

---

## 🔴 Critical

### SEC-01 · Every profile's PIN hash and salt are sent to the browser
- **Status:** ✅ Fixed · browser test: no `pinHash`/`pinSalt` in the HTML or RSC payload of /, /overview or /profiles
- **Confirmed by:** ✅ Found in both the HTML and the RSC payload of `/` (2× `pinHash`, 2× `pinSalt`).
- **Where:** `src/app/(app)/layout.tsx:23` passes full `Profile` objects from `listProfiles()` to the client `<Sidebar>` / `<ProfileSwitcher>`.
- **What happens:** Anyone with a signed-in session can read the scrypt hash and salt of every profile's PIN, including locked ones, from page source. A 4–6 digit PIN can then be brute-forced offline in minutes to hours. The online lockout never comes into play.
- **Repro:** Sign in, open any page (even the lock screen), view source, search for `pinHash`.
- **Fix:** Map profiles to `{ id, name, isDemo }` before passing them to client components, and mark `profiles.ts` / `auth.ts` as `server-only`.

---

## 🟠 High

### DATA-01 · Re-saving a month deletes archived holdings' history for that month
- **Status:** ✅ Fixed · browser test: TCS kept 8 → 8 monthly rows after archiving it and re-saving May
- **Confirmed by:** ✅ TCS went from 8 → 7 monthly rows after archiving it and re-saving May 2026.
- **Where:** `saveSnapshot` in `src/lib/actions.ts` loops over **all** holdings. The form (`snapshots/[month]/page.tsx`) only renders active ones.
- **What happens:** Archived holdings have no `value_<id>` field, so they are treated as blank and their entry is deleted. Past net worth, charts and XIRR change silently. This contradicts "history stays" in the UI and README.
- **Fix:** Only process holdings present in the form (or `isActive`).

### DATA-02 · A typo in a value field silently deletes that holding from the month
- **Status:** ✅ Fixed · browser test: typing `6,81,93O` disables Save; a forced submit saves nothing (12 → 12 rows) and explains why
- **Confirmed by:** ✅ Typing `6,81,93O` (letter O) for HDFC Savings removed its August entry (12 → 11 rows) with no error.
- **Where:** `num()` returns `null` for unparsable input, and `saveSnapshot` treats `null` as "skip → delete".
- **Fix:** Tell "blank" apart from "invalid", and return a field error for invalid input instead of deleting.

### AUTH-01 · Logging in with a different username capitalisation silently fails
- **Status:** ✅ Fixed · browser test: account `Owner`, signing in as `owner` stays signed in
- **Confirmed by:** ✅ Account `Owner`; logging in as `owner` is accepted, then bounced back to `/login` with no message.
- **Where:** `verifyAccount` compares case-insensitively. `startSession` stores the typed name, and `readSession` compares case-sensitively (`auth.ts`).
- **Fix:** Store the canonical username in the session (from `auth.json`), not the typed one.

### SEC-02 · A locked, PIN-protected profile can be deleted or renamed without its PIN
- **Status:** ✅ Fixed · browser test: a locked profile shows no Rename/Delete, and both actions now require it to be unlocked
- **Confirmed by:** ✅ Created "Secret" with a PIN and locked it. From the demo profile, Profiles → Delete removed it and its database file.
- **Where:** `deleteProfileAction` / `renameProfileAction` only check the session.
- **Fix:** Require `isUnlocked(profile)` (or the PIN) in both actions, and hide the controls for locked profiles.

### DAILY-01 · Scheduler re-runs every 5 minutes and re-sends the Telegram digest (plus Today re-fetches on every visit)
- **Status:** ✅ Fixed · script: a cash-only profile records `lastDailyRun` after one run; `tick()` skips it for the rest of the day and never overlaps
- **Confirmed by:** 🧪 After `captureToday()`, a cash-only profile still returns `capturedToday() === false`.
- **Where:** `capturedToday` in `src/lib/daily.ts` only counts `source='live'` rows. `tick()` in `scheduler.ts` uses it as the "already done" guard. `TodayBootstrap` uses it for `needsCapture`.
- **What happens:**
  - A profile with only bank/FD/PPF/EPF holdings, no units recorded, or no snapshot never gets live rows.
  - From the daily time until midnight it calls Yahoo/mfapi and **messages Telegram every 5 minutes** (~66 per evening).
  - Every visit to Today also re-runs the price refresh and shows "Fetching today's prices…".
  - `setInterval` has no in-flight guard, so a slow tick can overlap the next and send duplicates.
- **Fix:** Record a per-profile "last run date" and check that; skip a tick while one is still running.

### DAILY-02 · "Today" change counts a newly added holding's full value as a gain
- **Status:** ✅ Fixed · script: ₹50K holding added today → market change ₹0, new money ₹50K
- **Confirmed by:** 🧪 A flat Fund A plus Fund B (₹50K) added today → `todayChange = +₹50,000`.
- **Where:** `readDayMoves` adds every current row to `total` before skipping holdings with no previous-day row. Used by the Today tile and the Telegram digest.
- **Fix:** Add to both `total` and `prevTotal` only for holdings present on both days, and treat additions/removals as contributions.

### DAILY-03 · "You vs Nifty 50" benchmark stops updating after the first backfill
- **Status:** ✅ Fixed · script: `refreshMarket` appends today's Nifty 50 close (live network)
- **Confirmed by:** 🔍 `market_history` is only written by `backfillHistory`. That runs only when the ledger is empty (`needsBackfill={rows === 0}`) or on a manual "Rebuild". `refreshMarket` and `captureToday` never append closes.
- **What happens:** `readBenchmark` forward-fills the last stored close, so the Nifty line goes flat from the first day of use and the "You +x% / Nifty y%" comparison drifts further from reality every day.
- **Fix:** Append today's benchmark close in `refreshMarket` / `captureToday`, and drop today's unfinished bar from backfill.

### DAILY-04 · A failed price refresh makes a stale price look freshly fetched
- **Status:** ✅ Fixed · script: failed refresh keeps the last success time, surfaces the error, and marks the ledger row `stale`
- **Confirmed by:** 🧪 An invalid ticker with a 5-day-old cached price, after refresh:
  - `fetchedAt` jumps to now while the price stays old
  - `live.errors` is empty
  - `capturedToday()` becomes `true`
- **Where:** `refreshAllPrices` keeps the old price but writes the new `fetchedAt`. `applyLivePrices` only reports errors when `price === null`.
- **What happens:**
  - The header says "Live · prices <now>" while showing days-old prices.
  - The "Prices are stale" alert never fires.
  - The daily ledger records stale prices as today's live values.
- **Fix:** Keep a separate `lastSuccessAt`, and surface the error whenever the latest attempt failed.

---

## 🟡 Medium

### Security & auth

#### SEC-03 · A corrupted `profiles.json` turns the first real profile into a PIN-less demo and drops the rest
- **Status:** ✅ Fixed · script: a damaged `profiles.json` is restored from `.bak` (isDemo intact); if both copies are unreadable PeaK refuses to start
- **Confirmed by:** 🔍 `listProfiles()` rebuilds the registry on any parse error with `isDemo: fs.existsSync("peak.db")`, which is always true after first use. `writeFileSync` truncates before writing, so a crash or full disk mid-write is enough.
- **Fix:** Write atomically (temp file + rename). On parse failure, refuse to start or load a backup; never infer `isDemo`.

#### SEC-04 · Forms write into whichever profile is active when submitted, not the one they were opened in
- **Status:** ✅ Fixed · browser test: after another tab switches profile, saving the month is refused with a message
- **Confirmed by:** 🔍 Every action resolves the database from the `peak_profile` cookie at submit time.
- **What happens:** Open a month in tab A (profile "Me"), switch to Demo in tab B, then save in tab A. Demo's entries are overwritten or deleted by id, and your real numbers land in a profile with no PIN.
- **Fix:** Include the profile id in each form or bound argument, and reject the action if it doesn't match the active profile.

#### SEC-05 · Sessions and unlocks can't be revoked
- **Status:** ✅ Fixed · browser test: an unlock cookie copied before a PIN change and a session cookie copied before sign-out are both rejected
- **Confirmed by:** ✅
  - An unlock cookie issued before a PIN change still opened the profile after the change.
  - A session cookie copied before sign-out kept working after sign-out.
- **Where:** Stateless HMAC tokens (`auth.ts`) with no version, PIN-hash binding or server-side revocation list. Sessions last 30 days.
- **Fix:** Bind unlock tokens to the PIN hash, and add a session version (bumped on sign-out-all or password change) to both tokens.

#### SEC-06 · Login lockout is global, so anyone can lock the owner out
- **Status:** ✅ Fixed · browser test: 7 wrong passwords from another browser lock that browser only; the owner still signs in
- **Confirmed by:** ✅ After 6 wrong attempts, the correct password also gets "Too many attempts".
- **Where:** `lockoutSeconds("login")` uses one shared key.
- **Fix:** Key the lockout by client (IP + username), with a cap.

### Data integrity

#### DATA-03 · "Blank value = skip" doesn't skip holdings priced by units × NAV
- **Status:** ✅ Fixed · code review: a blank value skips the holding even when units and price are filled in
- **Confirmed by:** 🔍 Units and price are prefilled and posted, so `saveSnapshot` rebuilds `value = units × price`. The on-screen totals and "Holdings entered" count treat the row as skipped, so the preview and the saved data disagree.
- **Fix:** Treat an explicitly blank value as skip, or clear units and price together with it.

#### DATA-04 · Saving a month with every value blank leaves an empty snapshot that breaks the daily ledger
- **Status:** ✅ Fixed · script: an empty newest month no longer stops the ledger; empty snapshots are deleted on save
- **Confirmed by:** 🔍 The snapshot row is created before entries are checked. `latestEntries()` then picks this empty month, so `captureToday` writes nothing, the ledger stops, and Today re-captures on every load. The Overview still shows last month's data, so nothing looks wrong.
- **Fix:** Don't keep snapshot rows with no entries, or pick the newest snapshot that has entries.

### Calculations & insights

#### CALC-01 · Removing or archiving a holding shows as a daily loss (and adding one as a gain); totals disagree
- **Status:** ✅ Fixed · script: removing a ₹40K holding → market ₹0, flow −₹40K, index flat; series and attribution agree
- **Confirmed by:** 🧪 A ₹40K holding removed → daily series shows −₹40,000 while "What moved your portfolio" shows ₹0.
- **Where:** `readDailySeries` sums whatever rows exist per day; `readAttribution` only compares holdings present on both days.
- **Fix:** Compute period changes over matched holdings, and report additions/removals as a separate "flows" line.

#### CALC-02 · Contributions are counted as daily market moves
- **Status:** ✅ Fixed · script: ₹10K SIP + ₹500 market move → market ₹500, new money ₹10K
- **Confirmed by:** 🔍 A monthly update that changes units or bank balances, or a SIP, moves `daily_values`. Today, This week/month, the attribution chart, drawdown alerts and the digest all read that jump as performance.
- **Fix:** Store flows (Δinvested) per day, and subtract them from value changes in all period metrics.

#### CALC-03 · Drawdown alert measures value, not price
- **Status:** ✅ Fixed · script: selling half at an unchanged price → no drawdown; the alert uses price and a readable date
- **Confirmed by:** 🧪 Selling half at an unchanged price → "50% below its 90-day high". Buying more units raises the "peak".
- **Where:** `readHoldingPeaks` (`daily.ts`).
- **Fix:** Compute peaks and drawdowns on `price`.

#### CALC-04 · Portfolio XIRR goes blank or deeply negative when a holding is sold into cash
- **Status:** ✅ Fixed · script: a flat fund sold into cash → portfolio XIRR ≈ 0% and no new money
- **Confirmed by:** 🧪 A flat fund sold into the bank (no real gain or loss) → `portfolioXirr = null`.
- **Where:** `buildPortfolio` keeps outflows for holdings absent from the latest month but never adds a closing value for them, while the cash they became is counted again.
- **Fix:** Treat a holding's exit month as a closing inflow of its last value.

#### CALC-05 · Monthly "market movement" includes a newly tracked holding's past gains
- **Status:** ✅ Fixed · script: a ₹3L holding tracked late → ₹3L contribution, ₹0 market movement
- **Confirmed by:** 🔍 `marketGain = Δvalue − Δinvested` on totals. A stock bought for ₹1L and worth ₹3L when first added shows +₹2L "market movement" that month, in both the insight and the contribution chart.
- **Fix:** In a holding's first (or exit) month, count its value as contribution; compute market gain only over holdings present in both months.

#### CALC-06 · XIRR annualises very short windows into extreme numbers
- **Status:** ✅ Fixed · script: +5% in a month shows a +5.0% return, labelled as not annualised
- **Confirmed by:** 🧪 +5% over one month → **81.1% XIRR**, shown prominently on the KPI tile and per holding.
- **Fix:** Show an absolute return below ~12 months (or label it "annualised, <1 year").

#### CALC-07 · Foreign-currency tickers are valued as rupees
- **Status:** ✅ Fixed · script: searching `infosys` returns only `.NS`/`.BO` listings; the server rejects other tickers
- **Confirmed by:** 🔍 Symbol search offers non-Indian listings (e.g. `INFY` on NYSE), and Yahoo prices are used as-is. A USD stock at $18 counts as ₹18.
- **Fix:** Read `currency` from the quote and convert with USDINR (or restrict search to `.NS` / `.BO`).

#### CALC-08 · Bond and "Other" holdings linked to a live price can never record units
- **Status:** ✅ Fixed · code review: units and price inputs appear for any holding linked to a price
- **Confirmed by:** 🔍 `SOURCES_FOR_TYPE` allows `bond → yahoo` and `other → yahoo/mfapi`, but `UNIT_PRICED_TYPES` is only `mf`, `stock` and `gold` (`types.ts:58`). The snapshot form shows no units/price inputs for them, so they show "no units recorded" forever. "Fetch latest prices" also counts them as "filled" without saving anything.
- **Fix:** Show units/price for any linked holding.

#### CALC-09 · Daily capture ignores the price's own date, so fund moves land on the wrong day
- **Status:** ✅ Fixed · script: a NAV dated yesterday corrects yesterday's row; today shows no phantom move
- **Confirmed by:** 🔍 plus runtime evidence: a Parag Parikh NAV dated **11 Sep** was stored as the **15 Sep** live value.
- **Where:** `captureToday` always writes under `todayIst()` (`daily.ts:61`); backfill keys by the NAV date.
- **What happens:** Funds show a 0 move on the day and their moves are shifted one day later than stocks and the benchmark. Alerts and attribution blame the wrong day.
- **Fix:** Store under `lp.priceDate` (or mark the row stale when `priceDate < today`).

### UI & UX

#### UI-01 · Whitespace-only names crash to the error page and lose the form
- **Status:** ✅ Fixed · browser test: whitespace holding name and profile rename show inline messages
- **Confirmed by:** ✅ Holding name `"   "` and profile rename `"   "` both passed the browser's `required` check. The server threw ("Name is required", "Profile name is required") and showed "Something went wrong".
- **Fix:** Return validation errors via `useActionState` (or `redirect` with a message) instead of `throw`, and trim on the client.

#### UI-02 · In production, an expired session shows "Something went wrong" instead of "Sign in again"
- **Status:** ✅ Fixed · browser test: session cleared, then Archive → redirected to the sign-in page
- **Confirmed by:** ✅ The session cookie was cleared and a server action (Archive) triggered → generic error screen, with a 500 and minified React error #441 in the console.
- **Where:** `src/app/(app)/error.tsx` matches `error.message`, which production builds redact.
- **Fix:** Catch `AccessError` in actions and pages and `redirect("/login")`, or match on `digest`.

#### UI-03 · "Open month" crashes in Safari/Firefox desktop
- **Status:** ✅ Fixed · browser test: free-text month shows "isn't a valid month"
- **Confirmed by:** 🔍 `<input type="month">` falls back to a plain text box there. Any other format makes `createSnapshot` throw, which lands on the error page.
- **Fix:** Add `pattern` and a placeholder, and redirect back with an error instead of throwing.

#### UI-04 · Settings number fields reject valid values
- **Status:** ✅ Fixed · browser test: ₹62,500 and 12.5% save
- **Confirmed by:** 🔍 `step={1000}` blocks monthly expenses of ₹62,500; `step={1}` blocks a 12.5% target (the server accepts both).
- **Fix:** `step="any"`.

#### UI-05 · Pressing Enter in the ticker/fund search saves the holding unlinked
- **Status:** ✅ Fixed · browser test: Enter in the ticker search stays on the form
- **Confirmed by:** 🔍 The search input sits inside the holding `<form>` with no Enter handling. It also has no label, and "No matches." flashes during the debounce.
- **Fix:** `preventDefault` on Enter (or pick the first result), add `aria-label`, and hide "No matches" while a search is pending.

---

## ⚪ Low

### Security hardening
| ID | Issue | Confirmed by | Suggested fix | Status |
|---|---|---|---|---|
| SEC-07 | Unlock token carries over to a new profile created with the same name (same slug id) | 🔍 | Bind the token to `createdAt` / PIN hash, or randomise ids | ✅ code review: unlock tokens are bound to the PIN hash and the profile's `createdAt` |
| SEC-08 | `/api/prices` and `/api/daily` POSTs can be triggered from any other `localhost:*` page (SameSite ignores ports), and cookies are sent to every local port | 🔍 | Check `Origin` vs `Host` in POST handlers; serve on a dedicated hostname | ✅ browser test: cross-origin POSTs to `/api/daily` and `/api/prices` → 403 |
| SEC-09 | Scheduler can recreate a just-deleted profile's `.db` file (it snapshots the profile list, then awaits the network) | 🔍 | Re-check the registry before `dbForProfile`; refuse to open unknown ids | ✅ script: `dbForProfile` refuses a deleted profile and doesn't recreate its file |
| SEC-10 | `/settings?tg=<text>` shows attacker-chosen text in a red "Telegram error" banner (phishing via link) | 🔍 | Redirect with a fixed code; keep details server-side | ✅ browser test: `?tg=<text>` isn't reflected |
| SEC-11 | Loose validation: `dailyTime=99:99` silently disables the daily job; negative values and invested amounts accepted; targets can total >100% | 🔍 | Range-check HH/MM, money ≥ 0, targets ≤ 100 | ✅ browser test: `99:99` rejected; code review: amounts ≥ 0, targets ≤ 100% each and in total |
| SEC-12 | Login page pre-fills the account username for anyone who opens it | ✅ | Don't pre-fill (or make it opt-in) | ✅ browser test: login username is empty |
| SEC-13 | Telegram bot token is rendered in plain text into the Settings page | 🔍 | Show a masked value; only overwrite when a new one is entered | ✅ browser test: the token never appears in the Settings HTML |
| SEC-14 | No change-password UI (`changePassword()` exists but isn't used); a corrupted `auth.json` silently resets the account, letting anyone sign up | 🔍 | Add the UI; refuse to start on a corrupt auth file | ✅ script: a corrupt `auth.json` is refused; Change password added under Profiles → Account |
| SEC-15 | While the active profile is locked, every route (including `/profiles`) shows only the PIN screen; profiles can only be managed after switching via the sidebar | ✅ | Allow `/profiles` (without data) when locked | ✅ browser test: /profiles works while the active profile is locked |

### Data & calculations
| ID | Issue | Confirmed by | Suggested fix | Status |
|---|---|---|---|---|
| DATA-05 | Months far in the future (e.g. `/snapshots/2031-01`) can be opened and saved; XIRR and "stale" logic then misbehave | ✅ | Reject months after the current one | ✅ browser test: `/snapshots/2031-01` says the month hasn't started; a forced submit is refused |
| CALC-10 | Gold ₹/g "day change" ignores the USD/INR move; if `USDINR=X` is missing, the gold tile stores USD/oz as ₹/g | 🔍 | Combine `(1+g)(1+fx)−1`; skip the gold tile without FX | ✅ script: gold history stored in ₹/g (₹13,360); code review: FX-combined day change, skipped without FX |
| CALC-11 | Attribution table footer % divides by only the holdings that moved; the "Share" column doesn't sum to 100% with mixed signs | 🔍 | Use the full portfolio value on the start date; use gross-move shares | ✅ code review |
| CALC-12 | `currentMonth()` uses server local time while everything else uses IST | 🔍 | `todayIst().slice(0, 7)` | ✅ script |
| CALC-13 | XIRR returns blank for losses worse than −99%/yr (bisection lower bound −0.99) | 🧪 | Extend the lower bound or show "< −99%" | ✅ script |
| CALC-14 | A feed reporting `dayChangePct = −100` makes `dayChange = Infinity` | 🧪 | Guard `1 + pct/100 ≤ 0` | ✅ script |
| CALC-15 | Overlap insight flags "Mirae Large & Midcap" and "HDFC Mid Cap" as the same exposure | 🧪 | Tighten the patterns; exclude "large & mid" | ✅ script (both cases) |
| CALC-16 | Allocation card uses snapshot values while the treemap and weights use live values, so percentages differ on the same page | 🔍 | Use one basis (live when available) | ✅ code review |

### Formatting & copy
| ID | Issue | Confirmed by | Suggested fix | Status |
|---|---|---|---|---|
| FMT-01 | `inrCompact` boundaries: 99,999.99 → "₹100K" (should be ₹1L); 99,99,999 → "₹100L" (should be ₹1Cr) | 🧪 | Round first, then pick the unit | ✅ script |
| FMT-02 | Signed zeros shown: "+₹0", "−0.0%", "▲ +₹0 (+0.0%)" | 🧪 ✅ | Treat values under the display precision as 0 | ✅ script + browser test |
| FMT-03 | SIP alert ordinals are always "th": "21th", "22th", "23th" | 🧪 | Proper ordinal helper | ✅ script |
| FMT-04 | Stale-price alert says "2 day ago" for 36–47 h | 🧪 | Compute days once for number and plural | ✅ script |
| FMT-05 | "What moved your portfolio" axis labels the zero line **₹111** (asymmetric tick generation) | ✅ | Explicit symmetric ticks including 0 | ✅ browser test: zero tick reads ₹0, ticks symmetric |
| FMT-06 | % axis on the holding bars rounds to duplicates ("+1%", "+1%") for sub-1% domains | 🔍 | Choose decimals from domain size | ✅ browser test: Overview axes read −100% −50% 0% +50% +100% and −10% … +10% |
| FMT-07 | "Sept" in time labels vs "Sep" elsewhere; drawdown alert shows a raw ISO date (`2026-08-26`) | ✅ | Use one date formatter | ✅ script |

### UI & UX
| ID | Issue | Confirmed by | Suggested fix | Status |
|---|---|---|---|---|
| UI-06 | Daily chart is blank when the selected range has a single point (e.g. 1W after a 10-day gap) | 🔍 | Empty state when `rows.length < 2` | ✅ code review |
| UI-07 | Overview says "fetching live prices…" forever when a holding is linked but has no units | 🔍 | Say "add units to see live value" | ✅ code review |
| UI-08 | Lock-screen error ("Incorrect PIN") carries over to another profile after switching | 🔍 | `<PinGate key={active.id}>` | ✅ code review |
| UI-09 | Change PIN during lockout says "Current PIN is incorrect" even for the right PIN, and escalates the backoff | 🔍 | Separate lockout message; don't record a failure while locked | ✅ code review |
| UI-10 | Forms clear what you typed on error (signup mismatch; new profile PIN error drops the name) | 🔍 | Return submitted values in action state | ✅ browser test: other fields kept after a validation error |
| UI-11 | Equity-mix colours are hard-coded hex (no dark variants; pale blue has low contrast) | 🔍 | Add colour tokens | ✅ code review |
| UI-12 | iOS home-screen mode: status bar overlaps the header (`black-translucent` without safe-area padding) | 🔍 | `viewportFit: "cover"` + `env(safe-area-inset-top)` | ✅ code review |
| UI-13 | Profiles page always shows `data/<file>`, which is wrong when `PEAK_DATA_DIR` is set | 🔍 | Show `profilePath(p)` | ✅ code review |
| UI-14 | Duplicate holding names cause React key collisions in charts and tables; sparkline gradient id `sparkfill` isn't unique | 🔍 | Key by id; `useId()` for gradients | ✅ code review |
| UI-15 | Monthly updates: the month `<input>` has no label | ✅ | `aria-label="Month"` | ✅ code review |
| UI-16 | Mobile header has no Lock button; profile switcher has no arrow-key navigation | 🔍 | Add Lock to mobile; roving focus in listbox | ✅ browser test: arrow keys and Escape; code review: Lock button in the mobile header |

### Build, operations & docs
| ID | Issue | Confirmed by | Suggested fix | Status |
|---|---|---|---|---|
| OPS-01 | Server logs `⨯ Error: locked / no-session / no-account` on every gated page view (pages still render under the gating layout) | ✅ | Check access in the page before calling `activeDb`, or silence expected errors | ✅ server log: 0 `⨯` errors across the full browser run, locked views included |
| OPS-02 | `next build` warns the whole project is traced into the server bundle because of the dynamic data path in `profiles.ts` | ✅ | Add `/*turbopackIgnore: true*/` or scope the path | ✅ `next build` completes with no warnings |
| OPS-03 | `npm run typecheck` fails with stale `.next/types` after route changes until `next typegen` runs | ✅ | `"typecheck": "next typegen && tsc --noEmit"` | ✅ `npm run typecheck` runs `next typegen` first |
| OPS-04 | Default Next.js favicon; every page has the same `<title>` | ✅ | App icon + per-page `metadata.title` | ✅ build serves `/icon.png`; code review: per-page titles |
| DOC-01 | README: "No accounts, no network calls" (both false now); "tick Start with demo data" (now "Demo profile"); monthly routine step 3 says "Dashboard" (now "Overview"). CLAUDE.md lists only two API routes (there are three) | 🔍 | Update docs | ✅ README and CLAUDE.md updated |

---

## Checked and working

- **Auth gating:** fresh install → `/signup`; signed out → pages redirect to `/login`; `/api/prices` and `/api/daily` return 401 when signed out or locked.
- **No data leak for locked profiles:** a canary holding name was absent from HTML **and** RSC payloads of 6 routes while locked (SEC-01 is about PIN hashes, not portfolio data).
- **Routing:** `/holdings/999999/edit`, `/holdings/abc/edit`, `/snapshots/2026-13`, `/snapshots/../../etc` and unknown routes all return 404.
- **PIN flows:** set PIN (mismatch rejected), wrong PIN rejected, lock and unlock, relock after sign-out and sign-in.
- **Login lockout** engages after 5 failures (but see SEC-06).
- **Mobile, 390 px, dark mode:** no horizontal overflow on Today, Overview, Holdings, Add holding, Monthly updates, a month sheet, Settings or Profiles.
- **Static checks:** `tsc` and `eslint` clean; `next build` succeeded with one warning (OPS-02), which is now fixed.
- **Checked, not a bug:** the demo showed "TCS jumped 5.0% today". Yahoo confirms +4.96% for 15 Sep, so the live figure is correct.
