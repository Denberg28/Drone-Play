import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  COMPONENT_BY_ID,
  HARDWARE_CATALOG,
  PAD_BY_ID,
  WIRE_COLOR_HEX,
} from '../sim/hardwareCatalog';
import type {
  ComponentDef,
  ComponentId,
  PadDef,
  SimulationReport,
  Wire,
  WireColor,
} from '../sim/types';

/* 3D — Interactive FPV Drone Workbench Renderer (Three.js)
   Renders the ESD bench mat, 5-inch carbon-fiber frame, ESC, F7 FC, 4 brushless motors,
   ELRS receiver, M10 GPS, 4S LiPo, interactive solder pads, live 3D curved silicone wires,
   and real-time spark/smoke fault visualizations. */

export type ViewLayout = 'spread' | 'stack';
export type BenchToolMode = 'wire' | 'cut' | 'probe';

export interface WorkbenchCallbacks {
  onPadTap: (padId: string) => void;
  onWireTap: (wireId: string) => void;
  onEmptyTap: () => void;
}

interface PadVisual {
  pad: PadDef;
  group: THREE.Group;
  metalMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  hitMesh: THREE.Mesh;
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
  private paused = false;
  private rafId: number | null = null;
  private clock = new THREE.Clock();

  private matMesh!: THREE.Mesh;
  private frameGroup!: THREE.Group;
  private componentGroups = new Map<ComponentId, THREE.Group>();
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

