# Testing & QA Evidence — Drone Play

Aligned with `AGENTS.md` QA gates (A–F). Evidence labels distinguish **reviewed**, **build verified**, **simulator tested**, and **hardware tested**.

## 1. Automated Verification Commands

```bash
# Web TypeScript typecheck, electrical/game unit tests, and offline production bundle
cd web && npm ci && npm run typecheck && npm test && npm run build

# Sync offline bundle into Android assets
./scripts/sync-web-to-android.sh

# Android JVM unit tests and Debug APK assembly
cd android && gradle testDebugUnitTest assembleDebug --no-daemon
```

## 2. QA Gate Status (`v0.1.0-mvp`, branch `feat/drone-play-mvp`)

| Gate | Check | Status | Evidence Label | Observed Result |
| --- | --- | --- | --- | --- |
| A — Source/build | `web`: `tsc --noEmit` + `vite build` | **PASS** | build verified | 0 TS errors; offline dist bundle (`index.html`, CSS, JS — 153.10 kB gzipped). |
| A — Source/build | `android`: `gradle assembleDebug` | **PASS** | build verified | 0 warnings/errors; `app-debug.apk` (3.6 MB, SHA-256 `c524f11209e249896d7f3d60875b8df4415e875a2f34c66fb648748b918638d0`) verified via `unzip -l` to contain `assets/www/*` and zero `INTERNET` permission. |
| B — Behavior | `web`: `vitest run` (`circuitEngine.test.ts`, `levels.test.ts`) | **PASS** | simulator tested | 11/11 tests passed: clean full-quad hover, direct battery short (Continuity alarm + Smoke Stopper trip vs. Magic Smoke), reverse polarity, 16.8V overvoltage on 5V rail, UART TX/RX crossover error, I2C SDA/SCL swap, motor signal mismatch & cross-bank phase error, missing ground, 3-star scoring, level unlocks, and Bench Shop coin economy. |
| B — Behavior | `android`: `gradle testDebugUnitTest` (`DronePlayConfigTest.kt`) | **PASS** | build verified | Verified `OfflineAssetPolicy` allows only `https://appassets.androidplatform.net/assets/*` and rejects external HTTPS, HTTP, and `file://` URLs. |
| C — Regression | New MVP baseline (no prior release) | **N/A** | reviewed | Initial `v0.1.0-mvp` baseline; critical regression suite established in Vitest + JUnit + CI. |
| D — Integration | Browser 3D WebGL workbench verification (`vite preview`) | **PASS** | simulator tested | Verified 3D canvas rendering, zero console/page errors, Guide Hint pad highlights, Continuity Check banner + checklist update, Level Selector, Sandbox Bench (9 components), Spread ↔ Stack morphing, and Bench Shop modal. |
| E — Physical Device / HIL | Real Android smartphone install, touch raycasting, Airplane Mode offline test, vibration haptics, background/resume | **BLOCKED** | not tested (no physical Android handset in cloud VM) | Executable checklist below must pass on physical Android hardware before promoting beyond Test Candidate. |
| F — Delivery | Versioned Debug APK (`0.1.0-mvp`), CI workflow, install & rollback docs | **PASS** | build verified | Draft PR + GitHub Actions CI (`drone-play-debug-apk` artifact) ready for Test Candidate review; public release requires separate approval after Gate E. |

## 3. Physical Android Smartphone Validation Procedure (Gate E — Required Before Stable Release)

1. **Install in Airplane Mode:**
   - Install `app-debug.apk` on an Android 8.0+ (API 26–35) smartphone via `adb install -r app-debug.apk`.
   - Enable **Airplane Mode** (Wi-Fi & Mobile Data OFF) and launch **Drone Play**.
   - **Pass criterion:** App launches directly into the 3D ESD workbench with zero blank screen, zero network prompts, and crisp pad labels.
2. **Touch Wiring & Haptics:**
   - In Level 1, tap `LIPO+` → `BAT+`, `LIPO-` → `BAT-`, `ESC VBAT` → `FC VBAT`, `ESC GND` → `FC GND`.
   - Confirm tactile vibration ticks on pad tap/solder, smooth 1-finger orbit and 2-finger pinch zoom.
3. **Fault & Safety Habit Verification:**
   - Intentionally wire `BAT+` → `BAT-`, run **Continuity** (confirm alarm beep + failure banner), keep **Smoke Stopper ON**, tap **POWER ON** (confirm safe trip + fault haptic), then test **Smoke Stopper OFF** (confirm 3D sparks/smoke plume), cut the short, and complete Level 1 with 3★ (`+125 coins`).
4. **Offline Persistence & Lifecycle:**
   - Purchase a Bench Shop item, rotate the phone between portrait and landscape (confirm session does not reset), background the app for 10 seconds, resume, and force-close/relaunch (confirm coins, unlocked Level 2, and equipped cosmetic persist offline).
