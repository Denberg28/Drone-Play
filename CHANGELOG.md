# Changelog

All notable changes to **Drone Build** (formerly Drone Play, package `com.denberg28.droneplay`) are documented in this file.

## [0.11.0-mvp] - 2027-01-02 (Test Candidate)

### Fixed & Enhanced — 3D Obstacle-Aware FPV Cable Router (Zero PCB Piercing) & Perfectly Sized Safe-Zone App Logo
- **True 3D Obstacle-Aware FPV Cable Routing Engine (`web/src/scene/wireRouter3D.ts`):**
  - Eliminated unrealistic PCB/component wire piercing across both **Spread** and **Stack** views by modeling every visible 3D component (`fc`, `esc`, `battery`, `cap`, `camera`, `vtx`, `elrs`, `gps`, `servo`, `motor1–4`) plus all 4 M3 brass stack standoffs as solid 3D keep-out volumes (`ObstacleBox`) with slab-method segment intersection detection and real-world perimeter detouring.
  - **Flat Rear XT60 & Low-ESR Cap Power Corridor:** `battery|esc` and `cap|esc` leads now exit horizontally straight back at ESC height (`y ≈ 0.54`) strictly *below* the stacked FC PCB (`y = 1.34`) before rising gently behind the stack—zero FC piercing and zero collision with the 8-pin ribbon.
  - **Open Inter-Board Air-Gap Tunnel for `ESC ↔ FC` JST-SH Ribbon:** In Stack view, all 8 JST-SH wires (`T·C·S4·S3·S2·S1·+·-`) rise cleanly off the ESC front pads into the open inter-board air cavity (`y ≈ 0.96`, strictly above ESC & XT60 leads and strictly below FC underside, inside the 4 brass standoffs), exit cleanly behind the FC rear edge, and curl up onto the FC header with zero ESC or FC piercing.
  - **Stack Rear-Deck Clearance & Deterministic 3D Collision Verification:** Refined VTX (`z = 4.15`), GPS rear mast (`z = 4.05`), and Battery (`z = 6.6`) Stack clearances and added automated 3D geometric collision unit tests (`web/src/scene/wireRouter3D.test.ts`) mathematically proving **0 PCB/component penetrations** across the full 13-part Master Build in both Spread and Stack views.
- **Redesigned Simplistic, Perfectly Symmetrical Safe-Zone App Logo:**
  - Redesigned `ic_launcher_foreground.xml` strictly inside Google's Android Adaptive Icon **`66dp` safe-zone circle** (max outer stroke radius `27.0dp < 33dp` safe radius around `(54, 54)`), fixing corner clipping of the 4 outer motor rings on Circle, Squircle, Rounded-Square, and APK installer icons.
  - Balanced exact 4-way geometric symmetry: rounded `16×16dp` central FC PCB with centered forward chevron, four `45°` arms, and four `5.2dp` brushless motor stator rings + centered `1.7dp` shaft hubs in crisp `#FFFFFF` on `#0F2A52` Dark Blue.
  - Synchronized the web favicon SVG and top-left HUD brand mark in `web/index.html` to match the redesigned symmetrical emblem.

## [0.10.0-mvp] - 2027-01-02 (Test Candidate)

### Added & Improved — Betaflight 4.5.1 Studio, Virtual MSP v1/v2 FC & Live `app.betaflight.com` Bridge + Anti-Overlap Spread-to-Stack Cable Management
- **Shared Virtual Betaflight 4.5.1 MSP v1/v2 Flight Controller & CLI Engine (`web/src/sim/virtualMspFc.ts`):**
  - Implemented a pure, deterministic binary **MSP v1 (`$M<` / `$M>`)** & **MSP v2 (`$X<` / `$X>`)** responder (`MSP_API_VERSION` 1.46, `MSP_FC_VARIANT` `BTFL`, `MSP_FC_VERSION` `4.5.1`, `MSP_BOARD_INFO`, `MSP_STATUS_EX` with real Arming Disable Flags, `MSP_CF_SERIAL_CONFIG` & `MSP2_COMMON_SERIAL_CONFIG`, `MSP_RX_CONFIG`, `MSP_RC`, `MSP_MODE_RANGES`, `MSP_MOTOR`, `MSP_SET_MOTOR`, `MSP_RAW_GPS`, `MSP_ANALOG`, `MSP_BATTERY_STATE`, `MSP_EEPROM_WRITE`, `MSP_REBOOT`) plus authentic **`#` CLI shell mode**.
  - Added working Betaflight CLI commands (`help`, `version`, `status`, `diff`, `diff all`, `serial`, `resource`, `set ...`, `feature ...`, `aux ...`, `defaults`, `save`) and **Copy / Import `diff all`** so real quad configs can be pasted directly into the sandbox.