  private previewLine: THREE.Line | null = null;
  private activeFromPadId: string | null = null;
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
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: WorkbenchCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0f1318');
    this.scene.fog = new THREE.Fog('#0f1318', 24, 48);

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 80);
    this.camera.position.set(0.6, 16.0, 13.6);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 5.5;
    this.controls.maxDistance = 28;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.target.set(0.6, 0.3, 1.35);
    this.controls.update();

    this.setupLighting();
    this.buildWorkbenchSurface('#161c24');
    this.buildCarbonFrame();
    this.buildAllHardwareComponents();
    this.scene.add(this.wiresGroup);
    this.scene.add(this.particlesGroup);
    this.buildSmokeStopperShield();

    this.bindPointerEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.startLoop();
  }

  /* 3D — Studio ESD Workbench Lighting
     Balanced three-point studio light so dark PCBs, copper pads, and wire colors
     remain distinct on mobile OLED screens. */
  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight('#e2efff', '#273244', 1.45);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight('#fff8ed', 2.0);
    key.position.set(8, 16, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 36;
    const d = 12;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight('#93c5fd', 0.85);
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

    // Subtle silicone mat micro-grain
    ctx.fillStyle = 'rgba(255,255,255,0.02)';
    for (let i = 0; i < 1800; i++) {
      const x = (i * 197) % 1024;
      const y = (i * 353) % 1024;
      ctx.fillRect(x, y, 2, 2);
    }

    // Perimeter ESD bench border & millimeter calibration ruler ticks
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
    ctx.lineWidth = 3;
    ctx.strokeRect(42, 42, 940, 940);

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.2)';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.font = 'bold 16px monospace';
    for (let i = 0; i <= 20; i++) {
      const x = 62 + i * 45;
      const tickLen = i % 5 === 0 ? 20 : 10;
      ctx.beginPath();
      ctx.moveTo(x, 982);
      ctx.lineTo(x, 982 - tickLen);
      ctx.stroke();
      if (i % 5 === 0) {
        ctx.fillText(`${i * 10}`, x - 10, 956);
      }
    }

    ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('ESD SAFE · 5" FPV BENCH', 66, 80);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildWorkbenchSurface(matHex: string): void {
    const geo = new THREE.BoxGeometry(22, 0.3, 18);
    const mat = new THREE.MeshStandardMaterial({
      map: this.createMatTexture(matHex),
      roughness: 0.88,
      metalness: 0.05,
    });
    this.matMesh = new THREE.Mesh(geo, mat);
    this.matMesh.position.set(0, -0.15, 0.8);
    this.matMesh.receiveShadow = true;
    this.scene.add(this.matMesh);
  }

  /* 3D — 5-inch Carbon-Fiber X-Frame
     Shown solidly in Stack View and lightly grounded in Spread View to reinforce
     Betaflight arm orientation (Front = -Z, Rear = +Z). */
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

    // Center bottom carbon plate
    const plate = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 4.4), carbonMat);
    plate.position.set(0, 0.08, 0);
    plate.receiveShadow = true;
    this.frameGroup.add(plate);

    // 4 diagonal carbon arms
    const armAngles = [Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, -(3 * Math.PI) / 4];
    for (const angle of armAngles) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 0.85), carbonMat);
      arm.position.set(Math.cos(angle) * 3.1, 0.08, Math.sin(angle) * 3.1);
      arm.rotation.y = -angle;
      arm.castShadow = true;
      arm.receiveShadow = true;
      this.frameGroup.add(arm);
    }

    // 4 CNC aluminum standoffs on central stack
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

    // Front arrow silkscreen marker on frame
    const frontMarker = this.createFlatLabelSprite('▲ FRONT', '#f59e0b', 1.6, 0.45);
    frontMarker.position.set(0, 0.2, -3.1);
    this.frameGroup.add(frontMarker);

    this.frameGroup.visible = false; // Solid frame appears in Stack view
    this.scene.add(this.frameGroup);
  }

  private buildSmokeStopperShield(): void {
    const geo = new THREE.RingGeometry(1.1, 1.45, 32);
    const mat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    });
    this.smokeShieldMesh = new THREE.Mesh(geo, mat);
    this.smokeShieldMesh.rotation.x = -Math.PI / 2;
    this.smokeShieldMesh.position.set(0, 0.95, 5.4);
    this.scene.add(this.smokeShieldMesh);
  }

  private buildAllHardwareComponents(): void {
    for (const comp of HARDWARE_CATALOG) {
      const group = new THREE.Group();
      group.name = `comp:${comp.id}`;
      const startPos = comp.spreadPos;
      group.position.set(startPos.x, startPos.y, startPos.z);
      this.componentTargets.set(comp.id, new THREE.Vector3(startPos.x, startPos.y, startPos.z));

      this.decorateComponentMesh(comp, group);

      // Build interactive solder pads + floating silkscreen labels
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

      // High-visibility amber LiPo wrap stripe
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(comp.size.x + 0.04, 0.24, comp.size.z + 0.04),
        new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.4 }),
      );
      stripe.position.y = 0.08;
      group.add(stripe);

      // Yellow XT60 plug block at front edge
      const xt60 = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.42, 0.48),
        new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.35 }),
      );
      xt60.position.set(0, 0.18, -0.92);
      group.add(xt60);

      const badge = this.createBoardSilkscreen('4S LiPo 16.8V · XT60', '#fef3c7', '#1e242d');
      badge.position.set(0, comp.size.y / 2 + 0.02, 0.15);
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

      // MOSFET array rows
      const fetMat = new THREE.MeshStandardMaterial({ color: '#272f3b', roughness: 0.35, metalness: 0.45 });
      for (const side of [-0.75, 0.75]) {
        for (let r = -0.9; r <= 0.9; r += 0.6) {
          const fet = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 0.36), fetMat);
          fet.position.set(side, 0.18, r);
          group.add(fet);
        }
      }

      // Low-ESR capacitor near battery pads
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.65, 14),
        new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.35, metalness: 0.5 }),
      );
      cap.rotation.z = Math.PI / 2;
      cap.position.set(0, 0.32, 1.05);
      group.add(cap);

      const escLedMat = new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#22c55e',
        emissiveIntensity: 0.05,
      });
      this.statusLeds.set('esc_pwr', escLedMat);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.18), escLedMat);
      led.position.set(0, 0.19, 0.15);
      group.add(led);

      const title = this.createBoardSilkscreen('4-IN-1 ESC 45A', '#cbd5e1', '#141920');
      title.position.set(0, 0.17, -0.45);
      group.add(title);
      return;
    }

    if (comp.id === 'fc') {
      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(comp.size.x, comp.size.y, comp.size.z),
        new THREE.MeshStandardMaterial({ color: '#18212c', roughness: 0.5, metalness: 0.25 }),
      );
      pcb.castShadow = true;
      pcb.receiveShadow = true;
      group.add(pcb);

      // STM32F722 central MCU + silver USB-C shell
      const mcu = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.12, 0.85),
        new THREE.MeshStandardMaterial({ color: '#0f1319', roughness: 0.3, metalness: 0.4 }),
      );
      mcu.position.set(0, 0.18, 0.05);
      group.add(mcu);

      const usbc = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.2, 0.42),
        new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.25, metalness: 0.85 }),
      );
      usbc.position.set(-1.55, 0.2, 0);
      group.add(usbc);

      // Status LEDs (PWR green, ELRS cyan, GPS amber)
      const ledDefs: Array<[string, string, number]> = [
        ['fc_pwr', '#22c55e', -0.45],
        ['fc_elrs', '#38bdf8', 0],
        ['fc_gps', '#f59e0b', 0.45],
      ];
      for (const [key, col, xOff] of ledDefs) {
        const mat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.04,
        });
        this.statusLeds.set(key, mat);
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.18), mat);
        led.position.set(xOff, 0.18, 0.72);
        group.add(led);
      }

      const title = this.createBoardSilkscreen('F722 FC · 5V BEC', '#e2e8f0', '#18212c');
      title.position.set(0, 0.15, -0.78);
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

      // 2.4GHz T-dipole antenna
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
      title.position.set(0.25, 0.13, -0.35);
      group.add(title);
      return;
    }

    if (comp.id === 'gps') {
      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(comp.size.x, 0.2, comp.size.z),
        new THREE.MeshStandardMaterial({ color: '#1b222c', roughness: 0.5 }),
      );
      pcb.castShadow = true;
      group.add(pcb);

      // Tan ceramic GNSS patch antenna
      const ceramic = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 0.28, 1.35),
        new THREE.MeshStandardMaterial({ color: '#d6c3a5', roughness: 0.45, metalness: 0.08 }),
      );
      ceramic.position.set(0, 0.2, -0.2);
      ceramic.castShadow = true;
      group.add(ceramic);

      const feedDot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 0.05, 12),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.2 }),
      );
      feedDot.position.set(0, 0.36, -0.2);
      group.add(feedDot);

      const gpsLed = new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#22c55e',
        emissiveIntensity: 0.04,
      });
      this.statusLeds.set('gps_fix', gpsLed);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.18), gpsLed);
      led.position.set(1.0, 0.16, -0.65);
      group.add(led);

      const title = this.createBoardSilkscreen('M10 GPS + MAG', '#fef08a', '#1b222c', 1.8, 0.42);
      title.position.set(0, 0.37, -0.2);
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

    // Copper stator windings visible inside the bell
    const stator = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 0.52, 16),
      new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.35, metalness: 0.85 }),
    );
    stator.position.y = -0.05;
    group.add(stator);

    // Spinning anodized motor bell + shaft + visual spin markers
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

    // Contrasting rotor spokes on top so rotation direction is unmistakable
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

    const motorLabel = this.createFlatLabelSprite(comp.shortName, '#f8fafc', 1.55, 0.46);
    motorLabel.position.set(0, 0.95, 0);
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
    ctx.font = 'bold 42px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 54);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true }),
    );
    plane.rotation.x = -Math.PI / 2;
    return plane;
  }

  private createFlatLabelSprite(text: string, fg: string, scaleX = 0.85, scaleY = 0.34): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.beginPath();
    ctx.roundRect(8, 12, 240, 72, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.28)';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = fg;
    ctx.font = 'bold 44px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 50);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(scaleX, scaleY, 1);
    sprite.renderOrder = 20;
    return sprite;
  }

  private createPadVisual(pad: PadDef): PadVisual {
    const group = new THREE.Group();
    group.position.set(pad.localPos.x, pad.localPos.y, pad.localPos.z);

    // Copper/gold plated solder pad
    const metalMat = new THREE.MeshStandardMaterial({
      color: pad.role === 'BAT_POS' || pad.role === 'VBAT_IN' || pad.role === 'VBAT_OUT'
        ? '#f59e0b'
        : pad.role === 'GND' || pad.role === 'BAT_NEG'
          ? '#94a3b8'
          : '#eab308',
      roughness: 0.22,
      metalness: 0.88,
      emissive: '#000000',
      emissiveIntensity: 0,
    });

    const isHeavyPower = pad.role === 'BAT_POS' || pad.role === 'BAT_NEG' || pad.id === 'esc:bat_pos' || pad.id === 'esc:bat_neg';
    const padRadius = isHeavyPower ? 0.22 : 0.14;
    const metalMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(padRadius, padRadius, 0.08, 16),
      metalMat,
    );
    group.add(metalMesh);

    // Highlight ring for active selection, hint guidance, or fault alert
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    });
    const ringMesh = new THREE.Mesh(new THREE.RingGeometry(padRadius + 0.05, padRadius + 0.14, 20), ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.06;
    group.add(ringMesh);

    // Generous touch hit-target sphere for effortless mobile tapping
    const hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 8, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitMesh.userData = { padId: pad.id };
    group.add(hitMesh);

    // Readable floating silkscreen tag
    const labelColor =
      pad.role === 'BAT_POS' || pad.role === 'VBAT_IN' || pad.role === 'VBAT_OUT'
        ? '#fca5a5'
        : pad.role === 'GND' || pad.role === 'BAT_NEG'
          ? '#cbd5e1'
          : pad.role === 'PWR_5V_OUT' || pad.role === 'PWR_5V_IN'
            ? '#fde047'
            : '#f8fafc';
    const tag = this.createFlatLabelSprite(pad.label, labelColor, 0.72, 0.29);
    tag.position.set(0, 0.34, 0);
    group.add(tag);

    return { pad, group, metalMesh, ringMesh, hitMesh };
  }

  /* 3D — Public State Synchronization APIs */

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
  }

  setCameraPreset(preset: 'iso' | 'top'): void {
    if (preset === 'top') {
      this.camera.position.set(0.4, 20.5, 1.6);
      this.controls.target.set(0.4, 0.2, 1.2);
    } else {
      this.camera.position.set(0.6, 16.0, 13.6);
      this.controls.target.set(0.6, 0.3, 1.35);
    }
    this.controls.update();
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
      this.setActiveFromPad(null, this.activeWireColor);
    }
  }

  setActiveFromPad(padId: string | null, wireColor: WireColor): void {
    this.activeFromPadId = padId;
    this.activeWireColor = wireColor;
    if (!padId && this.previewLine) {
      this.scene.remove(this.previewLine);
      this.previewLine.geometry.dispose();
      (this.previewLine.material as THREE.Material).dispose();
      this.previewLine = null;
    }
    this.refreshPadHighlights();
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

  /* 3D — Wire Geometry Construction */

  private getPadWorldPos(padId: string): THREE.Vector3 {
    const pv = this.padVisuals.get(padId);
    if (!pv) return new THREE.Vector3();
    const out = new THREE.Vector3();
    pv.metalMesh.getWorldPosition(out);
    return out;
  }

  private createWireCurve(start: THREE.Vector3, end: THREE.Vector3, wireIndex: number): THREE.QuadraticBezierCurve3 {
    const mid = start.clone().lerp(end, 0.5);
    const dist = start.distanceTo(end);
    // Arch height scales cleanly with wire span + slight deterministic offset to prevent overlap
    const lift = Math.min(2.6, 0.55 + dist * 0.24) + (wireIndex % 3) * 0.14;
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
      if (!this.visibleComponents.has(fromPad.componentId) || !this.visibleComponents.has(toPad.componentId)) {
        return;
      }

      const start = this.getPadWorldPos(wire.fromPadId);
      const end = this.getPadWorldPos(wire.toPadId);
      const curve = this.createWireCurve(start, end, idx);

      const isHeavyPower =
        fromPad.role === 'BAT_POS' ||
        fromPad.role === 'BAT_NEG' ||
        toPad.role === 'BAT_POS' ||
        toPad.role === 'BAT_NEG';
      const radius = isHeavyPower ? 0.085 : 0.055;

      const geo = new THREE.TubeGeometry(curve, 22, radius, 8, false);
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

  /* 3D — Pointer / Touch Raycasting */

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
        this.updateRubberbandPreview(ev);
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

  private updateRubberbandPreview(ev: PointerEvent): void {
    if (!this.activeFromPadId) return;
    this.updateNdc(ev);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const benchPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.6);
    const hitPoint = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(benchPlane, hitPoint)) return;

    const start = this.getPadWorldPos(this.activeFromPadId);
    const curve = this.createWireCurve(start, hitPoint, 0);
    const points = curve.getPoints(18);

    if (!this.previewLine) {
      const geo = new THREE.BufferGeometry().setFromPoints(points);
      const mat = new THREE.LineBasicMaterial({ color: WIRE_COLOR_HEX[this.activeWireColor] });
      this.previewLine = new THREE.Line(geo, mat);
      this.scene.add(this.previewLine);
    } else {
      this.previewLine.geometry.setFromPoints(points);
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

    // In Wire or Probe mode, prioritize solder pads first, then wires
    const padHits = this.raycaster.intersectObjects(activePadHits, false);
    if (padHits.length > 0) {
      const padId = padHits[0].object.userData.padId as string;
      this.callbacks.onPadTap(padId);
      return;
    }

    const wireHits = this.raycaster.intersectObjects(this.wireHitMeshes, false);
    if (wireHits.length > 0) {
      const wireId = wireHits[0].object.userData.wireId as string;
      this.callbacks.onWireTap(wireId);
      return;
    }

    this.callbacks.onEmptyTap();
  }

  /* 3D — Animation Loop (Morphing, Motor Spin, Fault Sparks & Magic Smoke) */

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

    // Pulse faulted wires
    const faultWires = new Set(report?.faultWireIds ?? []);
    const pulse = 0.45 + 0.45 * Math.sin(elapsed * 10);
    for (const [id, wv] of this.wireVisuals.entries()) {
      if (faultWires.has(id)) {
        wv.material.emissiveIntensity = pulse;
      }
    }

    // Smoke stopper shield pulse on battery junction
    const shieldMat = this.smokeShieldMesh.material as THREE.MeshBasicMaterial;
    if (report?.smokeStopperTripped) {
      shieldMat.opacity = 0.35 + 0.45 * Math.abs(Math.sin(elapsed * 7));
      const scale = 1 + 0.14 * Math.sin(elapsed * 7);
      this.smokeShieldMesh.scale.set(scale, scale, 1);
    } else {
      shieldMat.opacity = 0;
    }

    // Spawn sparks & rising magic smoke when unprotected critical fault occurs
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

    // Update & recycle active particles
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
      ? new THREE.Vector3((Math.random() - 0.5) * 3.5, 2.2 + Math.random() * 2.5, (Math.random() - 0.5) * 3.5)
      : new THREE.Vector3((Math.random() - 0.5) * 0.6, 1.3 + Math.random() * 0.8, (Math.random() - 0.5) * 0.6);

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
