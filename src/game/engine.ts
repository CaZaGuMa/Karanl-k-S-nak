import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CELL_SIZE,
  LEVEL_CONFIGS,
  MAX_AMMO,
  MAX_HP,
  MAX_MEDKITS,
  MEDKIT_HEAL,
  PLAYER_EYE_HEIGHT,
  PLAYER_RADIUS,
  WALL_HEIGHT,
  loadSaveRecord,
  persistSaveRecord,
  type ActiveSlot,
  type CreatureState,
  type GamePhase,
  type GridCoord,
  type HudSnapshot,
  type LevelConfig,
  type PickupSpawn,
  type SaveRecord,
} from './types';
import {
  findNextStepBFS,
  generateBunkerMaze,
  hasGridLineOfSight,
  type GeneratedMaze,
} from './maze';
import { BunkerAudio } from './audio';
import { createBunkerTextures, type BunkerTextureSet } from './textures';
import {
  createBlastDoor,
  createCreatureRig,
  createEmergencyLamp,
  createFlashlightRig,
  createPickupMesh,
  createShotgunRig,
  type BlastDoorRig,
  type CreatureRig,
  type FlashlightRig,
  type ShotgunRig,
} from './models';

interface CreatureEntity {
  id: string;
  rig: CreatureRig;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  state: CreatureState;
  patrol: GridCoord[];
  patrolIndex: number;
  targetX: number;
  targetZ: number;
  pathTimer: number;
  windupTimer: number;
  attackCooldown: number;
  hitFlash: number;
  animPhase: number;
  deathProgress: number;
}

interface PickupEntity {
  data: PickupSpawn;
  group: THREE.Group;
  light: THREE.PointLight;
  baseY: number;
  discovered: boolean;
}

interface LampEntity {
  bulbMat: THREE.MeshStandardMaterial;
  light: THREE.PointLight;
  baseIntensity: number;
  phase: number;
  flickerSpeed: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class BunkerGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private levelGroup: THREE.Group;
  private fxGroup: THREE.Group;
  private textures: BunkerTextureSet;
  private isSoftwareGl: boolean;
  private audio = new BunkerAudio();

  private flashlight: THREE.SpotLight;
  private flashlightTarget = new THREE.Object3D();
  private closeGlow: THREE.PointLight;
  private shotgunRig: ShotgunRig;
  private flashlightRig: FlashlightRig;

  private dustPoints: THREE.Points | null = null;
  private particles: Particle[] = [];
  private particleGeo: THREE.BoxGeometry;

  private frameId = 0;
  private lastTimestamp = 0;
  private hudEmitTimer = 0;
  private disposed = false;
  private contextLost = false;

  // Game state
  private phase: GamePhase = 'title';
  private levelIndex = 0;
  private config: LevelConfig = LEVEL_CONFIGS[0];
  private maze!: GeneratedMaze;
  private explored: number[][] = [];
  private exitDiscovered = false;
  private exitUnlocked = false;
  private exitOpenAmount = 0;
  private blastDoor: BlastDoorRig | null = null;

  private creatures: CreatureEntity[] = [];
  private pickups: PickupEntity[] = [];
  private lamps: LampEntity[] = [];

  // Player state
  private playerX = 6;
  private playerZ = 6;
  private playerYaw = 0;
  private playerPitch = 0;
  private hp = MAX_HP;
  private ammo = MAX_AMMO;
  private medkits = 1;
  private flashlightOn = true;
  private battery = 100;
  private stamina = 100;
  private activeSlot: ActiveSlot = 'shotgun';
  private keysCollected = 0;
  private keysTotal = 2;
  private killsTotal = 0;
  private elapsedSeconds = 0;
  private levelElapsedSeconds = 0;
  private invulnTimer = 0;
  private fireCooldown = 0;
  private pumpAnim = 0;
  private recoilAmount = 0;
  private muzzleTimer = 0;
  private stepAccum = 0;
  private bobPhase = 0;
  private hitstopTimer = 0;
  private shakeAmount = 0;
  private damageFlash = 0;
  private healFlash = 0;
  private noiseWarning = 0;
  private hitMarker = 0;
  private toastText = '';
  private toastKind: HudSnapshot['toastKind'] = 'info';
  private toastId = 0;
  private toastTimer = 0;
  private showMinimap = true;
  private saveRecord: SaveRecord = loadSaveRecord();
  private titleClock = 0;