- **Draggable & Minimizable 9-Tab Betaflight 4.5.1 Studio + BF Mini-Bar:**
  - Replaced the blocking modal with a floating, touch/mouse-draggable **Betaflight Studio (`#bf-studio-dock`)** and a compact **`BF 4.5` Mini-Bar** (`USB-C`, `M1–M4` motor blips, `STOP`, `⤢ Expand`) so builders can watch 3D motors spin live right beneath Betaflight.
  - Added 9 live-linked tabs: **`Setup`** (Arming Disable Flags, Acc Calibrate, Defaults), **`Ports`** (USB VCP lock + UART conflict guard), **`Power`** (live 4S/6S ADC voltage, current, cap ripple), **`Receiver`** (live `AETR` bars + interactive Virtual Radio Sticks & `AUX1–AUX4` switches), **`Modes`**, **`Motors`** (mandatory *"Props are OFF"* safety switch + **Master & M1–M4 live sliders** spinning individual 3D motors & tripping `1A`/`2A` Smoke Stopper under load), **`GPS/OSD`** (live Betaflight OSD goggle preview + SmartAudio VTX), **`CLI`**, and **`⚡ Live Link`** (built-in MSP Handshake self-test + live RX/TX hex packet inspector).
- **Live Link to Actual `app.betaflight.com` (`MspBridgeServer.kt` + `scripts/msp-ws-relay.mjs`):**
  - Built a zero-dependency Kotlin local **RFC 6455 WebSocket + Raw TCP MSP Bridge** (`MspBridgeServer.kt`, port `5761`) wired into `MainActivity.kt`: defaults to **`127.0.0.1` loopback** (for Chrome split-screen `app.betaflight.com` → `ws://127.0.0.1:5761/serial`) with an opt-in **LAN Wi-Fi** toggle (`tcp://<ip>:5761` / `ws://<ip>:5761/serial`) to link a laptop browser or Betaflight Desktop/Mobile app live to the phone's 3D quad.
  - Added `android.permission.INTERNET` strictly for local loopback/LAN MSP socket binding while keeping WebView 100% offline via `OfflineAssetPolicy`.
  - Included zero-dependency `scripts/msp-ws-relay.mjs` for desktop browser users linking `app.betaflight.com` locally.
- **Realistic 3D USB-C Cable Plug & `4V5` vs. `9V` Power Behavior:**
  - Added a 3D USB-C cable (`DroneWorkbench3D.setUsbConnected`) snapping into the FC port: plugging **USB-C only** powers the FC `5V` & `4V5` rails (bringing ELRS & GPS online in Betaflight) while keeping `VBAT` at `0.00V`, `9V` VTX OFF, and motors locked until LiPo is plugged in.
- **Improved Wiring Overlaps, Cable Management & Smooth Spread-to-Stack Transitions:**
  - Upgraded `DroneWorkbench3D` wire routing to **pair-grouped parallel non-overlapping ribbon lanes** with dedicated vertical elevation tiers per subsystem (`power`, `motor`, `esc-fc`, `camera`, `servo`, `elrs`, `vtx`, `gps`), automatic matte-black **cable-tie bundle collars**, and smooth continuous **`stackBlend`** interpolation where the 8-pin `FC↔ESC` harness folds cleanly out the rear stack edge (instead of clipping through the FC PCB!).
  - Relocated **M10 GPS** `stackPos` onto an elevated rear TPU mast (`x: -2.05, y: 2.15, z: 3.55`) to eliminate physical overlap with the front FPV camera in Stack view.

## [0.9.0-mvp] - 2026-12-31 (Test Candidate)

### Added & Improved — Draggable & Minimizable UNI-T UT136B+ Mini-LCD Strip + Independent `+`/`−` 3D Probes
- **Independent `+` Red & `−` Black Probe Selection (No Unwanted Auto-Swap):**
  - Locked the active probe (`+ RED` or `− BLK`, clearly badged `MOVE` vs. `HOLD`) across consecutive pad taps once both probes are placed, letting technicians pin `− BLK` on `GND` and walk `+ RED` across `VBAT` → `9V` → `5V` → `3V3` without the black lead jumping. Initial placement still auto-advances once when the opposite lead is unplaced.
  - Added direct **tap-on-3D-probe selection** (`onMeterProbeTap` in `DroneWorkbench3D.ts`) with invisible cylinder hit zones around each 3D probe handle and a glowing **3D selection collar ring** (`#facc15` yellow on `+ RED`, `#38bdf8` cyan on `− BLK`) showing which lead will move on the next pad tap.
- **Draggable Multimeter Popup Window (Touch & Mouse):**
  - Added smooth pointer-capture dragging (`setPointerCapture`) on both the full UT136B+ top header (`#ut-drag-handle`) and the minimized Mini-LCD drag grip (`#ut-mini-drag-handle`), automatically ignoring button taps inside the header and clamping coordinates safely inside the viewport on drag, expand/minimize, and screen rotation/resize.
