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

## 2. QA Gate Status (`v0.10.0-mvp` — Drone Build, branch `feat/v0.10-betaflight-studio-msp-bridge`)

| Gate | Check | Status | Evidence Label | Observed Result |
| --- | --- | --- | --- | --- |
| A — Source/build | `web`: `tsc --noEmit` + `vite build` | **PASS** | build verified | 0 TS errors; offline dist bundle (`index.html` 33.12 kB, CSS 43.21 kB, JS 832.87 kB / 210.78 kB gzipped). |
| A — Source/build | `android`: `gradle assembleDebug` | **PASS** | build verified | 0 warnings/errors; `app-debug.apk` (`Drone Build`, `versionCode 12`, `0.10.0-mvp`, local SHA-256 `3093ae3d43e8ab5e260691d95f38aee5b750f24a008c39f68a5dfc235989f2c8`). |
| B — Behavior | `web`: `vitest run` (`circuitEngine.test.ts`, `virtualMspFc.test.ts`, `levels.test.ts`) | **PASS** | simulator tested | **29/29 tests passed** covering Virtual MSP v1/v2 binary framing, CLI `status`/`diff all` import, USB-C `4V5` power-only vs LiPo power, live individual Betaflight motor sliders + `1A` Smoke Stopper overcurrent trip, 6S + `1000µF 35V` cap, AWG ampacity, Blind Certification Exams, UT136B+ probing, and all 14 exercises + Master Reference. |
| B — Behavior | `android`: `gradle testDebugUnitTest` (`DronePlayConfigTest.kt`, `MspBridgeServerTest.kt`) | **PASS** | build verified | Verified `OfflineAssetPolicy` local-only WebView allowlist AND `MspBridgeServer` RFC 6455 WebSocket handshake, masked binary MSP relay, and raw TCP MSP bidirectional relay. |
| C — Regression | `v0.9.0-mvp` → `v0.10.0-mvp` compatibility | **PASS** | simulator tested | Package ID `com.denberg28.droneplay` preserved (`versionCode` 11 → 12); all `v0.9.0-mvp` UT136B+, Betaflight, Exam, and progression flows preserved. |
| D — Integration | Browser 3D WebGL visual & interactive QA (`844×390` Landscape — Stack Cable Routing, 3D USB-C & Betaflight 4.5.1 Studio) | **PASS** | simulator tested | 0 console/page errors; verified clean parallel wire lanes & zero overlap in `Stack` view (`final_step_223.png`), auto 3D USB-C cable plug-in, `Setup`/`Motors`/`GPS-OSD`/`CLI`/`⚡ Live Link` tabs, 7-frame binary MSP Handshake trace (`181B` reply), Minimize to `300×65` BF Mini-Bar, and exact `(+140px, +90px)` clamped drag. |
| E — Physical Device / HIL | Real Android smartphone validation (`v0.10.0-mvp` + Chrome `app.betaflight.com` live bridge) | **BLOCKED** | not tested on `v0.10.0-mvp` (`v0.6.0-mvp` tested by user on Android phone) | Verify `v0.10.0-mvp` on physical Android handset (offline bench + optional Chrome split-screen `app.betaflight.com` → `ws://127.0.0.1:5761/serial`) before stable release. |
| F — Delivery | Versioned Debug APK (`0.10.0-mvp`), GitHub Actions release pipeline | **PASS** | build verified | Automated `.github/workflows/release.yml` publishes `drone-play-v0.10.0-mvp-debug.apk` + `SHA256SUMS.txt` on tag push. |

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
