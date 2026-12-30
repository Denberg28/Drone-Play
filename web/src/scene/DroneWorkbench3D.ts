import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  COMPONENT_BY_ID,
  DEFAULT_HARDWARE_SELECTION,
  FC_BOARD_PROFILES,
  getEffectivePadLabel,
  getEffectivePadLocalPos,
  GPS_MODULE_PROFILES,
  HARDWARE_CATALOG,
  PAD_BY_ID,
  WIRE_COLOR_HEX,
} from '../sim/hardwareCatalog';
import type {
  ComponentDef,
  ComponentId,
  HardwareSelection,
  PadDef,
  SimulationReport,
  Vec3,
  Wire,
  WireColor,
} from '../sim/types';

/* 3D — Interactive FPV Drone Workbench Renderer (Three.js)
   Supports:
   - Vertical Spine Spread layout (Top GPS -> FC + ELRS -> Mid ESC + 4 flanking motors -> Bottom LiPo)
   - Dynamic real-world FC/GPS profiles (SpeedyBee F405 V4, F405 WING APP, TBS Lucid H743 Wing;
     HGLRC M100-5883 and Walksnail WS-M181 with authentic pin orders)
   - Tap-to-Route multi-waypoint 3D silicone wires (CatmullRomCurve3)
   - Motor rotation + spark/smoke fault visualizations + z-fighting-free silkscreens. */

export type ViewLayout = 'spread' | 'stack';
export type BenchToolMode = 'wire' | 'cut' | 'probe';

export interface WorkbenchCallbacks {
  onPadTap: (padId: string) => void;
  onWireTap: (wireId: string) => void;
  onBenchWaypointTap: (point: Vec3) => void;
  onEmptyTap: () => void;
}

interface PadVisual {
  pad: PadDef;
  group: THREE.Group;
  metalMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  hitMesh: THREE.Mesh;
  labelMesh: THREE.Mesh;
}

interface WireVisual {
  wire: Wire;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
}

interface ParticleItem {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  age: number;
  maxAge: number;
  kind: 'spark' | 'smoke';
}

export class DroneWorkbench3D {
  private container: HTMLElement;
  private callbacks: WorkbenchCallbacks;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDownPos = new THREE.Vector2();
  private pointerMoved = false;

  private layout: ViewLayout = 'spread';
  private hardware: HardwareSelection = { ...DEFAULT_HARDWARE_SELECTION };
  private paused = false;
  private rafId: number | null = null;
  private clock = new THREE.Clock();

  private matMesh!: THREE.Mesh;
  private frameGroup!: THREE.Group;
  private componentGroups = new Map<ComponentId, THREE.Group>();
  private componentBodyGroups = new Map<ComponentId, THREE.Group>();
  private componentTargets = new Map<ComponentId, THREE.Vector3>();
  private motorRotors = new Map<ComponentId, THREE.Group>();
  private motorBellMaterials: THREE.MeshStandardMaterial[] = [];
  private statusLeds = new Map<string, THREE.MeshStandardMaterial>();
  private smokeShieldMesh!: THREE.Mesh;

  private padVisuals = new Map<string, PadVisual>();
  private padHitMeshes: THREE.Mesh[] = [];
  private wireVisuals = new Map<string, WireVisual>();
  private wireHitMeshes: THREE.Mesh[] = [];
  private wiresGroup = new THREE.Group();

  private waypointMarkersGroup = new THREE.Group();
  private previewLine: THREE.Line | null = null;
  private activeFromPadId: string | null = null;
  private activeWaypoints: Vec3[] = [];
  private activeWireColor: WireColor = 'red';
  private toolMode: BenchToolMode = 'wire';
  private highlightedPadIds = new Set<string>();
  private selectedWireId: string | null = null;

  private currentWires: Wire[] = [];
  private currentReport: SimulationReport | null = null;
  private visibleComponents = new Set<ComponentId>(HARDWARE_CATALOG.map((c) => c.id));

  private particlesGroup = new THREE.Group();
  private particles: ParticleItem[] = [];
  private particleSpawnAccum = 0;