- **Minimized "Mini-LCD Strip" Mode (`−` / `⤢`):**
  - Added a one-tap **`−` Minimize** button on the full UT136B+ faceplate that collapses the meter into a compact **`274×77px`** red-holster **Mini-LCD Strip** (`#ut-mini-bar`) keeping almost the entire 3D workbench visible while probing.
  - The Mini-LCD Strip exposes only the essential live probing controls: live LCD readout (`#ut-mini-lcd` with backlight/danger styling), one-tap **`V⎓`** (DC Volts) and **`🔊`** (Continuity) mode buttons, independent **`+`** / **`−`** probe selector pills showing active pad names, **`⤢` Expand**, and **`✕` Close**.

## [0.8.0-mvp] - 2026-12-30 (Test Candidate)

### Added — Betaflight Configurator Companion, 4S/6S LiPo + Low-ESR 1000µF Capacitor, AWG Ampacity, 1A/2A/OFF Smoke Stopper & Blind Certification Exam Mode
- **Betaflight Configurator Companion (`⚙ BF` — `Ports` · `Receiver` · `Motors` · `Modes`):**
  - **`Ports`:** Configure `Serial RX` UART, `GPS (UBLOX)` UART, and `VTX SmartAudio` UART validated directly against the active Flight Controller board's real physical UARTs (`SpeedyBee F405 V4`: `UART2`/`6`/`1`, `SpeedyBee F405 WING APP`: `UART1`/`3`/`2`, `TBS Lucid H7 Wing`: `UART6`/`2`/`1`).
  - **`Receiver`:** Select `CRSF (ELRS)` vs. `SBUS` / `IBUS` with live `THROTTLE`, `AUX1 ARM`, and `AUX2 PAN` channel bars.
  - **`Motors`:** Switch **`Props-In`** vs. **`Props-Out`** layout and toggle per-motor **`FW Direction: NORMAL / REVERSED`** (`M1–M4`) — combining physical 3-phase wire swap parity with Betaflight/BLHeli_S software reversal (`effectiveFlip = hardwareReversed !== softwareReversed`) so swapped motor wires can be corrected in firmware without desoldering!
  - **`Modes`:** Enable `ARM (AUX1)`, `BEEPER (AUX3)`, and `GPS RESCUE (AUX4)` with live readiness status chips (`PORTS · CRSF · MOTORS · ARM`) and `Save & Reboot FC`.
- **Selectable 4S (`16.8V`) vs. 6S (`25.2V`) LiPo Pack & Low-ESR `1000µF 35V` Electrolytic Capacitor:**
  - Added a 13th interactive 3D hardware component (`cap`): horizontal black anodized `1000µF 35V` Low-ESR radial capacitor with brushed aluminum vent cap, crisp white negative stripe (`CAP−` / `CAP+`), and tinned copper leads.
  - Added one-tap **`4S PACK ⇄ 6S PACK`** toggle in the telemetry strip and Hardware Boards modal, updating the 3D LiPo badge (`4S 16.8V` ↔ `6S 25.2V`) and live UNI-T UT136B+ `V⎓ DC` readings (`25.20 V` on 6S).
  - Enforced real-world polarized capacitor safety: reversing `CAP+`/`CAP−` triggers a critical `REVERSE_POLARITY` fault (pops cap), while running a **6S (`25.2V`)** pack without the Low-ESR capacitor wired across `ESC BAT+/BAT−` raises a `CAPACITOR_MISSING` voltage-spike warning.
- **Wire Gauge (`12 AWG` / `18 AWG` / `28 AWG`) Ampacity & Selectable VIFLY Smoke Stopper (`1A` / `2A` / `OFF`):**
  - Added a compact **`12G | 18G | 28G`** wire gauge selector in the bottom dock / landscape right studio rail that auto-selects the recommended gauge on first pad tap and scales 3D wire thickness (`0.095` / `0.068` / `0.044`).
  - Enforced `WIRE_UNDERSIZED` fault checks: using thin `28 AWG` signal wire on main `XT60`/ESC battery leads triggers a critical overheat fault, and `28 AWG` on brushless motor phases triggers a warning.
  - Upgraded the Smoke Stopper to cycle **`Stopper: 1A`** (ultra-safe first plug-in — trips safely if live motor draw exceeds `1.2 A`) → **`Stopper: 2A`** (bench idle motor test — trips on critical shorts or high throttle > `3.5 A`) → **`Stopper: OFF`** (direct LiPo).
