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

## 2. QA Gate Status (`v0.8.0-mvp` — Drone Build, branch `feat/v0.8-betaflight-6s-cap-awg-exam`)

| Gate | Check | Status | Evidence Label | Observed Result |
| --- | --- | --- | --- | --- |
| A — Source/build | `web`: `tsc --noEmit` + `vite build` | **PASS** | build verified | 0 TS errors; offline dist bundle (`index.html`, CSS, JS — 192.89 kB gzipped). |
| A — Source/build | `android`: `gradle assembleDebug` | **PASS** | build verified | 0 warnings/errors; `app-debug.apk` (`Drone Build`, `versionCode 10`, `0.8.0-mvp`, local SHA-256 `a9eac22c88f3bd957224ef14049bb794eadcb0ba423350d393dac27fa15d037b`). |
| B — Behavior | `web`: `vitest run` (`circuitEngine.test.ts`, `levels.test.ts`) | **PASS** | simulator tested | **25/25 tests passed** covering 6S (`25.20V`) + `1000µF 35V` Low-ESR capacitor polarity & missing-cap warning, `12`/`18`/`28 AWG` ampacity faults, `1A`/`2A`/`OFF` VIFLY smoke stopper live overcurrent trips, Betaflight `Ports`/`CRSF`/`Props-Out`/software motor reversal/`ARM`, 3 Blind Certification Exams, UNI-T UT136B+ probing, and all 14 exercises + Master Reference. |
| B — Behavior | `android`: `gradle testDebugUnitTest` (`DronePlayConfigTest.kt`) | **PASS** | build verified | Verified `OfflineAssetPolicy` local-only allowlist. |
| C — Regression | `v0.7.0-mvp` → `v0.8.0-mvp` compatibility | **PASS** | simulator tested | Package ID `com.denberg28.droneplay` preserved (`versionCode` 9 → 10); existing level IDs & offline `localStorage` state migrate cleanly with default 4S pack & empty `examResults`. |
| D — Integration | Browser 3D WebGL visual check (`844×390` Landscape — Blind Exam I, 3D Cap, AWG, Betaflight & UT136B+) | **PASS** | simulator tested | 0 console/page errors; visually verified `Exam` tab (3 Blind Exams), hidden spoiler faults & zero red glow in Blind Mode, `4S⇄6S` toggle, `1A/2A/OFF` stopper cycle, all 4 Betaflight Configurator tabs (`Ports`, `Receiver`, `Motors`, `Modes`), visible thin `28 AWG` vs thick `12 AWG` wires, 3D `1000µF 35V` capacitor, and live UNI-T UT136B+ `0.2 Ω` dead short alarm. |
| E — Physical Device / HIL | Real Android smartphone validation (`v0.8.0-mvp`) | **BLOCKED** | not tested on `v0.8.0-mvp` (`v0.6.0-mvp` tested by user on Android phone) | Re-verify `v0.8.0-mvp` on physical handset in both portrait & landscape before stable release. |
| F — Delivery | Versioned Debug APK (`0.8.0-mvp`), GitHub Actions release pipeline | **PASS** | build verified | Automated `.github/workflows/release.yml` publishes `drone-play-v0.8.0-mvp-debug.apk` + `SHA256SUMS.txt` on tag push. |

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