  private sparkGeo = new THREE.SphereGeometry(0.08, 6, 6);
  private smokeGeo = new THREE.SphereGeometry(0.24, 8, 8);
  private waypointGeo = new THREE.SphereGeometry(0.14, 12, 12);
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: WorkbenchCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#dfe5ec');
    this.scene.fog = new THREE.Fog('#dfe5ec', 34, 64);

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 90);
    this.applyResponsiveCameraPreset('iso');

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 5.5;
    this.controls.maxDistance = 34;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.applyResponsiveCameraPreset('iso');

    this.setupLighting();
    this.buildWorkbenchSurface('#e6ebf0');
    this.buildCarbonFrame();
    this.buildAllHardwareComponents();
    this.scene.add(this.wiresGroup);
    this.scene.add(this.waypointMarkersGroup);
    this.scene.add(this.particlesGroup);
    this.buildSmokeStopperShield();

    this.bindPointerEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.startLoop();
  }

  private isPortraitViewport(): boolean {
    return this.container.clientHeight > this.container.clientWidth;
  }

  private applyResponsiveCameraPreset(preset: 'iso' | 'top'): void {
    const portrait = this.isPortraitViewport();
    if (preset === 'top') {
      this.camera.position.set(0, portrait ? 26.5 : 23.0, 0.6);
      if (this.controls) {
        this.controls.target.set(0, 0.2, 0.1);
        this.controls.update();
      }
      return;
    }

    if (portrait) {
      this.camera.position.set(0, 22.5, 13.8);
      if (this.controls) {
        this.controls.target.set(0, 0.2, 0.3);
        this.controls.update();
      }
    } else {
      this.camera.position.set(0.4, 18.2, 13.5);
      if (this.controls) {
        this.controls.target.set(0.4, 0.2, 0.1);
        this.controls.update();
      }
    }
  }

  /* 3D — Clean Bright Drafting Studio Lighting */
  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight('#ffffff', '#cbd5e1', 1.55);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight('#ffffff', 1.65);
    key.position.set(8, 18, 10);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 40;
    const d = 14;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight('#e2e8f0', 0.65);
    rim.position.set(-10, 9, -8);
    this.scene.add(rim);
  }

  private createMatTexture(baseHex: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 1024, 1024);

    const isDark = baseHex.toLowerCase().startsWith('#1');
    const gridStroke = isDark ? 'rgba(226, 232, 240, 0.08)' : 'rgba(100, 116, 139, 0.18)';
    const borderStroke = isDark ? 'rgba(226, 232, 240, 0.2)' : 'rgba(33, 115, 70, 0.45)';
    const labelColor = isDark ? 'rgba(226, 232, 240, 0.45)' : 'rgba(33, 115, 70, 0.72)';

    // Crisp Excel-style flat drafting gridlines
    ctx.strokeStyle = gridStroke;
    ctx.lineWidth = 1;
    for (let p = 48; p <= 976; p += 32) {
      ctx.beginPath();
      ctx.moveTo(p, 48);
      ctx.lineTo(p, 976);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(48, p);
      ctx.lineTo(976, p);
      ctx.stroke();
    }

    ctx.strokeStyle = borderStroke;
    ctx.lineWidth = 3;
    ctx.strokeRect(48, 48, 928, 928);

    ctx.fillStyle = labelColor;
    ctx.font = 'bold 18px monospace';
    ctx.fillText('DRONE PLAY · FPV SCHEMATIC SHEET', 64, 80);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildWorkbenchSurface(matHex: string): void {
    const geo = new THREE.BoxGeometry(20, 0.3, 20);
    const mat = new THREE.MeshStandardMaterial({
      map: this.createMatTexture(matHex),
      roughness: 0.88,
      metalness: 0.05,
    });
    this.matMesh = new THREE.Mesh(geo, mat);
    this.matMesh.position.set(0, -0.15, 0.0);
    this.matMesh.receiveShadow = true;
    this.scene.add(this.matMesh);
  }

  private buildCarbonFrame(): void {
    this.frameGroup = new THREE.Group();
    const carbonMat = new THREE.MeshStandardMaterial({
      color: '#1b2028',
      roughness: 0.55,
      metalness: 0.25,
    });
    const standoffMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.3,
      metalness: 0.85,
    });

    const plate = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 4.4), carbonMat);
    plate.position.set(0, 0.08, 0);
    plate.receiveShadow = true;
    this.frameGroup.add(plate);

    const armAngles = [Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, -(3 * Math.PI) / 4];
    for (const angle of armAngles) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 0.85), carbonMat);
      arm.position.set(Math.cos(angle) * 3.1, 0.08, Math.sin(angle) * 3.1);
      arm.rotation.y = -angle;
      arm.castShadow = true;
      arm.receiveShadow = true;
      this.frameGroup.add(arm);
    }

    const offsets = [
      [-1.5, -1.5],
      [1.5, -1.5],
      [-1.5, 1.5],
      [1.5, 1.5],
    ];
    for (const [ox, oz] of offsets) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.25, 10), standoffMat);
      post.position.set(ox, 0.72, oz);
      this.frameGroup.add(post);
    }

    const frontMarker = this.createFlatSilkscreenPlane('▲ FRONT', '#f59e0b', 1.4, 0.36);
    frontMarker.position.set(0, 0.17, -2.55);
    this.frameGroup.add(frontMarker);

    this.frameGroup.visible = false;
    this.scene.add(this.frameGroup);
  }

  private buildSmokeStopperShield(): void {
    const geo = new THREE.RingGeometry(1.1, 1.45, 32);
    const mat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    });
    this.smokeShieldMesh = new THREE.Mesh(geo, mat);
    this.smokeShieldMesh.rotation.x = -Math.PI / 2;
    this.smokeShieldMesh.position.set(0, 0.98, 5.4);
    this.smokeShieldMesh.visible = false;
    this.scene.add(this.smokeShieldMesh);
  }

  private buildAllHardwareComponents(): void {
    for (const comp of HARDWARE_CATALOG) {
      const group = new THREE.Group();
      group.name = `comp:${comp.id}`;
      const startPos = comp.spreadPos;
      group.position.set(startPos.x, startPos.y, startPos.z);
      this.componentTargets.set(comp.id, new THREE.Vector3(startPos.x, startPos.y, startPos.z));

      const bodyGroup = new THREE.Group();
      this.decorateComponentMesh(comp, bodyGroup);
      group.add(bodyGroup);
      this.componentBodyGroups.set(comp.id, bodyGroup);

      for (const pad of comp.pads) {
        const pv = this.createPadVisual(pad);
        group.add(pv.group);
        this.padVisuals.set(pad.id, pv);
        this.padHitMeshes.push(pv.hitMesh);
      }

      this.componentGroups.set(comp.id, group);
      this.scene.add(group);
    }
  }

  private decorateComponentMesh(comp: ComponentDef, group: THREE.Group): void {
    if (comp.id === 'battery') {
      const packMat = new THREE.MeshStandardMaterial({
        color: '#1e242d',
        roughness: 0.45,
        metalness: 0.15,
      });
      const pack = new THREE.Mesh(new THREE.BoxGeometry(comp.size.x, comp.size.y, comp.size.z), packMat);
      pack.castShadow = true;
      pack.receiveShadow = true;
      group.add(pack);

      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(comp.size.x + 0.04, 0.24, comp.size.z + 0.04),
        new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.4 }),
      );
      stripe.position.y = 0.08;
      group.add(stripe);

      const xt60 = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.42, 0.48),
        new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.35 }),
      );
      xt60.position.set(0, 0.18, -0.92);
      group.add(xt60);

      // Raised slightly + polygonOffset to eliminate mobile GPU depth-buffer z-fighting
      const badge = this.createBoardSilkscreen('4S LiPo 16.8V · XT60', '#fef3c7', '#1e242d', 2.7, 0.56);
      badge.position.set(0, comp.size.y / 2 + 0.045, 0.15);
      group.add(badge);
      return;
    }

    if (comp.id === 'esc') {
      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(comp.size.x, comp.size.y, comp.size.z),
        new THREE.MeshStandardMaterial({ color: '#141920', roughness: 0.55, metalness: 0.2 }),
      );
      pcb.castShadow = true;
      pcb.receiveShadow = true;
      group.add(pcb);

      const fetMat = new THREE.MeshStandardMaterial({ color: '#272f3b', roughness: 0.35, metalness: 0.45 });
      for (const side of [-1.05, 1.05]) {
        for (let r = -0.9; r <= 0.9; r += 0.6) {
          const fet = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.34), fetMat);
          fet.position.set(side, 0.18, r);
          group.add(fet);
        }
      }

      // Raised center aluminum heatsink plate (zero clipping with MOSFETs!)
      const heatsink = new THREE.Mesh(
        new THREE.BoxGeometry(1.55, 0.1, 1.65),
        new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.35, metalness: 0.6 }),
      );
      heatsink.position.set(0, 0.2, -0.1);
      group.add(heatsink);

      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.6, 14),
        new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.35, metalness: 0.5 }),
      );
      cap.rotation.z = Math.PI / 2;
      cap.position.set(0, 0.32, 1.08);
      group.add(cap);

      const escLedMat = new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#22c55e',
        emissiveIntensity: 0.05,
      });
      this.statusLeds.set('esc_pwr', escLedMat);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.18), escLedMat);
      led.position.set(0, 0.27, 0.42);
      group.add(led);

      const title = this.createBoardSilkscreen('55A 4-IN-1', '#f8fafc', '#1f2937', 1.48, 0.42);
      title.position.set(0, 0.275, -0.18);
      group.add(title);
      return;
    }

    if (comp.id === 'fc') {
      const profile = FC_BOARD_PROFILES[this.hardware.fcBoardId] ?? FC_BOARD_PROFILES.speedybee_f405_v4;
      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(profile.size.x, profile.size.y, profile.size.z),
        new THREE.MeshStandardMaterial({ color: profile.pcbColorHex, roughness: 0.5, metalness: 0.25 }),
      );
      pcb.castShadow = true;
      pcb.receiveShadow = true;
      group.add(pcb);

      const ringColor =
        profile.id === 'speedybee_f405_wing_app'
          ? '#eab308'
          : profile.id === 'speedybee_f405_v4'
            ? '#ca8a04'
            : '#ef4444';
      const grommetMat = new THREE.MeshStandardMaterial({
        color: ringColor,
        roughness: 0.4,
        metalness: 0.35,
      });
      const gx = profile.size.x / 2 - 0.34;
      const gz = profile.id === 'speedybee_f405_wing_app' ? 1.38 : profile.size.z / 2 - 0.38;
      for (const [mx, mz] of [
        [-gx, -gz],
        [gx, -gz],
        [-gx, gz],
        [gx, gz],
      ]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.055, 8, 16), grommetMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(mx, profile.size.y / 2 + 0.03, mz);
        group.add(ring);
      }

      const accentMat = new THREE.MeshStandardMaterial({
        color: profile.accentColorHex,
        roughness: 0.35,
        metalness: 0.5,
      });
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(profile.size.x - 1.1, 0.04, 0.07),
        accentMat,
      );
      stripe.position.set(0, profile.size.y / 2 + 0.02, -1.06);
      group.add(stripe);

      // Central MCU chip
      const mcuSize = profile.id === 'tbs_lucid_h7_wing' ? 0.96 : 0.8;
      const mcu = new THREE.Mesh(
        new THREE.BoxGeometry(mcuSize, 0.11, mcuSize),
        new THREE.MeshStandardMaterial({ color: '#0f1319', roughness: 0.3, metalness: 0.4 }),
      );
      mcu.position.set(0, profile.size.y / 2 + 0.055, -0.15);
      group.add(mcu);

      // Schematic-accurate USB-C / MicroSD hardware placement:
      // SpeedyBee F405 V4 has USB-C on the RIGHT (+X) edge; F405 WING APP has silver MicroSD top-center!
      const metalPortMat = new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.25,
        metalness: 0.85,
      });
      if (profile.id === 'speedybee_f405_v4') {
        const usbc = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.2, 0.52), metalPortMat);
        usbc.position.set(profile.size.x / 2 - 0.28, profile.size.y / 2 + 0.08, -0.15);
        group.add(usbc);
      } else if (profile.id === 'speedybee_f405_wing_app') {
        const sdSlot = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.14, 0.42), metalPortMat);
        sdSlot.position.set(0.05, profile.size.y / 2 + 0.06, -0.95);
        group.add(sdSlot);
      } else {
        const usbc = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.44), metalPortMat);
        usbc.position.set(-profile.size.x / 2 + 0.34, profile.size.y / 2 + 0.07, -0.1);
        group.add(usbc);
      }

      const ledDefs: Array<[string, string, number]> = [
        ['fc_pwr', '#22c55e', -0.42],
        ['fc_elrs', '#38bdf8', 0],
        ['fc_gps', '#f59e0b', 0.42],
      ];
      for (const [key, col, xOff] of ledDefs) {
        const mat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.04,
        });
        this.statusLeds.set(key, mat);
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.16), mat);
        led.position.set(xOff, profile.size.y / 2 + 0.055, 0.42);
        group.add(led);
      }

      const title = this.createBoardSilkscreen(
        profile.pcbSilkscreen,
        profile.accentColorHex,
        profile.pcbColorHex,
        Math.min(2.8, profile.size.x - 1.0),
        0.38,
      );
      title.position.set(
        0,
        profile.size.y / 2 + 0.045,
        profile.id === 'speedybee_f405_wing_app' ? -1.42 : -0.78,
      );
      group.add(title);
      return;
    }

    if (comp.id === 'elrs') {
      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(comp.size.x, comp.size.y, comp.size.z),
        new THREE.MeshStandardMaterial({ color: '#1b222c', roughness: 0.5, metalness: 0.2 }),
      );
      pcb.castShadow = true;
      group.add(pcb);

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 1.0, 8),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6 }),
      );
      stem.rotation.z = Math.PI / 2;
      stem.position.set(1.2, 0.14, 0);
      group.add(stem);

      const dipole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 2.2, 8),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.7 }),
      );
      dipole.rotation.x = Math.PI / 2;
      dipole.position.set(1.7, 0.14, 0);
      group.add(dipole);

      const elrsLed = new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#38bdf8',
        emissiveIntensity: 0.04,
      });
      this.statusLeds.set('elrs_link', elrsLed);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.18), elrsLed);
      led.position.set(0.35, 0.16, 0.65);
      group.add(led);

      const title = this.createBoardSilkscreen('ELRS 2.4G', '#bae6fd', '#1b222c', 1.15, 0.42);
      title.position.set(0.25, 0.155, -0.35);
      group.add(title);
      return;
    }

    if (comp.id === 'gps') {
      const gpsProfile =
        GPS_MODULE_PROFILES[this.hardware.gpsModuleId] ?? GPS_MODULE_PROFILES.hglrc_m100;
      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(comp.size.x, 0.2, comp.size.z),
        new THREE.MeshStandardMaterial({ color: gpsProfile.pcbColorHex, roughness: 0.5 }),
      );
      pcb.castShadow = true;
      group.add(pcb);

      const patchW = gpsProfile.id === 'walksnail_ws_m181' ? 1.55 : 1.85;
      const ceramic = new THREE.Mesh(
        new THREE.BoxGeometry(patchW, 0.28, 1.32),
        new THREE.MeshStandardMaterial({
          color: gpsProfile.ceramicColorHex,
          roughness: 0.45,
          metalness: 0.08,
        }),
      );
      ceramic.position.set(0, 0.2, -0.22);
      ceramic.castShadow = true;
      group.add(ceramic);

      const feedDot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 0.05, 12),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.2 }),
      );
      feedDot.position.set(0, 0.36, -0.22);
      group.add(feedDot);

      const gpsLed = new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#22c55e',
        emissiveIntensity: 0.04,
      });
      this.statusLeds.set('gps_fix', gpsLed);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.18), gpsLed);
      led.position.set(1.22, 0.16, -0.68);
      group.add(led);

      const title = this.createBoardSilkscreen(
        gpsProfile.pcbSilkscreen,
        '#fef08a',
        '#1b222c',
        2.15,
        0.4,
      );
      title.position.set(0, 0.39, -0.22);
      group.add(title);
      return;
    }

    // Brushless 2306 Motor
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.74, 0.78, 0.22, 20),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.65 }),
    );
    base.position.y = -0.42;
    group.add(base);

    const stator = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 0.52, 16),
      new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.35, metalness: 0.85 }),
    );
    stator.position.y = -0.05;
    group.add(stator);

    const rotor = new THREE.Group();
    const bellMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.28,
      metalness: 0.82,
    });
    this.motorBellMaterials.push(bellMat);

    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.74, 0.62, 20), bellMat);
    bell.position.y = 0.02;
    bell.castShadow = true;
    rotor.add(bell);

    const spokeMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3, metalness: 0.7 });
    const spoke1 = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.16), spokeMat);
    spoke1.position.y = 0.35;
    rotor.add(spoke1);
    const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 1.15), spokeMat);
    spoke2.position.y = 0.35;
    rotor.add(spoke2);

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.45, 12),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.2, metalness: 0.9 }),
    );
    shaft.position.y = 0.52;
    rotor.add(shaft);

    group.add(rotor);
    this.motorRotors.set(comp.id, rotor);

    const motorLabel = this.createFlatSilkscreenPlane(comp.shortName, '#1f2937', 1.35, 0.36);
    motorLabel.position.set(0, -0.5, 1.02);
    group.add(motorLabel);
  }

  private createBoardSilkscreen(
    text: string,
    fg: string,
    bg: string,
    width = 2.4,
    height = 0.48,
  ): THREE.Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 104;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 104);
    ctx.fillStyle = fg;
    ctx.font = 'bold 40px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 54);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    plane.rotation.x = -Math.PI / 2;
    return plane;
  }

  /* 3D — Authentic Flat Printed PCB Silkscreen Markings
     Draws crisp transparent-background silkscreen lettering laid flat directly on
     the PCB surface beside each copper solder pad (never floating in mid-air). */
  private createSilkscreenTexture(text: string, fg: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 96);

    ctx.fillStyle = fg;
    ctx.font = 'bold 62px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 50);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createFlatSilkscreenPlane(
    text: string,
    fg: string,
    width = 0.56,
    height = 0.22,
  ): THREE.Mesh {
    const tex = this.createSilkscreenTexture(text, fg);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
    plane.rotation.x = -Math.PI / 2;
    plane.renderOrder = 10;
    return plane;
  }

  private getPadSilkscreenColor(pad: PadDef): string {
    // Motor lead tags sit over the light drafting sheet; PCB pads sit over matte-black solder mask
    if (pad.componentId.startsWith('motor')) return '#1f2937';
    if (pad.role === 'BAT_POS' || pad.role === 'VBAT_IN' || pad.role === 'VBAT_OUT') return '#fca5a5';
    if (pad.role === 'PWR_9V_OUT') return '#fdba74';
    if (pad.role === 'PWR_5V_OUT' || pad.role === 'PWR_5V_IN') return '#fde047';
    if (pad.role === 'I2C_SDA' || pad.role === 'I2C_SCL') return '#93c5fd';
    return '#f8fafc';
  }

  private getPadSilkscreenOffset(pad: PadDef, localPos: Vec3): Vec3 {
    if (pad.componentId === 'battery') {
      return { x: 0, y: 0.04, z: 0.34 };
    }
    if (pad.componentId.startsWith('motor')) {
      const sign = localPos.x >= 0 ? -1 : 1;
      return { x: sign * 0.34, y: 0.03, z: 0 };
    }
    if (pad.componentId === 'elrs') {
      return { x: 0.36, y: 0.03, z: 0 };
    }
    if (pad.componentId === 'gps') {
      return { x: 0, y: 0.03, z: -0.25 };
    }
    if (pad.componentId === 'esc') {
      if (localPos.z <= -1.2) return { x: 0, y: 0.03, z: 0.22 };
      if (localPos.z >= 1.2 && Math.abs(localPos.x) < 1.2) return { x: 0, y: 0.03, z: -0.34 };
      if (localPos.x <= -1.4) return { x: 0.35, y: 0.03, z: 0 };
      if (localPos.x >= 1.4) return { x: -0.35, y: 0.03, z: 0 };
    }
    if (pad.componentId === 'fc') {
      if (localPos.z <= -1.35) return { x: 0, y: 0.03, z: 0.27 };
      if (localPos.z >= 1.4) return { x: 0, y: 0.03, z: -0.26 };
      if (localPos.z >= 0.4) return { x: 0, y: 0.03, z: -0.24 };
      if (localPos.x <= -1.6) return { x: 0.38, y: 0.03, z: 0 };
      if (localPos.x >= 1.6) return { x: -0.38, y: 0.03, z: 0 };
    }
    return { x: 0, y: 0.03, z: -0.25 };
  }

  private createPadVisual(pad: PadDef): PadVisual {
    const group = new THREE.Group();
    const pos = getEffectivePadLocalPos(pad.id, this.hardware);
    group.position.set(pos.x, pos.y, pos.z);

    const metalMat = new THREE.MeshStandardMaterial({
      color:
        pad.role === 'BAT_POS' || pad.role === 'VBAT_IN' || pad.role === 'VBAT_OUT'
          ? '#f59e0b'
          : pad.role === 'PWR_9V_OUT'
            ? '#f97316'
            : pad.role === 'GND' || pad.role === 'BAT_NEG'
              ? '#94a3b8'
              : '#eab308',
      roughness: 0.22,
      metalness: 0.88,
      emissive: '#000000',
      emissiveIntensity: 0,
    });

    const isHeavyPower =
      pad.role === 'BAT_POS' ||
      pad.role === 'BAT_NEG' ||
      pad.id === 'esc:bat_pos' ||
      pad.id === 'esc:bat_neg';
    const padRadius = isHeavyPower ? 0.22 : 0.14;
    const metalMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(padRadius, padRadius, 0.06, 16),
      metalMat,
    );
    group.add(metalMesh);

    const ringMat = new THREE.MeshBasicMaterial({
      color: '#217346',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    });
    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(padRadius + 0.04, padRadius + 0.13, 20),
      ringMat,
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.04;
    group.add(ringMesh);

    const hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 8, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitMesh.userData = { padId: pad.id };
    group.add(hitMesh);

    const label = getEffectivePadLabel(pad.id, this.hardware);
    const labelMesh = this.createFlatSilkscreenPlane(
      label,
      this.getPadSilkscreenColor(pad),
      isHeavyPower ? 0.68 : 0.56,
      0.22,
    );
    const off = this.getPadSilkscreenOffset(pad, pos);
    labelMesh.position.set(off.x, off.y, off.z);
    group.add(labelMesh);

    return { pad, group, metalMesh, ringMesh, hitMesh, labelMesh };
  }

  /* 3D — Public State Synchronization APIs */

  setHardwareSelection(hardware: HardwareSelection): void {
    this.hardware = { ...hardware };

    for (const compId of ['fc', 'gps'] as ComponentId[]) {
      const parent = this.componentGroups.get(compId);
      const oldBody = this.componentBodyGroups.get(compId);
      if (!parent || !oldBody) continue;
      parent.remove(oldBody);
      const newBody = new THREE.Group();
      this.decorateComponentMesh(COMPONENT_BY_ID[compId], newBody);
      parent.add(newBody);
      this.componentBodyGroups.set(compId, newBody);
    }

    // Update pad positions & flat on-board PCB silkscreen markings for FC and GPS
    for (const pv of this.padVisuals.values()) {
      if (pv.pad.componentId !== 'fc' && pv.pad.componentId !== 'gps') continue;
      const newPos = getEffectivePadLocalPos(pv.pad.id, this.hardware);
      pv.group.position.set(newPos.x, newPos.y, newPos.z);

      const off = this.getPadSilkscreenOffset(pv.pad, newPos);
      pv.labelMesh.position.set(off.x, off.y, off.z);

      const newLabel = getEffectivePadLabel(pv.pad.id, this.hardware);
      const mat = pv.labelMesh.material as THREE.MeshBasicMaterial;
      if (mat.map) mat.map.dispose();
      mat.map = this.createSilkscreenTexture(newLabel, this.getPadSilkscreenColor(pv.pad));
      mat.needsUpdate = true;
    }

    this.rebuildWires();
    this.updateHardwareIndicators();
  }

  setVisibleComponents(ids: ComponentId[]): void {
    this.visibleComponents = new Set(ids);
    for (const [id, group] of this.componentGroups.entries()) {
      group.visible = this.visibleComponents.has(id);
    }
    this.frameGroup.visible = this.layout === 'stack';
  }

  setLayout(layout: ViewLayout): void {
    this.layout = layout;
    this.frameGroup.visible = layout === 'stack';
    for (const comp of HARDWARE_CATALOG) {
      const target = layout === 'spread' ? comp.spreadPos : comp.stackPos;
      this.componentTargets.set(comp.id, new THREE.Vector3(target.x, target.y, target.z));
    }
    this.rebuildWires();
  }

  setCameraPreset(preset: 'iso' | 'top'): void {
    this.applyResponsiveCameraPreset(preset);
  }

  setShopCosmetics(matHex: string, motorBellHex: string): void {
    const matMaterial = this.matMesh.material as THREE.MeshStandardMaterial;
    if (matMaterial.map) matMaterial.map.dispose();
    matMaterial.map = this.createMatTexture(matHex);
    matMaterial.needsUpdate = true;

    for (const bm of this.motorBellMaterials) {
      bm.color.set(motorBellHex);
    }
  }

  setToolMode(mode: BenchToolMode): void {
    this.toolMode = mode;
    if (mode !== 'wire') {
      this.setActiveRoute(null, [], this.activeWireColor);
    }
  }

  /** Sync active Tap-to-Route origin pad and intermediate waypoints */
  setActiveRoute(padId: string | null, waypoints: Vec3[], wireColor: WireColor): void {
    this.activeFromPadId = padId;
    this.activeWaypoints = waypoints.map((p) => ({ ...p }));
    this.activeWireColor = wireColor;

    this.rebuildWaypointMarkers();
    if (!padId && this.previewLine) {
      this.scene.remove(this.previewLine);
      this.previewLine.geometry.dispose();
      (this.previewLine.material as THREE.Material).dispose();
      this.previewLine = null;
    } else if (padId) {
      this.updatePreviewLineToPoint(null);
    }

    this.refreshPadHighlights();
  }

  private rebuildWaypointMarkers(): void {
    while (this.waypointMarkersGroup.children.length > 0) {
      const child = this.waypointMarkersGroup.children[0] as THREE.Mesh;
      this.waypointMarkersGroup.remove(child);
      (child.material as THREE.Material).dispose();
    }

    for (const wp of this.activeWaypoints) {
      const mat = new THREE.MeshBasicMaterial({
        color: WIRE_COLOR_HEX[this.activeWireColor],
      });
      const dot = new THREE.Mesh(this.waypointGeo, mat);
      dot.position.set(wp.x, wp.y, wp.z);
      this.waypointMarkersGroup.add(dot);
    }
  }

  setSelectedWire(wireId: string | null): void {
    this.selectedWireId = wireId;
    this.refreshWireAppearance();
  }

  setHintPads(padIds: string[]): void {
    this.highlightedPadIds = new Set(padIds);
    this.refreshPadHighlights();
  }

  syncCircuitState(wires: Wire[], report: SimulationReport): void {
    this.currentWires = wires;
    this.currentReport = report;
    this.rebuildWires();
    this.updateHardwareIndicators();
    this.refreshPadHighlights();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) {
      this.clock.getDelta();
    }
  }

  dispose(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
  }

  /* 3D — Wire Geometry Construction (Direct Arch OR Tap-to-Route Waypoint Spline) */

  private getPadWorldPos(padId: string): THREE.Vector3 {
    const pv = this.padVisuals.get(padId);
    if (!pv) return new THREE.Vector3();
    const out = new THREE.Vector3();
    pv.metalMesh.getWorldPosition(out);
    return out;
  }

  private createWireCurve(
    start: THREE.Vector3,
    end: THREE.Vector3,
    waypoints: Vec3[] | undefined,
    wireIndex: number,
  ): THREE.Curve<THREE.Vector3> {
    // Use custom user-routed waypoints in Spread bench view
    if (this.layout === 'spread' && waypoints && waypoints.length > 0) {
      const liftY = 0.62 + (wireIndex % 3) * 0.08;
      const pts: THREE.Vector3[] = [
        start.clone(),
        new THREE.Vector3(start.x, Math.max(start.y + 0.35, liftY), start.z),
        ...waypoints.map((wp) => new THREE.Vector3(wp.x, Math.max(wp.y, liftY), wp.z)),
        new THREE.Vector3(end.x, Math.max(end.y + 0.35, liftY), end.z),
        end.clone(),
      ];
      return new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.35);
    }

    const mid = start.clone().lerp(end, 0.5);
    const dist = start.distanceTo(end);
    const lift = Math.min(2.3, 0.5 + dist * 0.22) + (wireIndex % 3) * 0.12;
    mid.y = Math.max(start.y, end.y) + lift;
    return new THREE.QuadraticBezierCurve3(start, mid, end);
  }

  private rebuildWires(): void {
    for (const wv of this.wireVisuals.values()) {
      this.wiresGroup.remove(wv.mesh);
      wv.mesh.geometry.dispose();
      wv.material.dispose();
    }
    this.wireVisuals.clear();
    this.wireHitMeshes = [];

    this.scene.updateMatrixWorld(true);

    this.currentWires.forEach((wire, idx) => {
      const fromPad = PAD_BY_ID[wire.fromPadId];
      const toPad = PAD_BY_ID[wire.toPadId];
      if (!fromPad || !toPad) return;
      if (
        !this.visibleComponents.has(fromPad.componentId) ||
        !this.visibleComponents.has(toPad.componentId)
      ) {
        return;
      }

      const start = this.getPadWorldPos(wire.fromPadId);
      const end = this.getPadWorldPos(wire.toPadId);
      const curve = this.createWireCurve(start, end, wire.waypoints, idx);

      const isHeavyPower =
        fromPad.role === 'BAT_POS' ||
        fromPad.role === 'BAT_NEG' ||
        toPad.role === 'BAT_POS' ||
        toPad.role === 'BAT_NEG';
      const radius = isHeavyPower ? 0.085 : 0.055;
      const tubularSegments = wire.waypoints && wire.waypoints.length > 0 ? 36 : 22;

      const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, 8, false);
      const mat = new THREE.MeshStandardMaterial({
        color: WIRE_COLOR_HEX[wire.color],
        roughness: 0.42,
        metalness: 0.12,
        emissive: '#000000',
        emissiveIntensity: 0,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.userData = { wireId: wire.id };
      this.wiresGroup.add(mesh);

      this.wireVisuals.set(wire.id, { wire, mesh, material: mat });
      this.wireHitMeshes.push(mesh);
    });

    this.refreshWireAppearance();
  }

  private refreshWireAppearance(): void {
    const faultWires = new Set(this.currentReport?.faultWireIds ?? []);
    for (const [id, wv] of this.wireVisuals.entries()) {
      const isFault = faultWires.has(id);
      const isSelected = id === this.selectedWireId;
      if (isFault) {
        wv.material.emissive.set('#ef4444');
        wv.material.emissiveIntensity = 0.75;
      } else if (isSelected) {
        wv.material.emissive.set('#38bdf8');
        wv.material.emissiveIntensity = 0.65;
      } else {
        wv.material.emissive.set('#000000');
        wv.material.emissiveIntensity = 0;
      }
    }
  }

  private refreshPadHighlights(): void {
    const faultPads = new Set(this.currentReport?.faultPadIds ?? []);
    for (const [padId, pv] of this.padVisuals.entries()) {
      const ringMat = pv.ringMesh.material as THREE.MeshBasicMaterial;
      if (padId === this.activeFromPadId) {
        ringMat.color.set('#38bdf8');
        ringMat.opacity = 0.95;
      } else if (faultPads.has(padId)) {
        ringMat.color.set('#ef4444');
        ringMat.opacity = 0.9;
      } else if (this.highlightedPadIds.has(padId)) {
        ringMat.color.set('#10b981');
        ringMat.opacity = 0.85;
      } else {
        ringMat.opacity = 0;
      }
    }
  }

  private updateHardwareIndicators(): void {
    const report = this.currentReport;
    const setLed = (key: string, on: boolean) => {
      const mat = this.statusLeds.get(key);
      if (mat) mat.emissiveIntensity = on ? 2.4 : 0.04;
    };

    if (!report) {
      setLed('esc_pwr', false);
      setLed('fc_pwr', false);
      setLed('fc_elrs', false);
      setLed('fc_gps', false);
      setLed('elrs_link', false);
      setLed('gps_fix', false);
      return;
    }

    setLed('esc_pwr', report.subsystems.escPowered);
    setLed('fc_pwr', report.subsystems.fcPowered);
    setLed('fc_elrs', report.subsystems.elrsLinked);
    setLed('elrs_link', report.subsystems.elrsLinked);
    setLed('fc_gps', report.subsystems.gpsUartLinked);
    setLed('gps_fix', report.subsystems.gpsUartLinked && report.subsystems.compassLinked);
  }

  /* 3D — Pointer / Touch Raycasting & Tap-to-Route Bench Waypoints */

  private bindPointerEvents(): void {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (ev) => {
      this.pointerDownPos.set(ev.clientX, ev.clientY);
      this.pointerMoved = false;
    });

    dom.addEventListener('pointermove', (ev) => {
      if (this.pointerDownPos.distanceTo(new THREE.Vector2(ev.clientX, ev.clientY)) > 8) {
        this.pointerMoved = true;
      }
      if (this.activeFromPadId && this.toolMode === 'wire') {
        const hit = this.raycastBenchPlane(ev);
        if (hit) this.updatePreviewLineToPoint(hit);
      }
    });

    dom.addEventListener('pointerup', (ev) => {
      if (this.pointerMoved) return;
      this.handleTap(ev);
    });
  }

  private updateNdc(ev: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastBenchPlane(ev: PointerEvent): THREE.Vector3 | null {
    this.updateNdc(ev);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const benchPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.68);
    const hitPoint = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(benchPlane, hitPoint)) return null;
    // Clamp inside ESD workbench mat bounds
    hitPoint.x = Math.max(-9.2, Math.min(9.2, hitPoint.x));
    hitPoint.z = Math.max(-9.2, Math.min(9.2, hitPoint.z));
    return hitPoint;
  }

  private updatePreviewLineToPoint(cursorPoint: THREE.Vector3 | null): void {
    if (!this.activeFromPadId) return;
    const start = this.getPadWorldPos(this.activeFromPadId);
    const pts: THREE.Vector3[] = [
      start,
      ...this.activeWaypoints.map((wp) => new THREE.Vector3(wp.x, wp.y, wp.z)),
    ];
    if (cursorPoint) {
      pts.push(cursorPoint);
    }
    if (pts.length < 2) return;

    const curve =
      pts.length === 2
        ? this.createWireCurve(pts[0], pts[1], undefined, 0)
        : new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.35);
    const sampled = curve.getPoints(24);

    if (!this.previewLine) {
      const geo = new THREE.BufferGeometry().setFromPoints(sampled);
      const mat = new THREE.LineBasicMaterial({ color: WIRE_COLOR_HEX[this.activeWireColor] });
      this.previewLine = new THREE.Line(geo, mat);
      this.scene.add(this.previewLine);
    } else {
      this.previewLine.geometry.setFromPoints(sampled);
      (this.previewLine.material as THREE.LineBasicMaterial).color.set(
        WIRE_COLOR_HEX[this.activeWireColor],
      );
    }
  }

  private handleTap(ev: PointerEvent): void {
    this.updateNdc(ev);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const activePadHits = this.padHitMeshes.filter((m) => {
      const padId = m.userData.padId as string;
      const pad = PAD_BY_ID[padId];
      return pad && this.visibleComponents.has(pad.componentId);
    });

    if (this.toolMode === 'cut') {
      const wireHits = this.raycaster.intersectObjects(this.wireHitMeshes, false);
      if (wireHits.length > 0) {
        const wireId = wireHits[0].object.userData.wireId as string;
        this.callbacks.onWireTap(wireId);
        return;
      }
      this.callbacks.onEmptyTap();
      return;
    }

    // Prioritize solder pads first
    const padHits = this.raycaster.intersectObjects(activePadHits, false);
    if (padHits.length > 0) {
      const padId = padHits[0].object.userData.padId as string;
      this.callbacks.onPadTap(padId);
      return;
    }

    // Option 1 Tap-to-Route: if currently routing from a pad in Spread mode, tapping the mat drops a neat bend waypoint!
    if (this.toolMode === 'wire' && this.activeFromPadId && this.layout === 'spread') {
      const hit = this.raycastBenchPlane(ev);
      if (hit) {
        // Snap gently to 0.25-unit bench routing grid for tidy parallel FPV harnesses
        const snapped: Vec3 = {
          x: Math.round(hit.x * 4) / 4,
          y: 0.72,
          z: Math.round(hit.z * 4) / 4,
        };
        this.callbacks.onBenchWaypointTap(snapped);
        return;
      }
    }

    const wireHits = this.raycaster.intersectObjects(this.wireHitMeshes, false);
    if (wireHits.length > 0) {
      const wireId = wireHits[0].object.userData.wireId as string;
      this.callbacks.onWireTap(wireId);
      return;
    }

    this.callbacks.onEmptyTap();
  }

  /* 3D — Animation Loop */

  private startLoop(): void {
    const tick = () => {
      this.rafId = requestAnimationFrame(tick);
      if (this.paused) return;

      const dt = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.elapsedTime;

      this.controls.update();
      this.animateComponentMorph(dt);
      this.animateMotors(dt);
      this.animateFaultEffects(dt, elapsed);

      this.renderer.render(this.scene, this.camera);
    };
    tick();
  }

  private animateComponentMorph(dt: number): void {
    let anyMoved = false;
    for (const [id, group] of this.componentGroups.entries()) {
      const target = this.componentTargets.get(id);
      if (!target) continue;
      if (group.position.distanceToSquared(target) > 0.0004) {
        group.position.lerp(target, Math.min(1, dt * 8));
        anyMoved = true;
      }
    }
    if (anyMoved) {
      this.rebuildWires();
    }
  }

  private animateMotors(dt: number): void {
    if (!this.currentReport) return;
    for (const ms of this.currentReport.subsystems.motors) {
      if (!ms.spinning) continue;
      const rotor = this.motorRotors.get(ms.componentId);
      if (!rotor) continue;
      const dir = ms.expectedDirection === 'CW' ? -1 : 1;
      rotor.rotation.y += dir * dt * 22;
    }
  }

  private animateFaultEffects(dt: number, elapsed: number): void {
    const report = this.currentReport;

    const faultWires = new Set(report?.faultWireIds ?? []);
    const pulse = 0.45 + 0.45 * Math.sin(elapsed * 10);
    for (const [id, wv] of this.wireVisuals.entries()) {
      if (faultWires.has(id)) {
        wv.material.emissiveIntensity = pulse;
      }
    }

    const shieldMat = this.smokeShieldMesh.material as THREE.MeshBasicMaterial;
    if (report?.smokeStopperTripped) {
      this.smokeShieldMesh.visible = true;
      shieldMat.opacity = 0.35 + 0.45 * Math.abs(Math.sin(elapsed * 7));
      const scale = 1 + 0.14 * Math.sin(elapsed * 7);
      this.smokeShieldMesh.scale.set(scale, scale, 1);
    } else {
      this.smokeShieldMesh.visible = false;
      shieldMat.opacity = 0;
    }

    if (report?.magicSmoke && report.damagedComponents.length > 0) {
      this.particleSpawnAccum += dt;
      if (this.particleSpawnAccum >= 0.07) {
        this.particleSpawnAccum = 0;
        for (const compId of report.damagedComponents) {
          const group = this.componentGroups.get(compId);
          if (!group || !group.visible) continue;
          const origin = group.position.clone();
          origin.y += 0.35;
          this.spawnParticle(origin, 'spark');
          this.spawnParticle(origin, 'smoke');
        }
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.particlesGroup.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.mesh.position.addScaledVector(p.velocity, dt);
      const t = p.age / p.maxAge;
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 1 - t);
      if (p.kind === 'smoke') {
        const s = 1 + t * 2.2;
        p.mesh.scale.set(s, s, s);
      } else {
        p.velocity.y -= 6.5 * dt;
      }
    }
  }

  private spawnParticle(origin: THREE.Vector3, kind: 'spark' | 'smoke'): void {
    const isSpark = kind === 'spark';
    const mat = new THREE.MeshBasicMaterial({
      color: isSpark ? (Math.random() > 0.4 ? '#fb923c' : '#fef08a') : '#94a3b8',
      transparent: true,
      opacity: isSpark ? 0.95 : 0.65,
    });
    const mesh = new THREE.Mesh(isSpark ? this.sparkGeo : this.smokeGeo, mat);
    mesh.position.set(
      origin.x + (Math.random() - 0.5) * 0.9,
      origin.y,
      origin.z + (Math.random() - 0.5) * 0.9,
    );
    const velocity = isSpark
      ? new THREE.Vector3(
          (Math.random() - 0.5) * 3.5,
          2.2 + Math.random() * 2.5,
          (Math.random() - 0.5) * 3.5,
        )
      : new THREE.Vector3(
          (Math.random() - 0.5) * 0.6,
          1.3 + Math.random() * 0.8,
          (Math.random() - 0.5) * 0.6,
        );

    this.particlesGroup.add(mesh);
    this.particles.push({
      mesh,
      velocity,
      age: 0,
      maxAge: isSpark ? 0.55 : 1.5,
      kind,
    });
  }

  private handleResize(): void {
    const width = Math.max(this.container.clientWidth, 200);
    const height = Math.max(this.container.clientHeight, 200);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }
}

export function getComponentDisplayName(id: ComponentId): string {
  return COMPONENT_BY_ID[id]?.name ?? id;
}