- **Blind Certification Exam Mode (`Exam` Tier — 3 Timed Blind Exams):**
  - Added **3 Blind Certification Exams** (`Blind Exam I: Short, Cap & AWG Audit`, `Blind Exam II: Betaflight & Motor Setup`, and `Blind Master Exam III: 6S Freestyle Cert`) with Exam I unlocked immediately and sequential unlocking on pass (≥ `80%`).
  - In Blind Exam Mode, 3D red fault glows, pad fault rings, spoiler fault cards, and free Guide Hints are **disabled** so technicians must diagnose faults authentically using the **UNI-T UT136B+** (`🔊 Cont`, `▶| Diode`, `Ω`, `V⎓ DC`), visual AWG thickness inspection, BLHeli motor beeps, and Betaflight Configurator — tracked by a live Exam Timer, Score (`0–100%`), and `Submit Exam` certification grading.

## [0.7.0-mvp] - 2026-12-30 (Test Candidate)

### Added & Fixed — Interactive UNI-T UT136B+ Multimeter (+/− 3D Probes), Landscape CAD Studio Layout & Zero-Fog Zoom
- **Authentic Interactive UNI-T UT136B+ Digital Multimeter with 3D `+` Red & `−` Black Test Probes:**
  - Added a realistic red-holster **UNI-T UT136B+** floating instrument (`#ut136b-dock`) with a 4000-count green-grey LCD, **`☀ BL`** LCD backlight, **`HOLD`** freeze, yellow **`SELECT`** button, rotary dial (`OFF` · `V⎓ DC` · `🔊/Ω/▶|`), and **`10A` / `COM` / `VΩmA`** banana jack bar.
  - Added physical **3D needle-tip Red (`+`) and Black (`−`) multimeter test probes** (`DroneWorkbench3D.setMultimeterProbes`) that land directly on tapped solder pads with pad highlight rings, **`⇄ Swap ±`**, **`⚡ XT60`** quick-check, and **`Clear`** controls.
  - Implemented deterministic electrical probing in `measureWithMultimeter`:
    - **`🔊 Continuity (<50 Ω)`:** Brief 75ms ESC bulk capacitor charge chirp → `OL` on a clean unpowered power bus (satisfying the level Continuity objective!), continuous 2.4kHz buzzer (`0.2 Ω`) on dead shorts or same traces, `0.3 Ω` motor stator winding continuity, and **`LIVE!`** safety alarm if used on an energized 4S LiPo.
    - **`V⎓ DC`:** Measures live signed voltage (`+16.80 V`, `-16.80 V` when leads are reversed, `+9.00 V`, `+5.00 V`, `+3.30 V`).
    - **`▶| Diode`:** Measures real ESC MOSFET / TVS body-diode drop (`0.482 V` when Red `+` on GND / Black `−` on VBAT vs. `OL` reverse blocking).
    - **`Ω Ohm`:** Auto-ranges `0.2 Ω` traces, `0.3 Ω` motor coils, `4.70 kΩ` I2C pull-ups, `12.4 kΩ` healthy power bus, and `OL MΩ`.
- **Professional Landscape Smartphone CAD Studio Layout:**
  - Collapsed the top ribbon into a single slim **`38px`** bar in landscape (`@media (orientation: landscape) and (max-height: 580px)`).
  - Relocated `.hud-bottom` off the bottom edge into a sleek **`148px` right-side vertical tool rail** (`Wire|Cut|Probe`, `Undo|Reset`, 4×2 wire color grid, `UNI-T UT136B+`, `Stopper: ON`, `POWER ON`), freeing ~90% of vertical screen height for the 3D workbench.
- **Fixed Greyed-Out Washout at Max Zoom-Out:**
  - Removed linear distance fog (`this.scene.fog = null`) and extended `camera.far` to `180` / `controls.maxDistance` to `64` so PCBs, silkscreen markings, and wires stay crisp and full-contrast at every zoom distance.

## [0.6.0-mvp] - 2026-12-30 (Test Candidate)

### Changed & Polished — Dark Blue & White Theme, Redesigned Minimalist Logo, 12 Corner Screw-Hole Pads & Swapped-Phase Motor Reversal
- **Dark Blue & White Engineering Theme (`#0F2A52` & `#FFFFFF`):**
  - Transitioned the entire web HUD ribbon, bottom thumb dock, modals, 3D blueprint drafting mat (`#eef3f9` with navy grid/border), and Android native chrome (`statusBarColor` `#0F2A52`, `windowBackground` `#EDF2F8`, `navigationBarColor` `#F4F7FB`) to a cohesive flat **Dark Blue & White** palette while preserving unmistakable electrical safety semantic colors (green safe/pass, amber warning/reversed, red short/smoke).