  // Input state
  private keysHeld = new Set<string>();
  private pointerLocked = false;
  private draggingLook = false;
  private dragMoved = false;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0f12);
    this.scene.fog = new THREE.FogExp2(0x0b0f12, LEVEL_CONFIGS[0].fogDensity);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(72, w / h, 0.08, 70);
    this.scene.add(this.camera);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Studio environment map for crisp metallic reflections on gun, keys, and doors
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    pmrem.dispose();

    // Cool/warm bunker base fill so darkness feels moody instead of crushed black
    const hemi = new THREE.HemisphereLight(0x5b728c, 0x1b1713, 0.72);
    this.scene.add(hemi);

    // Player flashlight SpotLight attached to camera
    this.flashlight = new THREE.SpotLight(0xffe6ba, 26, 28, Math.PI / 5.2, 0.56, 1.55);
    this.flashlight.position.set(-0.22, -0.1, -0.1);
    this.flashlight.castShadow = !this.isSoftwareGl;
    this.flashlight.shadow.mapSize.width = 512;
    this.flashlight.shadow.mapSize.height = 512;
    this.flashlight.shadow.bias = -0.0006;
    this.flashlightTarget.position.set(-0.04, -0.08, -10);
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    // Subtle personal sense-light so walls right next to player stay dimly legible in stealth
    this.closeGlow = new THREE.PointLight(0x7c93aa, 1.6, 6.2, 2);
    this.closeGlow.position.set(0, -0.2, 0.1);
    this.camera.add(this.closeGlow);

    // First-person weapon & flashlight viewmodels
    this.shotgunRig = createShotgunRig();
    this.shotgunRig.root.position.set(0.32, -0.27, -0.44);
    this.camera.add(this.shotgunRig.root);

    this.flashlightRig = createFlashlightRig();
    this.flashlightRig.root.position.set(-0.34, -0.26, -0.42);
    this.flashlightRig.root.rotation.set(0.06, -0.08, 0);
    this.camera.add(this.flashlightRig.root);

    this.textures = createBunkerTextures(
      this.renderer.capabilities.getMaxAnisotropy(),
    );

    this.levelGroup = new THREE.Group();
    this.scene.add(this.levelGroup);

    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);

    this.particleGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    this.createDustField();

    this.buildLevel(0, true);
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud();
    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private createDustField(): void {
    const count = 180;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = Math.random() * 52;
      positions[i * 3 + 1] = 0.4 + Math.random() * (WALL_HEIGHT - 0.6);
      positions[i * 3 + 2] = Math.random() * 52;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xaab4bc,
      size: 0.065,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.scene.add(this.dustPoints);
  }

  private cellCenter(gx: number, gz: number): { x: number; z: number } {
    return {
      x: (gx + 0.5) * CELL_SIZE,
      z: (gz + 0.5) * CELL_SIZE,
    };
  }

  private clearLevelGroup(): void {
    this.levelGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => {
            if (m !== undefined) m.dispose();
          });
        } else if (mesh.material) {
          mesh.material.dispose();
        }
      }
    });
    this.levelGroup.clear();
    this.creatures = [];
    this.pickups = [];
    this.lamps = [];
    this.blastDoor = null;

    // Clear lingering particles
    for (const p of this.particles) {
      this.fxGroup.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];
  }

  private buildLevel(index: number, resetPlayerStats: boolean): void {
    this.clearLevelGroup();
    this.levelIndex = index;
    this.config = LEVEL_CONFIGS[index];
    this.maze = generateBunkerMaze(this.config);
    this.scene.fog = new THREE.FogExp2(0x0b0f12, this.config.fogDensity);

    const size = this.maze.size;
    this.explored = Array.from({ length: size }, () => Array(size).fill(0));
    this.exitDiscovered = false;
    this.exitUnlocked = false;
    this.exitOpenAmount = 0;
    this.keysCollected = 0;
    this.keysTotal = this.maze.pickups.filter((p) => p.kind === 'key').length;
    this.levelElapsedSeconds = 0;

    if (resetPlayerStats) {
      this.hp = MAX_HP;
      this.ammo = MAX_AMMO;
      this.medkits = 1;
      this.battery = 100;
      this.stamina = 100;
      this.flashlightOn = true;
      this.killsTotal = 0;
      this.elapsedSeconds = 0;
      this.activeSlot = 'shotgun';
    } else {
      // Carry over player survival state, gently refilling battery & granting +1 shell if completely empty
      this.battery = Math.min(100, this.battery + 35);
      this.stamina = 100;
      this.hp = Math.min(MAX_HP, Math.max(this.hp, 3));
      if (this.ammo === 0) this.ammo = 2;
      this.flashlightOn = true;
    }
    this.updateShotgunSideShells();

    // Shared materials for this level
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallMap,
      bumpMap: this.textures.wallBump,
      bumpScale: 0.065,
      roughnessMap: this.textures.wallRoughness,
      roughness: 0.92,
      metalness: 0.06,
    });
    const wallStripeMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallStripeMap,
      bumpMap: this.textures.wallBump,
      bumpScale: 0.065,
      roughnessMap: this.textures.wallRoughness,
      roughness: 0.88,
      metalness: 0.08,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      map: this.textures.floorMap,
      roughnessMap: this.textures.floorRoughness,
      roughness: 0.85,
      metalness: 0.12,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      map: this.textures.ceilingMap,
      roughness: 0.9,
      metalness: 0.28,
    });
    const pipeMat = new THREE.MeshStandardMaterial({
      color: 0x3b4246,
      metalness: 0.82,
      roughness: 0.44,
    });

    // Floor & Ceiling spans
    const totalSpan = size * CELL_SIZE;
    const floorGeo = new THREE.PlaneGeometry(totalSpan, totalSpan);
    this.textures.floorMap.repeat.set(size, size);
    this.textures.floorRoughness.repeat.set(size, size);
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(totalSpan / 2, 0, totalSpan / 2);
    floorMesh.receiveShadow = true;
    this.levelGroup.add(floorMesh);

    const ceilGeo = new THREE.PlaneGeometry(totalSpan, totalSpan);
    this.textures.ceilingMap.repeat.set(size, size);
    const ceilMesh = new THREE.Mesh(ceilGeo, ceilingMat);
    ceilMesh.rotation.x = Math.PI / 2;
    ceilMesh.position.set(totalSpan / 2, WALL_HEIGHT, totalSpan / 2);
    this.levelGroup.add(ceilMesh);

    // Walls (plain & hazard-stripe InstancedMeshes for crisp draw-call efficiency)
    const wallGeo = new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, CELL_SIZE);
    const plainPositions: GridCoord[] = [];
    const stripePositions: GridCoord[] = [];
    for (let z = 0; z < size; z++) {
      for (let x = 0; x < size; x++) {
        if (this.maze.grid[z][x] === 1) {
          if ((x * 7 + z * 13) % 4 === 0) {
            stripePositions.push({ x, z });
          } else {
            plainPositions.push({ x, z });
          }
        }
      }
    }

    const dummy = new THREE.Object3D();
    if (plainPositions.length > 0) {
      const inst = new THREE.InstancedMesh(wallGeo, wallMat, plainPositions.length);
      inst.castShadow = !this.isSoftwareGl;
      inst.receiveShadow = true;
      plainPositions.forEach((p, idx) => {
        dummy.position.set((p.x + 0.5) * CELL_SIZE, WALL_HEIGHT / 2, (p.z + 0.5) * CELL_SIZE);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.computeBoundingSphere();
      this.levelGroup.add(inst);
    }

    if (stripePositions.length > 0) {
      const inst = new THREE.InstancedMesh(wallGeo, wallStripeMat, stripePositions.length);
      inst.castShadow = !this.isSoftwareGl;
      inst.receiveShadow = true;
      stripePositions.forEach((p, idx) => {
        dummy.position.set((p.x + 0.5) * CELL_SIZE, WALL_HEIGHT / 2, (p.z + 0.5) * CELL_SIZE);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.computeBoundingSphere();
      this.levelGroup.add(inst);
    }

    // Industrial ceiling pipes running across main corridors for strong 3D depth cues
    const pipePositions: Array<{ x: number; z: number; rotY: number }> = [];
    for (let z = 1; z < size - 1; z++) {
      for (let x = 1; x < size - 1; x++) {
        if (this.maze.grid[z][x] !== 0) continue;
        if (this.maze.grid[z][x - 1] === 0 && this.maze.grid[z][x + 1] === 0 && (x + z) % 2 === 0) {
          pipePositions.push({ x, z, rotY: Math.PI / 2 });
        } else if (this.maze.grid[z - 1][x] === 0 && this.maze.grid[z + 1][x] === 0 && (x + z) % 2 === 0) {
          pipePositions.push({ x, z, rotY: 0 });
        }
      }
    }
    if (pipePositions.length > 0) {
      const pipeGeo = new THREE.CylinderGeometry(0.085, 0.085, CELL_SIZE, 8);
      pipeGeo.rotateX(Math.PI / 2);
      const pipeInst = new THREE.InstancedMesh(pipeGeo, pipeMat, pipePositions.length);
      pipePositions.forEach((p, idx) => {
        dummy.position.set(
          (p.x + 0.5) * CELL_SIZE,
          WALL_HEIGHT - 0.16,
          (p.z + 0.5) * CELL_SIZE,
        );
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pipeInst.setMatrixAt(idx, dummy.matrix);
      });
      pipeInst.computeBoundingSphere();
      this.levelGroup.add(pipeInst);
    }

    // Emergency cage lamps
    for (const lampCoord of this.maze.lamps) {
      const lamp = createEmergencyLamp();
      const center = this.cellCenter(lampCoord.x, lampCoord.z);
      lamp.group.position.set(center.x, 0, center.z);
      this.levelGroup.add(lamp.group);
      this.lamps.push({
        bulbMat: lamp.bulbMat,
        light: lamp.light,
        baseIntensity: 6.4,
        phase: Math.random() * Math.PI * 2,
        flickerSpeed: 2.2 + Math.random() * 6.5,
      });
    }

    // Exit blast door mounted flush against the exit cell wall
    const doorRig = createBlastDoor(this.textures);
    const exitCenter = this.cellCenter(this.maze.exit.x, this.maze.exit.z);
    const n = this.maze.exitNormal;
    doorRig.root.position.set(
      exitCenter.x - n.x * (CELL_SIZE * 0.44),
      0,
      exitCenter.z - n.z * (CELL_SIZE * 0.44),
    );
    doorRig.root.rotation.y = Math.atan2(n.x, n.z);
    this.levelGroup.add(doorRig.root);
    this.blastDoor = doorRig;

    // Pickups (keys, ammo boxes, batteries, medkits)
    for (const spawn of this.maze.pickups) {
      const { group, light } = createPickupMesh(spawn.kind);
      const c = this.cellCenter(spawn.gx, spawn.gz);
      const baseY = spawn.kind === 'key' ? 1.08 : 0.42;
      group.position.set(c.x, baseY, c.z);
      this.levelGroup.add(group);
      this.pickups.push({
        data: { ...spawn, collected: false },
        group,
        light,
        baseY,
        discovered: false,
      });
    }

    // Composite 3D creatures
    for (const cSpawn of this.maze.creatures) {
      const scale = 0.94 + Math.random() * 0.14;
      const rig = createCreatureRig(scale);
      const c = this.cellCenter(cSpawn.gx, cSpawn.gz);
      rig.root.position.set(c.x, 0, c.z);
      this.levelGroup.add(rig.root);
      this.creatures.push({
        id: cSpawn.id,
        rig,
        x: c.x,
        z: c.z,
        yaw: Math.random() * Math.PI * 2,
        hp: this.config.creatureHp,
        maxHp: this.config.creatureHp,
        state: 'patrol',
        patrol: cSpawn.patrol,
        patrolIndex: 0,
        targetX: c.x,
        targetZ: c.z,
        pathTimer: 0,
        windupTimer: 0,
        attackCooldown: 0,
        hitFlash: 0,
        animPhase: Math.random() * Math.PI * 2,
        deathProgress: 0,
      });
    }

    // Position player at spawn facing down an open corridor
    const sc = this.cellCenter(this.maze.spawn.x, this.maze.spawn.z);
    this.playerX = sc.x;
    this.playerZ = sc.z;
    this.playerPitch = 0;

    if (this.maze.grid[this.maze.spawn.z][this.maze.spawn.x + 1] === 0) {
      this.playerYaw = -Math.PI / 2; // look toward +X
    } else if (this.maze.grid[this.maze.spawn.z + 1][this.maze.spawn.x] === 0) {
      this.playerYaw = Math.PI; // look toward +Z
    } else {
      this.playerYaw = 0;
    }

    this.markExplored(this.maze.spawn.x, this.maze.spawn.z);
    this.updateCameraTransform(0);
  }

  private markExplored(gx: number, gz: number): void {
    const size = this.maze.size;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = gx + dx;
        const nz = gz + dz;
        if (nx >= 0 && nx < size && nz >= 0 && nz < size) {
          if (Math.abs(dx) + Math.abs(dz) <= 1 || this.maze.grid[nz][nx] === 0) {
            this.explored[nz][nx] = 1;
          }
        }
      }
    }

    // Mark exit/keys as discovered when close with line of sight
    const px = this.playerX / CELL_SIZE;
    const pz = this.playerZ / CELL_SIZE;
    for (const p of this.pickups) {
      if (p.data.kind === 'key' && !p.discovered) {
        const d = Math.hypot(p.data.gx + 0.5 - px, p.data.gz + 0.5 - pz);
        if (
          d < 3.4 &&
          hasGridLineOfSight(this.maze.grid, px, pz, p.data.gx + 0.5, p.data.gz + 0.5)
        ) {
          p.discovered = true;
        }
      }
    }
    if (!this.exitDiscovered) {
      const d = Math.hypot(this.maze.exit.x + 0.5 - px, this.maze.exit.z + 0.5 - pz);
      if (
        d < 3.8 &&
        hasGridLineOfSight(this.maze.grid, px, pz, this.maze.exit.x + 0.5, this.maze.exit.z + 0.5)
      ) {
        this.exitDiscovered = true;
      }
    }
  }

  private showToast(text: string, kind: HudSnapshot['toastKind'] = 'info'): void {
    this.toastText = text;
    this.toastKind = kind;
    this.toastId++;
    this.toastTimer = 2.6;
  }

  private updateShotgunSideShells(): void {
    this.shotgunRig.shells.forEach((shell, i) => {
      shell.visible = i < this.ammo;
    });
  }

  // --- Public API called from React shell ---

  public startNewGame(): void {
    this.audio.unlock();
    this.audio.setAmbienceActive(true);
    this.buildLevel(0, true);
    this.phase = 'playing';
    this.showToast(`Kat 1: ${this.config.name} · ${this.keysTotal} anahtarı bul`, 'info');
    this.requestPointerLockSafe();
    this.emitHud();
  }

  public nextLevel(): void {
    this.audio.unlock();
    this.audio.setAmbienceActive(true);
    if (this.levelIndex + 1 < LEVEL_CONFIGS.length) {
      this.buildLevel(this.levelIndex + 1, false);
      this.phase = 'playing';
      this.showToast(
        `Kat ${this.config.level}: ${this.config.name} · ${this.keysTotal} anahtar`,
        'info',
      );
      this.requestPointerLockSafe();
    } else {
      this.phase = 'victory';
    }
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.audio.setAmbienceActive(false);
      this.keysHeld.clear();
      this.exitPointerLockSafe();
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.audio.unlock();
      this.audio.setAmbienceActive(true);
      this.requestPointerLockSafe();
      this.emitHud();
    }
  }

  public returnToTitle(): void {
    this.phase = 'title';
    this.audio.setAmbienceActive(false);
    this.keysHeld.clear();
    this.exitPointerLockSafe();
    this.buildLevel(0, true);
    this.emitHud();
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud();
  }

  public toggleMinimap(): void {
    this.showMinimap = !this.showMinimap;
    this.emitHud();
  }

  public toggleFlashlight(): void {
    if (this.phase !== 'playing') return;
    if (!this.flashlightOn && this.battery <= 0.5) {
      this.audio.playEmptyClick();
      this.showToast('Fener pili bitti!', 'danger');
      return;
    }
    this.flashlightOn = !this.flashlightOn;
    this.activeSlot = 'flashlight';
    this.audio.playFlashlightToggle(this.flashlightOn);
    this.emitHud();
  }

  public selectSlot(slot: ActiveSlot): void {
    if (this.phase !== 'playing') return;
    if (slot === 'flashlight') {
      this.toggleFlashlight();
    } else if (slot === 'shotgun') {
      this.activeSlot = 'shotgun';
      this.emitHud();
    } else if (slot === 'medkit') {
      this.activeSlot = 'medkit';
      this.useMedkit();
    }
  }

  public useMedkit(): void {
    if (this.phase !== 'playing') return;
    if (this.medkits <= 0) {
      this.showToast('Sağlık çantan yok', 'danger');
      return;
    }
    if (this.hp >= MAX_HP) {
      this.showToast('Canın zaten dolu', 'info');
      return;
    }
    this.medkits--;
    const gained = Math.min(MAX_HP - this.hp, MEDKIT_HEAL);
    this.hp = Math.min(MAX_HP, this.hp + MEDKIT_HEAL);
    this.healFlash = 0.7;
    this.audio.playHeal();
    this.showToast(`+${gained} can yenilendi`, 'heal');
    this.emitHud();
  }

  public fireShotgun(): void {
    if (this.phase !== 'playing') return;
    if (this.fireCooldown > 0) return;

    this.activeSlot = 'shotgun';
    if (this.ammo <= 0) {
      this.fireCooldown = 0.25;
      this.audio.playEmptyClick();
      this.showToast('Mermi bitti! Kutu ara', 'danger');
      this.emitHud();
      return;
    }

    this.ammo--;
    this.updateShotgunSideShells();
    this.fireCooldown = 0.64;
    this.pumpAnim = 1.0;
    this.recoilAmount = 1.0;
    this.muzzleTimer = 0.085;
    this.shakeAmount = Math.max(this.shakeAmount, 0.36);
    this.noiseWarning = 1.0;
    this.audio.playShotgunBlast();

    // Broadcast loud acoustic alert to nearby creatures
    const alertedCount = this.emitNoise(this.playerX, this.playerZ, this.config.hearingRadius);
    if (alertedCount > 0) {
      this.showToast(
        `${alertedCount} yaratık tüfek sesini duydu!`,
        'danger',
      );
    }

    // Muzzle spark burst
    this.camera.getWorldDirection(_forward);
    const sparkOriginX = this.playerX + _forward.x * 0.9;
    const sparkOriginZ = this.playerZ + _forward.z * 0.9;
    this.spawnParticles(sparkOriginX, PLAYER_EYE_HEIGHT - 0.14, sparkOriginZ, 0xffb857, 10, 4.8);

    // Hit evaluation against living creatures in forward shotgun cone with clear wall LOS
    const pxGrid = this.playerX / CELL_SIZE;
    const pzGrid = this.playerZ / CELL_SIZE;
    let bestCreature: CreatureEntity | null = null;
    let bestDist = Infinity;

    for (const c of this.creatures) {
      if (c.state === 'dead') continue;
      const dx = c.x - this.playerX;
      const dz = c.z - this.playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist > 15.5) continue;

      const invD = dist > 0.001 ? 1 / dist : 0;
      const dot = (dx * invD) * _forward.x + (dz * invD) * _forward.z;
      const minDot = dist < 3.5 ? 0.65 : 0.86;
      if (dot < minDot) continue;

      const cxGrid = c.x / CELL_SIZE;
      const czGrid = c.z / CELL_SIZE;
      if (!hasGridLineOfSight(this.maze.grid, pxGrid, pzGrid, cxGrid, czGrid)) {
        continue;
      }

      if (dist < bestDist) {
        bestDist = dist;
        bestCreature = c;
      }
    }

    if (bestCreature) {
      const dmg = bestDist <= 8.5 ? 2 : 1;
      bestCreature.hp -= dmg;
      bestCreature.hitFlash = 0.22;
      this.hitMarker = 1.0;

      // Knockback creature slightly
      const pushX = bestCreature.x - this.playerX;
      const pushZ = bestCreature.z - this.playerZ;
      const pushLen = Math.hypot(pushX, pushZ) || 1;
      this.tryMoveEntity(
        bestCreature,
        (pushX / pushLen) * 0.65,
        (pushZ / pushLen) * 0.65,
        0.55,
      );

      this.spawnParticles(bestCreature.x, 1.35, bestCreature.z, 0xa82e26, 14, 5.2);

      if (bestCreature.hp <= 0) {
        bestCreature.state = 'dead';
        bestCreature.deathProgress = 0;
        this.killsTotal++;
        this.hitstopTimer = 0.06;
        this.shakeAmount = Math.max(this.shakeAmount, 0.5);
        this.audio.playCreatureDeath();
        this.showToast('Yaratık etkisiz hale getirildi', 'info');
      } else {
        bestCreature.state = 'chase';
        bestCreature.windupTimer = 0;
        bestCreature.attackCooldown = 0.55;
        this.hitstopTimer = 0.035;
      }
    }

    this.emitHud();
  }

  private emitNoise(x: number, z: number, radius: number): number {
    let alerted = 0;
    for (const c of this.creatures) {
      if (c.state === 'dead') continue;
      const d = Math.hypot(c.x - x, c.z - z);
      if (d <= radius) {
        c.targetX = x;
        c.targetZ = z;
        c.pathTimer = 0;
        if (c.state === 'patrol') {
          c.state = 'investigate';
          this.audio.playCreatureAlert();
          alerted++;
        } else if (c.state === 'investigate') {
          alerted++;
        }
      }
    }
    return alerted;
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed: number,
  ): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= 60) {
        const oldest = this.particles.shift()!;
        this.fxGroup.remove(oldest.mesh);
        (oldest.mesh.material as THREE.Material).dispose();
      }
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.92,
      });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, y, z);
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.65) * speed;
      this.fxGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 0.8 + Math.random() * 2.6,
        vz: Math.sin(angle) * spd,
        life: 0.25 + Math.random() * 0.35,
        maxLife: 0.6,
      });
    }
  }

  private requestPointerLockSafe(): void {
    try {
      if (
        document.pointerLockElement !== this.renderer.domElement &&
        this.renderer.domElement.requestPointerLock
      ) {
        const res = this.renderer.domElement.requestPointerLock() as unknown as
          | Promise<void>
          | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Iframe/sandbox rejected pointer lock — drag-to-look & Q/E work seamlessly.
          });
        }
      }
    } catch {
      // Ignore pointer lock restrictions.
    }
  }

  private exitPointerLockSafe(): void {
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {
      // Ignore.
    }
  }

  // --- Event binding ---

  private onKeyDown = (e: KeyboardEvent) => {
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Space'
    ) {
      e.preventDefault();
    }

    if (e.repeat) {
      this.keysHeld.add(e.code);
      return;
    }

    if (this.phase === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        this.startNewGame();
      }
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (this.phase === 'levelClear' && (e.code === 'Enter' || e.code === 'Space')) {
      this.nextLevel();
      return;
    }

    if (
      (this.phase === 'gameover' || this.phase === 'victory') &&
      (e.code === 'Enter' || e.code === 'KeyR')
    ) {
      this.startNewGame();
      return;
    }

    if (this.phase !== 'playing') return;

    this.keysHeld.add(e.code);

    if (e.code === 'KeyF' || e.code === 'Digit1') {
      this.toggleFlashlight();
    } else if (e.code === 'Digit2') {
      this.selectSlot('shotgun');
    } else if (e.code === 'KeyH' || e.code === 'Digit3') {
      this.useMedkit();
    } else if (e.code === 'KeyM') {
      this.toggleMinimap();
    } else if (e.code === 'Space') {
      this.fireShotgun();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
  };

  private onBlur = () => {
    this.keysHeld.clear();
    this.draggingLook = false;
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    if (this.pointerLocked) {
      this.playerYaw -= e.movementX * 0.0024;
      this.playerPitch = THREE.MathUtils.clamp(
        this.playerPitch - e.movementY * 0.002,
        -0.55,
        0.55,
      );
    } else if (this.draggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (
        !this.dragMoved &&
        Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY) > 6
      ) {
        this.dragMoved = true;
      }
      this.playerYaw -= dx * 0.0046;
      this.playerPitch = THREE.MathUtils.clamp(
        this.playerPitch - dy * 0.0038,
        -0.55,
        0.55,
      );
    }
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    if (e.target !== this.renderer.domElement) return;
    this.audio.unlock();

    if (e.button === 2) {
      this.draggingLook = true;
      this.dragMoved = true;
      this.pointerDownX = e.clientX;
      this.pointerDownY = e.clientY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      return;
    }

    if (e.button === 0) {
      if (this.pointerLocked) {
        this.fireShotgun();
      } else {
        this.draggingLook = true;
        this.dragMoved = false;
        this.pointerDownX = e.clientX;
        this.pointerDownY = e.clientY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.requestPointerLockSafe();
      }
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (
      this.phase === 'playing' &&
      !this.pointerLocked &&
      this.draggingLook &&
      !this.dragMoved &&
      e.button === 0 &&
      e.target === this.renderer.domElement
    ) {
      this.fireShotgun();
    }
    this.draggingLook = false;
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.phase === 'playing') {
      e.preventDefault();
    }
  };

  private onResize = () => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };

  private onContextRestored = () => {
    this.contextLost = false;
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.onMouseDown);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  // --- Collision helpers ---

  private isWallAtWorld(x: number, z: number, radius: number): boolean {
    const size = this.maze.size;
    const minGx = Math.floor((x - radius) / CELL_SIZE);
    const maxGx = Math.floor((x + radius) / CELL_SIZE);
    const minGz = Math.floor((z - radius) / CELL_SIZE);
    const maxGz = Math.floor((z + radius) / CELL_SIZE);

    for (let gz = minGz; gz <= maxGz; gz++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        if (gx < 0 || gx >= size || gz < 0 || gz >= size) return true;
        if (this.maze.grid[gz][gx] === 1) return true;
      }
    }
    return false;
  }

  private tryMoveEntity(
    pos: { x: number; z: number },
    dx: number,
    dz: number,
    radius: number,
  ): void {
    if (!this.isWallAtWorld(pos.x + dx, pos.z, radius)) {
      pos.x += dx;
    }
    if (!this.isWallAtWorld(pos.x, pos.z + dz, radius)) {
      pos.z += dz;
    }
  }

  // --- Simulation step ---

  private update(dt: number): void {
    // Ambient emergency lamp flicker always runs
    const nowSec = performance.now() * 0.001;
    for (const lamp of this.lamps) {
      const wave =
        Math.sin(nowSec * lamp.flickerSpeed + lamp.phase) *
        Math.sin(nowSec * lamp.flickerSpeed * 2.7 + lamp.phase);
      const flick = wave > 0.72 ? 0.35 : 0.92 + wave * 0.14;
      lamp.light.intensity = lamp.baseIntensity * flick;
      lamp.bulbMat.emissiveIntensity = 2.2 * flick;
    }

    // Floating dust drift
    if (this.dustPoints) {
      this.dustPoints.rotation.y += dt * 0.008;
    }

    // Title screen cinematic corridor camera drift
    if (this.phase === 'title') {
      this.titleClock += dt;
      const sc = this.cellCenter(this.maze.spawn.x, this.maze.spawn.z);
      const baseYaw =
        this.maze.grid[this.maze.spawn.z][this.maze.spawn.x + 1] === 0
          ? -Math.PI / 2
          : Math.PI;
      this.camera.position.set(
        sc.x + Math.sin(this.titleClock * 0.38) * 0.45,
        PLAYER_EYE_HEIGHT + Math.sin(this.titleClock * 0.85) * 0.06,
        sc.z + Math.cos(this.titleClock * 0.31) * 0.35,
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = baseYaw + Math.sin(this.titleClock * 0.25) * 0.24;
      this.camera.rotation.x = -0.02 + Math.sin(this.titleClock * 0.4) * 0.03;
      this.flashlight.intensity = 22 + Math.sin(this.titleClock * 6.0) * 1.1;
      this.shotgunRig.root.visible = false;
      this.flashlightRig.root.visible = false;
      return;
    }

    this.shotgunRig.root.visible = true;
    this.flashlightRig.root.visible = true;

    if (this.phase !== 'playing') {
      return;
    }

    // Hitstop freeze frame on heavy kills
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    this.elapsedSeconds += dt;
    this.levelElapsedSeconds += dt;

    // Timers
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.muzzleTimer > 0) this.muzzleTimer = Math.max(0, this.muzzleTimer - dt);
    if (this.pumpAnim > 0) this.pumpAnim = Math.max(0, this.pumpAnim - dt * 2.2);
    if (this.recoilAmount > 0) this.recoilAmount = Math.max(0, this.recoilAmount - dt * 5.2);
    if (this.shakeAmount > 0) this.shakeAmount = Math.max(0, this.shakeAmount - dt * 2.6);
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    if (this.healFlash > 0) this.healFlash = Math.max(0, this.healFlash - dt * 1.9);
    if (this.noiseWarning > 0) this.noiseWarning = Math.max(0, this.noiseWarning - dt * 0.55);
    if (this.hitMarker > 0) this.hitMarker = Math.max(0, this.hitMarker - dt * 4.0);
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastText = '';
    }

    // Keyboard turning (accessible fallback for non-pointer-lock environments)
    const turnSpeed = 2.25;
    if (this.keysHeld.has('KeyQ') || this.keysHeld.has('ArrowLeft')) {
      this.playerYaw += turnSpeed * dt;
    }
    if (this.keysHeld.has('KeyE') || this.keysHeld.has('ArrowRight')) {
      this.playerYaw -= turnSpeed * dt;
    }

    // Movement vector
    let moveFwd = 0;
    let moveStrafe = 0;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) moveFwd += 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) moveFwd -= 1;
    if (this.keysHeld.has('KeyA')) moveStrafe -= 1;
    if (this.keysHeld.has('KeyD')) moveStrafe += 1;

    const moving = moveFwd !== 0 || moveStrafe !== 0;
    const wantsSprint =
      (this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight')) &&
      moving &&
      this.stamina > 2;

    if (wantsSprint) {
      this.stamina = Math.max(0, this.stamina - dt * 26);
    } else {
      this.stamina = Math.min(100, this.stamina + dt * (moving ? 9 : 18));
    }

    const speed = wantsSprint ? 6.2 : 4.25;
    const targetFov = wantsSprint ? 77 : 72;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
    this.camera.updateProjectionMatrix();

    if (moving) {
      const len = Math.hypot(moveFwd, moveStrafe);
      moveFwd /= len;
      moveStrafe /= len;

      _forward.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
      _right.crossVectors(_forward, _up).normalize();

      const dx = (_forward.x * moveFwd + _right.x * moveStrafe) * speed * dt;
      const dz = (_forward.z * moveFwd + _right.z * moveStrafe) * speed * dt;
      const pPos = { x: this.playerX, z: this.playerZ };
      this.tryMoveEntity(pPos, dx, dz, PLAYER_RADIUS);
      const movedDist = Math.hypot(pPos.x - this.playerX, pPos.z - this.playerZ);
      this.playerX = pPos.x;
      this.playerZ = pPos.z;

      this.bobPhase += dt * (wantsSprint ? 13 : 8.5);
      this.stepAccum += movedDist;
      if (this.stepAccum >= (wantsSprint ? 2.15 : 1.75)) {
        this.stepAccum = 0;
        this.audio.playFootstep(wantsSprint);
        if (wantsSprint) {
          this.emitNoise(this.playerX, this.playerZ, 8.8);
        }
      }
    } else {
      this.bobPhase += dt * 1.4;
    }

    // Update explored map around player
    this.markExplored(
      Math.floor(this.playerX / CELL_SIZE),
      Math.floor(this.playerZ / CELL_SIZE),
    );

    // Battery & flashlight intensity
    if (this.flashlightOn) {
      this.battery = Math.max(0, this.battery - dt * 1.15);
      if (this.battery <= 0) {
        this.flashlightOn = false;
        this.audio.playFlashlightToggle(false);
        this.showToast('Fener pili bitti!', 'danger');
      }
    }
    const lowFlicker =
      this.flashlightOn && this.battery < 18
        ? Math.sin(nowSec * 31) > 0.45
          ? 0.35
          : 1.0
        : 1.0;
    const batteryScale = 0.52 + (this.battery / 100) * 0.48;
    const targetLight = this.flashlightOn ? 27 * batteryScale * lowFlicker : 0;
    this.flashlight.intensity = THREE.MathUtils.damp(
      this.flashlight.intensity,
      targetLight,
      18,
      dt,
    );
    this.flashlightRig.lensMat.emissiveIntensity = this.flashlightOn
      ? 2.2 * batteryScale * lowFlicker
      : 0.0;

    // Pickups animation & collection
    for (const p of this.pickups) {
      if (p.data.collected) continue;
      p.group.rotation.y += dt * (p.data.kind === 'key' ? 1.8 : 1.1);
      p.group.position.y = p.baseY + Math.sin(nowSec * 2.6 + p.data.gx) * 0.09;

      const pc = this.cellCenter(p.data.gx, p.data.gz);
      if (Math.hypot(this.playerX - pc.x, this.playerZ - pc.z) < 1.35) {
        this.collectPickup(p);
      }
    }

    // Blast door unlock slide animation & level clear check
    if (this.blastDoor && this.exitUnlocked) {
      this.exitOpenAmount = Math.min(1, this.exitOpenAmount + dt * 1.15);
      const slide = this.exitOpenAmount * (CELL_SIZE * 0.34);
      this.blastDoor.leftLeaf.position.x = -CELL_SIZE * 0.185 - slide;
      this.blastDoor.rightLeaf.position.x = CELL_SIZE * 0.185 + slide;

      const ec = this.cellCenter(this.maze.exit.x, this.maze.exit.z);
      if (Math.hypot(this.playerX - ec.x, this.playerZ - ec.z) < 1.65) {
        this.completeLevel();
        return;
      }
    }

    // Update creatures AI
    this.updateCreatures(dt);

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.fxGroup.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 9.8 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 6;
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, p.life / p.maxLife);
    }

    // Update camera & first-person rigs
    this.updateCameraTransform(moving ? (wantsSprint ? 1.0 : 0.55) : 0.08);

    // Throttled HUD updates
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.06) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private collectPickup(p: PickupEntity): void {
    const k = p.data.kind;
    if (k === 'ammo' && this.ammo >= MAX_AMMO) {
      return;
    }
    if (k === 'medkit' && this.medkits >= MAX_MEDKITS) {
      return;
    }
    if (k === 'battery' && this.battery >= 99) {
      return;
    }

    p.data.collected = true;
    p.group.visible = false;
    this.audio.playPickup(k);

    if (k === 'key') {
      this.keysCollected++;
      this.showToast(
        `Anahtar bulundu (${this.keysCollected}/${this.keysTotal})`,
        'key',
      );
      if (this.keysCollected >= this.keysTotal && !this.exitUnlocked) {
        this.exitUnlocked = true;
        this.exitDiscovered = true;
        if (this.blastDoor) {
          this.blastDoor.beaconMat.color.setHex(0x4ea876);
          this.blastDoor.beaconMat.emissive.setHex(0x4ea876);
          this.blastDoor.beaconLight.color.setHex(0x4ea876);
          this.blastDoor.beaconLight.intensity = 9.0;
        }
        this.audio.playDoorUnlock();
        this.showToast('Çıkış kapısının kilidi açıldı!', 'key');
      }
    } else if (k === 'ammo') {
      const gained = Math.min(MAX_AMMO - this.ammo, 3);
      this.ammo = Math.min(MAX_AMMO, this.ammo + 3);
      this.updateShotgunSideShells();
      this.showToast(`+${gained} pompalı mermisi alındı`, 'info');
    } else if (k === 'battery') {
      this.battery = Math.min(100, this.battery + 45);
      this.showToast('Fener pili şarj edildi', 'info');
    } else if (k === 'medkit') {
      this.medkits = Math.min(MAX_MEDKITS, this.medkits + 1);
      this.showToast('Sağlık çantası alındı', 'heal');
    }

    this.emitHud();
  }

  private completeLevel(): void {
    this.exitPointerLockSafe();
    this.audio.setAmbienceActive(false);
    this.audio.playVictory();

    const reachedLevel = this.levelIndex + 1;
    if (reachedLevel > this.saveRecord.bestLevel) {
      this.saveRecord.bestLevel = reachedLevel;
    }

    if (this.levelIndex + 1 >= LEVEL_CONFIGS.length) {
      if (
        this.saveRecord.bestVictoryTime === null ||
        this.elapsedSeconds < this.saveRecord.bestVictoryTime
      ) {
        this.saveRecord.bestVictoryTime = Math.floor(this.elapsedSeconds);
      }
      this.phase = 'victory';
    } else {
      this.phase = 'levelClear';
    }

    persistSaveRecord(this.saveRecord);
    this.emitHud();
  }

  private updateCreatures(dt: number): void {
    const pxG = this.playerX / CELL_SIZE;
    const pzG = this.playerZ / CELL_SIZE;

    for (const c of this.creatures) {
      if (c.state === 'dead') {
        if (c.deathProgress < 1) {
          c.deathProgress = Math.min(1, c.deathProgress + dt * 2.6);
          c.rig.body.rotation.x = -c.deathProgress * (Math.PI / 2 - 0.1);
          c.rig.body.position.y = -c.deathProgress * 0.2;
          c.rig.eyeMat.emissiveIntensity = (1 - c.deathProgress) * 2.5;
          c.rig.shadowMesh.scale.setScalar(1 + c.deathProgress * 0.35);
        }
        continue;
      }

      if (c.attackCooldown > 0) {
        c.attackCooldown = Math.max(0, c.attackCooldown - dt);
      }
      if (c.hitFlash > 0) {
        c.hitFlash = Math.max(0, c.hitFlash - dt);
        c.rig.skinMat.emissive.setHex(c.hitFlash > 0 ? 0x8f241c : 0x000000);
        c.rig.skinMat.emissiveIntensity = c.hitFlash > 0 ? 1.5 : 0;
      }

      const dxP = this.playerX - c.x;
      const dzP = this.playerZ - c.z;
      const distP = Math.hypot(dxP, dzP);
      const sightRange = this.flashlightOn
        ? this.config.sightLightRadius
        : this.config.sightDarkRadius;
      const cxG = c.x / CELL_SIZE;
      const czG = c.z / CELL_SIZE;
      const canSeePlayer =
        distP <= sightRange &&
        hasGridLineOfSight(this.maze.grid, cxG, czG, pxG, pzG);

      // State transitions
      if (c.state === 'windup') {
        c.windupTimer -= dt;
        // Face player aggressively during telegraph
        const aimYaw = Math.atan2(dxP, dzP);
        c.yaw = this.dampAngle(c.yaw, aimYaw, 10, dt);

        // Telegraph pose: arms high, crimson glaring eyes
        c.rig.leftArm.rotation.x = THREE.MathUtils.damp(c.rig.leftArm.rotation.x, -2.1, 12, dt);
        c.rig.rightArm.rotation.x = THREE.MathUtils.damp(c.rig.rightArm.rotation.x, -2.1, 12, dt);
        c.rig.body.rotation.x = THREE.MathUtils.damp(c.rig.body.rotation.x, -0.18, 10, dt);
        c.rig.eyeMat.emissive.setHex(0xff1e10);
        c.rig.eyeMat.emissiveIntensity = 5.5;

        if (c.windupTimer <= 0) {
          c.state = 'attack';
          if (distP < 2.35 && this.invulnTimer <= 0) {
            this.damagePlayer(c);
          }
          c.attackCooldown = 1.05;
          c.state = 'chase';
        }
        c.rig.root.position.set(c.x, 0, c.z);
        c.rig.root.rotation.y = c.yaw;
        continue;
      }

      if (canSeePlayer) {
        if (c.state === 'patrol') {
          this.audio.playCreatureAlert();
        }
        c.state = 'chase';
        c.targetX = this.playerX;
        c.targetZ = this.playerZ;
      } else if (c.state === 'chase' && distP > sightRange * 1.35) {
        c.state = 'investigate';
      }

      // Check close melee telegraph trigger
      if (distP < 1.85 && c.attackCooldown <= 0 && c.state !== 'patrol') {
        c.state = 'windup';
        c.windupTimer = 0.44;
        this.audio.playCreatureWindup();
        continue;
      }

      // Pathfinding step along BFS grid
      c.pathTimer -= dt;
      if (c.pathTimer <= 0) {
        c.pathTimer = c.state === 'chase' ? 0.25 : 0.48;
        const myCellX = THREE.MathUtils.clamp(Math.floor(c.x / CELL_SIZE), 0, this.maze.size - 1);
        const myCellZ = THREE.MathUtils.clamp(Math.floor(c.z / CELL_SIZE), 0, this.maze.size - 1);

        let destX = c.targetX;
        let destZ = c.targetZ;
        if (c.state === 'patrol' && c.patrol.length > 0) {
          const wp = c.patrol[c.patrolIndex % c.patrol.length];
          const wc = this.cellCenter(wp.x, wp.z);
          destX = wc.x;
          destZ = wc.z;
          if (Math.hypot(c.x - wc.x, c.z - wc.z) < 1.0) {
            c.patrolIndex = (c.patrolIndex + 1) % c.patrol.length;
          }
        } else if (c.state === 'investigate') {
          if (Math.hypot(c.x - c.targetX, c.z - c.targetZ) < 1.1) {
            c.state = 'patrol';
          }
        }

        const goalGX = THREE.MathUtils.clamp(Math.floor(destX / CELL_SIZE), 0, this.maze.size - 1);
        const goalGZ = THREE.MathUtils.clamp(Math.floor(destZ / CELL_SIZE), 0, this.maze.size - 1);
        const nextCell = findNextStepBFS(
          this.maze.grid,
          myCellX,
          myCellZ,
          goalGX,
          goalGZ,
        );
        if (nextCell) {
          const nc = this.cellCenter(nextCell.x, nextCell.z);
          c.targetX = c.state === 'chase' && canSeePlayer ? this.playerX : nc.x;
          c.targetZ = c.state === 'chase' && canSeePlayer ? this.playerZ : nc.z;
        }
      }

      // Move creature toward target
      const mdx = c.targetX - c.x;
      const mdz = c.targetZ - c.z;
      const mLen = Math.hypot(mdx, mdz);
      const speed =
        c.state === 'chase'
          ? this.config.creatureChaseSpeed
          : c.state === 'investigate'
            ? (this.config.creatureSpeed + this.config.creatureChaseSpeed) * 0.5
            : this.config.creatureSpeed;

      if (mLen > 0.12) {
        const vx = (mdx / mLen) * speed * dt;
        const vz = (mdz / mLen) * speed * dt;
        this.tryMoveEntity(c, vx, vz, 0.58);
        const wantYaw = Math.atan2(mdx, mdz);
        c.yaw = this.dampAngle(c.yaw, wantYaw, 6.5, dt);
      }

      // Soft separation from other living creatures
      for (const other of this.creatures) {
        if (other === c || other.state === 'dead') continue;
        const sx = c.x - other.x;
        const sz = c.z - other.z;
        const sd = Math.hypot(sx, sz);
        if (sd > 0.01 && sd < 1.35) {
          const push = (1.35 - sd) * dt * 2.4;
          this.tryMoveEntity(c, (sx / sd) * push, (sz / sd) * push, 0.58);
        }
      }

      // Procedural stalker gait animation
      const strideFreq = c.state === 'chase' ? 11.0 : 6.2;
      c.animPhase += dt * strideFreq;
      const swing = Math.sin(c.animPhase);
      c.rig.leftLeg.rotation.x = swing * 0.52;
      c.rig.rightLeg.rotation.x = -swing * 0.52;
      c.rig.leftArm.rotation.x =
        c.state === 'chase' ? -0.9 + -swing * 0.36 : -0.25 + -swing * 0.32;
      c.rig.rightArm.rotation.x =
        c.state === 'chase' ? -0.9 + swing * 0.36 : -0.25 + swing * 0.32;
      c.rig.body.position.y = Math.abs(Math.sin(c.animPhase)) * 0.09;
      c.rig.body.rotation.x = THREE.MathUtils.damp(
        c.rig.body.rotation.x,
        c.state === 'chase' ? 0.24 : 0.08,
        8,
        dt,
      );
      c.rig.head.rotation.z = Math.sin(c.animPhase * 0.5) * 0.08;
      c.rig.eyeMat.emissive.setHex(c.state === 'chase' ? 0xff4620 : 0xff9e38);
      c.rig.eyeMat.emissiveIntensity = c.state === 'chase' ? 4.2 : 2.6;

      c.rig.root.position.set(c.x, 0, c.z);
      c.rig.root.rotation.y = c.yaw;
    }
  }

  private damagePlayer(attacker: CreatureEntity): void {
    this.hp = Math.max(0, this.hp - 1);
    this.invulnTimer = 0.95;
    this.damageFlash = 0.95;
    this.shakeAmount = 0.65;
    this.hitstopTimer = 0.045;
    this.audio.playPlayerHit();

    // Knock player slightly back from attacker
    const kx = this.playerX - attacker.x;
    const kz = this.playerZ - attacker.z;
    const kl = Math.hypot(kx, kz) || 1;
    const pPos = { x: this.playerX, z: this.playerZ };
    this.tryMoveEntity(pPos, (kx / kl) * 0.72, (kz / kl) * 0.72, PLAYER_RADIUS);
    this.playerX = pPos.x;
    this.playerZ = pPos.z;

    if (this.hp <= 0) {
      this.phase = 'gameover';
      this.exitPointerLockSafe();
      this.audio.setAmbienceActive(false);
      this.audio.playGameOver();
      if (this.levelIndex + 1 > this.saveRecord.bestLevel) {
        this.saveRecord.bestLevel = this.levelIndex + 1;
        persistSaveRecord(this.saveRecord);
      }
    } else {
      this.showToast(`Yaratık saldırdı! Kalan can: ${this.hp}/6`, 'danger');
    }
    this.emitHud();
  }

  private dampAngle(current: number, target: number, lambda: number, dt: number): number {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * (1 - Math.exp(-lambda * dt));
  }

  private updateCameraTransform(bobScale: number): void {
    const bobY = Math.sin(this.bobPhase) * 0.055 * bobScale;
    const bobX = Math.cos(this.bobPhase * 0.5) * 0.03 * bobScale;
    const shakeX = (Math.random() - 0.5) * 0.09 * this.shakeAmount;
    const shakeY = (Math.random() - 0.5) * 0.09 * this.shakeAmount;

    this.camera.position.set(
      this.playerX + bobX + shakeX,
      PLAYER_EYE_HEIGHT + bobY + shakeY,
      this.playerZ,
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.playerYaw;
    this.camera.rotation.x = this.playerPitch + this.recoilAmount * 0.095;

    // Shotgun viewmodel recoil & pump-action animation
    const pumpShift = Math.sin(this.pumpAnim * Math.PI) * 0.14;
    this.shotgunRig.pump.position.z = -0.31 + pumpShift;
    this.shotgunRig.root.position.set(
      0.32 + Math.cos(this.bobPhase * 0.5) * 0.012 * bobScale,
      -0.27 + Math.sin(this.bobPhase) * 0.014 * bobScale - this.recoilAmount * 0.03,
      -0.44 + this.recoilAmount * 0.14,
    );
    this.shotgunRig.root.rotation.set(
      this.recoilAmount * 0.28,
      this.activeSlot === 'shotgun' ? 0 : -0.05,
      0,
    );
    this.shotgunRig.muzzleFlash.visible = this.muzzleTimer > 0;
    this.shotgunRig.muzzleLight.intensity = this.muzzleTimer > 0 ? 18 : 0;

    // Flashlight viewmodel subtle bob
    this.flashlightRig.root.position.set(
      -0.34 + Math.cos(this.bobPhase * 0.5) * 0.01 * bobScale,
      -0.26 - Math.sin(this.bobPhase) * 0.012 * bobScale,
      -0.42,
    );
  }

  private emitHud(): void {
    const alive = this.creatures.filter((c) => c.state !== 'dead').length;
    const keysMinimap = this.pickups
      .filter((p) => p.data.kind === 'key')
      .map((p) => ({
        x: p.data.gx,
        z: p.data.gz,
        discovered: p.discovered,
        collected: p.data.collected,
      }));

    // Reuse snapshot references safely by shallow copying explored grid
    const exploredCopy = this.explored.map((row) => row.slice());
    this.onHudUpdate({
      phase: this.phase,
      level: this.config.level,
      totalLevels: LEVEL_CONFIGS.length,
      levelName: this.config.name,
      hp: this.hp,
      maxHp: MAX_HP,
      ammo: this.ammo,
      maxAmmo: MAX_AMMO,
      medkits: this.medkits,
      maxMedkits: MAX_MEDKITS,
      flashlightOn: this.flashlightOn,
      battery: Math.round(this.battery),
      stamina: Math.round(this.stamina),
      activeSlot: this.activeSlot,
      keysCollected: this.keysCollected,
      keysTotal: this.keysTotal,
      exitUnlocked: this.exitUnlocked,
      creaturesAlive: alive,
      creaturesTotal: this.creatures.length,
      killsTotal: this.killsTotal,
      elapsedSeconds: this.elapsedSeconds,
      levelElapsedSeconds: this.levelElapsedSeconds,
      pointerLocked: this.pointerLocked,
      muted: this.audio.isMuted(),
      showMinimap: this.showMinimap,
      damageFlash: this.damageFlash,
      healFlash: this.healFlash,
      noiseWarning: this.noiseWarning,
      hitMarker: this.hitMarker,
      toastText: this.toastText,
      toastKind: this.toastKind,
      toastId: this.toastId,
      bestLevel: this.saveRecord.bestLevel,
      bestVictoryTime: this.saveRecord.bestVictoryTime,
      minimap: {
        size: this.maze.size,
        walls: this.maze.grid,
        explored: exploredCopy,
        playerX: this.playerX / CELL_SIZE,
        playerZ: this.playerZ / CELL_SIZE,
        playerYaw: this.playerYaw,
        exitX: this.maze.exit.x,
        exitZ: this.maze.exit.z,
        exitUnlocked: this.exitUnlocked,
        exitDiscovered: this.exitDiscovered,
        keys: keysMinimap,
        alertPulse: this.noiseWarning,
      },
    });
  }

  // --- Render Loop with software WebGL pacing ---

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) * 0.001;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (!this.contextLost) {
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
    }

    // Avoid unused module-scope vector lint errors while reusing helpers
    void _vec3A;
    void _vec3B;

    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.exitPointerLockSafe();

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.onMouseDown);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.clearLevelGroup();
    this.shotgunRig.dispose();
    this.flashlightRig.dispose();
    this.textures.dispose();
    this.particleGeo.dispose();
    if (this.dustPoints) {
      this.dustPoints.geometry.dispose();
      (this.dustPoints.material as THREE.Material).dispose();
    }
    this.audio.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