- **Updated Minimalist Application Logo:**
  - Redesigned the Android adaptive launcher icon (`ic_launcher_background.xml` in `#0F2A52`, `ic_launcher_foreground.xml` in pure `#FFFFFF`), web favicon SVG, and inline top-ribbon emblem with a crisp minimalist X-quadcopter, central Flight Controller PCB with 4 M3 corner pad dots, forward orientation chevron (`▲`), and 4 brushless motor hub rings.
- **Photo-Accurate Corner Pad Triplets Beside All 4 M3 Screw Holes (`G`, `5V`, `D1–D4`):**
  - Expanded the SpeedyBee F405 V4 corner layout to all **12 individual interactive corner pads** (61 interactive FC pads total) wrapping cleanly around every yellow M3 screw grommet in the exact physical PCB order: Top-Left `G · 5V · D4`, Top-Right `G · 5V · D2`, Bottom-Left `D3 · 5V · G`, and Bottom-Right `D1 · 5V · G`.
  - Bridged all 4 corner `5V` pads onto the shared FC 5V BEC rail and all 4 corner `G` pads onto the common FC ground plane so every corner `5V`/`G` pad safely powers LEDs, Servos, or peripherals while `D1–D4` remain 800kHz WS2812B LED data pads.
- **Real 3-Phase Brushless Motor Reversal When Wires Are Swapped:**
  - Updated `simulateCircuit` to compute each motor's exact 3-phase permutation parity (`actualDirection` and `directionReversed`): straight (`A-B-C`) and cyclic (`B-C-A` / `C-A-B`) wiring preserves Betaflight `expectedDirection`, while swapping **any 2 of the 3 motor phase wires** physically reverses the 3D brushless rotor spin (`CW ↻` ↔ `CCW ↺`), flips the 3D curved arrow ring into a dashed amber `REV` indicator, updates the 3D motor silkscreen badge (`M4 FL · CCW ↺ REV`), and highlights the HUD Motor Rotation cell in amber `REV` (`REVERSED PHASE!`).
- **Symmetrical Buttons, Text, Popups & Portrait Framing:**
  - Redesigned the top ribbon into a strict **2-row mobile / 1-row desktop** layout (zero orphan 3rd-row icons, uniform `30px` heights, left-aligned pickers with flush-right chevrons, and `tabular-nums` counters).
  - Redesigned the bottom thumb dock into **3 balanced strips**: `[Wire | Cut | Probe]` + `[Undo | Reset]` on Strip 1, `WIRE` + 7 full-width equal silicone swatches on Strip 2, and a strict 3-way centered `repeat(3, 1fr)` power action bar (`Continuity` | `Stopper: ON` | `POWER ON`) on Strip 3.
  - Polished all modal dialogs (`#modal-levels`, `#modal-boards`, `#modal-shop`, `#modal-reference`, `#modal-complete`) with non-collapsing `36px` single-row horizontally scrollable filter tabs, uniform right-aligned action buttons, equal 2-column completion actions, and a horizontally scrollable pinout table wrapper.
  - Made portrait 3D camera presets aspect-aware (`controls.maxDistance = 54`) so all 4 motors (`M1–M4`) and their `CW`/`CCW` rings frame symmetrically inside narrow `390×844` smartphones with zero side clipping.

## [0.5.0-mvp] - 2026-12-30 (Test Candidate)

### Fixed & Added — Full Pad Audit (Zero Dead Pads), RC Transmitter Exercises, CW/CCW Indicators & Master Build Reference
- **100% Interactive PCB Pad Audit (Zero Decorative Dead Pads):**
  - Converted every remaining pad on the **SpeedyBee F405 V4** (all 53 pads: corner RGB LEDs `D1–D4`, bottom-inner `5V`/`G`/`LED`/`BAT`/`BZ+`/`BZ-`, top-inner `R3`/`T3`/`G`/`M5–M8`/`TEL`/`SBUS`, top-outer `CC`/`R5`/`3V3`, bottom-outer `R1`/`SBUS`, rear `T`/`C`) and **BLS 55A ESC** (`T` Telemetry, `C` Current Sensor) into real interactive solder pads with non-overlapping dense-row tap targets.
  - Bridged all FC `5V`/`4V5` pads onto the shared 5V BEC rail, all FC `G`/`GND` pads onto the common ground plane, `BAT` onto VBAT, `T`/`TEL`/`R5` onto ESC Telemetry (UART5 RX), and both `SBUS` pads — so powering a 9g Servo (or Camera/ELRS/GPS) from ANY `5V` + ANY `G` pad works cleanly!
  - Added pad-specific electrical validation & Probe datasheets: Servo PWM works on dedicated `S9` and remappable `M5–M8`, while wiring Servo PWM to `D1–D4`, `LED`, `T`, `C`, `CC`, `BZ+`, `BZ-`, or `SBUS` explains why that pad cannot drive a 50Hz servo; bridging `5V` to `3V3` or wiring a 5V part to `BAT` triggers critical `OVERVOLTAGE`; swapping ESC `T`/`C` or wiring ELRS to `SBUS` flags clear warnings.
- **Interactive 2.4GHz RC Radio Transmitter & 2 New Transmitter Exercises:**
  - Added an in-HUD **RC Transmitter (ELRS 2.4G)** panel with **BIND TX ↔ RX** (live `LQ 100% · -42 dBm` telemetry), **ARM** safety switch, live **Throttle (`0–100%`)** scaling 3D rotor RPM and amp draw, **VTX SmartAudio** band/power cycling (`R1 25mW → R4 200mW → R8 800mW`), and **AUX2** servo pan control.
  - Added **Lvl 7 (`lvl-tx-bind` — Intermediate): RC Transmitter Bind & Throttle Test** and **Lvl 10 (`lvl-tx-control` — Advanced): Dual Transmitter Control (RC + VTX SmartAudio & Servo AUX)** (14 structured exercises total).
- **3D & HUD Motor Rotation Indicators (`CW ↻` / `CCW ↺`):**
  - Added crisp 3D curved directional arrow rings + `M1 RR · CW ↻`, `M2 FR · CCW ↺`, `M3 RL · CCW ↺`, `M4 FL · CW ↻` badges on every motor (turning green when spinning live and red on phase/signal faults), paired with a live HUD Motor Rotation grid.
- **Unlockable Full Connection Reference Sample (`ref-full-build`) & Master Pinout Sheet:**
  - Unlocks automatically once all **14 structured exercises** are completed (`areAllExercisesCompleted`).
  - Loads a complete, zero-fault, pre-wired 3D build of all 12 components (including ESC `T`/`C`, 4× motors, ELRS, M10 GPS+I2C, Analog Camera, 5.8GHz VTX+SmartAudio, and 9g Servo) PLUS a dynamic Excel-style **Master Pinout Chart** modal (`#modal-reference`) that adapts to the selected FC & GPS board for real-life building.

## [0.4.0-mvp] - 2026-12-30 (Test Candidate)

### Added — Analog FPV Camera, 5.8GHz VTX, 9g PWM Servo, Tiered Exercises & Expanded Store
- **App Rebrand & Minimalistic Logo:** Renamed display name to **Drone Build** (preserving `com.denberg28.droneplay` for seamless Android updates) with a crisp minimalistic white-on-`#217346` geometric quadcopter/PCB adaptive launcher icon and web favicon.
- **Fixed 30.5×30.5mm M3 Stack Hole Alignment & Corner LED Pads:** Unified Frame M3 standoffs, BLS 55A ESC grommets, and SpeedyBee F405 V4 grommets onto the exact `(±1.65, ±1.65)` bolt pattern with through-hole bores and top M3 hex locknuts. Added all 4 corner RGB LED strip pad triplets (`D4`, `D2`, `D3`, `D1`) beside every F405 V4 screw hole.
- **Analog FPV Camera & 5.8GHz VTX Transmitter:** Added 3D **1200TVL Micro Camera** (`5V`, `GND`, `VID → FC CAM`) and **5.8GHz TX800 VTX** (`9V`, `GND`, `VID → FC VTX`, `SA → FC T1`) with full electrical validation (`VIDEO_SIGNAL_ERROR`, `VTX_CONTROL_ERROR`, 9V-to-Camera overvoltage, reverse polarity, and missing ground).
- **9g PWM Servo Feature:** Added interactive 3D **MG90S 9g Micro Servo** (`5V`, `GND`, `PWM → FC S9`) with live animated horn sweep plus an in-HUD **Auto-Sweep / Manual `-60°..+60°` Slider** strip.
- **12 Categorized Exercises + Full Sandbox:** Expanded campaign to 12 structured exercises organized into **Beginner** (1–3), **Intermediate** (4–6), **Advanced** (7–9), and **Expert** (10–12) difficulty tiers with Excel-style filter tabs and tier badges, plus a 12-component **Sandbox Bench**.
- **18-Item Bench Shop (4 Categories):** Expanded store to 18 offline unlockables across **Workbench Mats** (5), **Brushless Motor Bells** (5), **M3 Stack Standoffs** (4), and **Silicone Stack Grommets** (4), all applied live in 3D.

## [0.3.1-mvp] - 2026-12-30 (Test Candidate)

### Changed — Flush PCB Copper Pads & Photo-Accurate SpeedyBee F405 V4 / BLS 55A Layouts
- **Flush Wafer-Thin ENIG Solder Pads:** Lowered all solder pads across FC, ESC, ELRS, GPS, and LiPo flush onto their PCB surfaces (`0.012` tall rectangular ENIG pads instead of raised `0.06` cylinders) so printed silkscreen markings stay 100% readable from any oblique or top-down camera angle.
- **Photo-Accurate SpeedyBee F405 V4 Top & Rear Layout:**
  - Full 10-pad top outer row (`5V · G · CAM · CC · R5 · 3V3 · G · 4V5 · R2 · T2`) and 10-pad top inner row (`R3 · T3 · G · M5 · M6 · M7 · M8 · TEL · S9 · SBUS`).
  - Full 11-pad bottom inner row (`SDA · SCL · 5V · G · LED · 5V · BAT · G · 5V · BZ+ · BZ-`) and 10-pad bottom outer row (`4V5 · G · T6 · R6 · 9V · G · VTX · T1 · R1 · SBUS`).
  - Rear 8-pin JST-SH ESC connector (`T · C · M4 · M3 · M2 · M1 · V · G`) aligned 1-to-1 straight above the BLS 55A ESC, plus authentic low-profile STM32F405 MCU, Bluetooth chip/antenna, `100` BEC inductor, BOOT button, USB-C on right edge, and `SpeedyBee` / `F405 V4` / `▲` markings.
- **Photo-Accurate SpeedyBee BLS 55A 4-in-1 ESC:**
  - Low-profile gunmetal aluminum heatsink (`55A · 4in1 · SpeedyBee`), 4 yellow mounting grommets with corner numbers (`4 · 2 · 3 · 1`), top 8-pin JST-SH harness (`T · C · S4 · S3 · S2 · S1 · + · -`), flush rectangular edge motor pads (`M1–M4`), and unobstructed bottom `BAT-` / `BAT+` pads with `(-)` / `(+)` polarity marks.

## [0.3.0-mvp] - 2026-12-30 (Test Candidate)

### Changed — Full Schematic Audit Fixes
- **SpeedyBee F405 V4 (Audited against official wiring diagram):**
  - Fixed top-right ELRS UART2 pad order to **`G · 4V5 · R2 · T2`** (`R2` left of `T2`).
  - Split bottom GPS pads into authentic staggered rows: inner **`SDA · SCL`** directly above outer **`4V5 · G · T6 · R6 · 9V`**.
  - Aligned bottom-rear ESC 8-pin header to **`M4 · M3 · M2 · M1 · BAT · GND`** matching the upright BLS 55A rainbow cable order.
  - Moved USB-C connector to the **RIGHT edge** matching the real PCB.
- **SpeedyBee F405 WING APP (Audited against physical PCB & Oscar Liang schematics):**
  - Top edge: **`9V · SCL · 4V5 · T3 · R3 · GND · SDA`** + top-center silver microSD slot.
  - Lower-left ELRS header beside yellow grommet: **`T1 · R1 · 4V5 · GND`**.
  - Bottom PWM header in exact left-to-right order **`S1 · S2 · S3 · S4`** + PDB **`BAT+ · GND`**.
- **SpeedyBee BLS 55A 4-in-1 ESC:**
  - Top ESC-to-FC bus updated to exact upright order **`S4 · S3 · S2 · S1 · VBAT · GND`** (1-to-1 straight under FC).
  - Fixed clipped center silkscreen with raised **`55A 4-IN-1`** aluminum heatsink plate above the MOSFETs.

### Changed — Flat Microsoft Excel-Style UI & On-Board PCB Silkscreens
- Replaced dark glass/pill styling with a flat, simplistic Microsoft Excel engineering aesthetic: `#217346` Excel green top ribbon, sharp `2px` corners, 1px `#d9d9d9` spreadsheet gridlines, light `#e6ebf0` drafting-sheet bench, and flat bottom worksheet-tab dock.
- Replaced all floating sprite pad tags with **flat printed-on-PCB silkscreen markings** laid flush directly onto each board surface beside its copper solder pads, just like actual flight controllers.

## [0.2.1-mvp] - 2026-12-30 (Test Candidate)

### Changed
- **Authentic SpeedyBee F405 V4 Pad Layout:** Matches the physical board diagram — Top-right ELRS UART2 (`GND · 4V5 · T2 · R2`), bottom-front GPS UART6 + I2C + VTX 9V (`SDA · SCL · G · 4V5 · T6 · R6 · 9V`), and bottom-rear ESC direct-solder bus (`GND · BAT · M1 · M2 · M3 · M4`).
- **Authentic SpeedyBee F405 WING APP Pad Layout:** Tall 52×32mm vertical PCB with yellow grommets, exact top GPS + VTX row (`9V · SCL · 4V5 · T3 · R3 · GND · SDA`), lower-center ELRS header row right above PWM outputs (`T1 · R1 · 4V5 · GND`), and bottom PDB + PWM bus (`G · BAT+ · S1 · S2 · S3 · S4`).
- **SpeedyBee BLS 55A 4-in-1 ESC Alignment:** Updated bottom XT60 polarity (`BAT-` left, `BAT+` right) and top ESC-to-FC harness (`GND · VBAT · S1 · S2 · S3 · S4`) to match the real BLS 55A silkscreen and align 1-to-1 straight under the FC.

## [0.2.0-mvp] - 2026-12-30 (Test Candidate)

### Added
- **Vertical Spine Board Arrangement (Spread View):** Top GPS (`HGLRC M10` / `Walksnail M10`) → Top FC + East ELRS RX → Mid 4-in-1 ESC flanked by 2 Left motors (`M4 FL`, `M3 RL`) and 2 Right motors (`M2 FR`, `M1 RR`) → Bottom 4S LiPo for clean straight parallel harnesses with zero diagonal crossovers.
- **Selectable Real-World FC & GPS Hardware (`Boards` selector, persisted offline):**
  - Flight Controllers: **SpeedyBee F405 V4** (`T2/R2`, `T6/R6`, `4V5`, `BAT`, `9V`), **SpeedyBee F405 WING APP** (`TX1/RX1`, `TX3/RX3`, `S1–S4`, `4V5`, `9V`), and **TBS Lucid H743 Wing** (`TX6/RX6`, `TX2/RX2`, `5V`, `M1–M4`, `9V`).
  - GPS + Compass Modules with authentic physical pin orders: **HGLRC M100-5883** (`SCL·SDA·RX·TX·5V·GND`) and **Walksnail WS-M181** (`TX·RX·GND·5V·SCL·SDA`).
  - Real `9V` VTX BEC rail overvoltage (`9.0V → 5.5V max`) and short-to-GND fault detection.
- **Option 1 Tap-to-Route Waypoints:** Tap Pad A, optionally tap 1–6 spots on the ESD bench mat to place grid-snapped bend waypoints (`CatmullRomCurve3`), and tap Pad B to solder custom-routed silicone wire harnesses (with `Undo Bend` and `Cancel`).
- **Realistic Brushless Motor Stator Beep Audio (`benchAudio.ts` + `🔔` button):** Bandpass-filtered harmonic stator tones distinguishing 3-tone ESC-only boot (missing FC/signal), full 5-tone BLHeli startup chime, stuttered motor phase-fault buzz, Betaflight DShot warning tones, and Smoke Stopper vs. Magic Smoke alarms.

### Fixed
- Eliminated portrait smartphone HUD overlap by moving the top header + collapsible mission panel into a non-overlapping flex stack (auto-collapsed on narrow screens `<= 680px`).
- Fixed 4S LiPo top-label z-fighting on mobile GPUs via raised silkscreen planes and `polygonOffset`.

## [0.1.0-mvp] - 2026-12-30 (Test Candidate / Draft PR)

### Added
- Deterministic FPV electrical circuit & fault simulation engine (`web/src/sim/`):
  - Full 5-inch FPV component catalog (`4S LiPo`, `45A 4-in-1 ESC`, `F722 FC`, `4× 2306 Brushless Motors`, `ELRS 2.4GHz RX`, `M10 GPS + Compass`).
  - Union-Find electrical netlist solver with internal PCB copper traces (ESC VBAT/GND bus, FC common ground plane and 5V BEC rail).
  - Pre-power Multimeter Continuity Test (`runContinuityCheck`) and live Smoke Stopper current-limiting vs. unprotected Magic Smoke simulation (`simulateCircuit`).
  - Fault detectors: `SHORT_CIRCUIT`, `REVERSE_POLARITY`, `OVERVOLTAGE`, `UART_CROSSOVER_ERROR`, `I2C_SWAP_ERROR`, `MOTOR_PHASE_ERROR`, `SIGNAL_MISMATCH`, `MISSING_GROUND`.
- Interactive 3D Three.js FPV workbench (`web/src/scene/DroneWorkbench3D.ts`):
  - Spread Bench View & Stacked 5" Carbon-Fiber Quad View morphing, top-down camera preset, touch-friendly solder pad hit targets, live rubberband preview, curved 3D silicone wires, spinning motors in Betaflight CW/CCW order, and 3D spark/smoke fault particles.
- Gamified exercises, coin rewards, technician ranks, guided wire hints, and offline Bench Shop (`web/src/game/`).
- Procedural offline Web Audio workbench cues (`web/src/audio/benchAudio.ts`) including BLHeli ESC startup chimes and multimeter continuity alarms.
- Native Kotlin Android shell (`android/`) with zero `INTERNET` permission, `WebViewAssetLoader` offline origin allowlist, `DronePlayAndroid` haptic feedback bridge, lifecycle WebGL pause/resume, and adaptive vector launcher icon.
- Automated Vitest + JUnit test suites and GitHub Actions CI workflow (`.github/workflows/ci.yml`).
