import * as THREE from 'three';
import { CELL_SIZE, WALL_HEIGHT, type PickupKind } from './types';
import type { BunkerTextureSet } from './textures';

export interface ShotgunRig {
  root: THREE.Group;
  pump: THREE.Group;
  muzzleFlash: THREE.Group;
  muzzleLight: THREE.PointLight;
  shells: THREE.Mesh[];
  dispose: () => void;
}

export interface FlashlightRig {
  root: THREE.Group;
  lensMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export interface CreatureRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  eyeMat: THREE.MeshStandardMaterial;
  skinMat: THREE.MeshStandardMaterial;
  hitMeshes: THREE.Mesh[];
  shadowMesh: THREE.Mesh;
}

export interface BlastDoorRig {
  root: THREE.Group;
  leftLeaf: THREE.Mesh;
  rightLeaf: THREE.Mesh;
  beaconMat: THREE.MeshStandardMaterial;
  beaconLight: THREE.PointLight;
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function createShotgunRig(): ShotgunRig {
  const root = new THREE.Group();
  const gunmetal = new THREE.MeshStandardMaterial({
    color: 0x2a3036,
    metalness: 0.88,
    roughness: 0.34,
  });
  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x1a1e22,
    metalness: 0.9,
    roughness: 0.42,
  });
  const walnut = new THREE.MeshStandardMaterial({
    color: 0x4f321e,
    metalness: 0.08,
    roughness: 0.72,
  });
  const brass = new THREE.MeshStandardMaterial({
    color: 0xc99c45,
    metalness: 0.92,
    roughness: 0.24,
  });
  const shellRed = new THREE.MeshStandardMaterial({
    color: 0x9e2420,
    metalness: 0.12,
    roughness: 0.52,
  });

  // 1. Receiver body
  const receiver = new THREE.Mesh(
    new THREE.BoxGeometry(0.085, 0.105, 0.32),
    gunmetal,
  );
  receiver.position.set(0, 0, 0.04);
  root.add(receiver);

  // 2. Heavy top barrel
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.026, 0.62, 12),
    darkSteel,
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.032, -0.34);
  root.add(barrel);

  // 3. Under-barrel magazine tube
  const magTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.019, 0.019, 0.52, 10),
    gunmetal,
  );
  magTube.rotation.x = Math.PI / 2;
  magTube.position.set(0, -0.022, -0.29);
  root.add(magTube);

  // 4. Barrel clamp collar
  const clamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.056, 0.095, 0.035),
    darkSteel,
  );
  clamp.position.set(0, 0.005, -0.52);
  root.add(clamp);

  // 5. Brass front bead sight
  const sight = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), brass);
  sight.position.set(0, 0.062, -0.62);
  root.add(sight);

  // 6. Pump forend (animated slide)
  const pump = new THREE.Group();
  pump.position.set(0, -0.025, -0.31);
  const forend = new THREE.Mesh(
    new THREE.BoxGeometry(0.072, 0.068, 0.2),
    walnut,
  );
  pump.add(forend);
  for (let i = -2; i <= 2; i++) {
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(0.076, 0.072, 0.012),
      darkSteel,
    );
    rib.position.z = i * 0.032;
    pump.add(rib);
  }
  root.add(pump);

  // 7. Rear stock neck & pistol grip
  const stock = new THREE.Mesh(
    new THREE.BoxGeometry(0.068, 0.092, 0.28),
    walnut,
  );
  stock.position.set(0, -0.058, 0.28);
  stock.rotation.x = -0.26;
  root.add(stock);

  // 8. Trigger guard
  const guard = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.038, 0.09),
    darkSteel,
  );
  guard.position.set(0, -0.065, 0.09);
  root.add(guard);

  // 9. Side saddle showing up to 6 remaining red shells
  const shells: THREE.Mesh[] = [];
  const saddle = new THREE.Mesh(
    new THREE.BoxGeometry(0.016, 0.055, 0.19),
    darkSteel,
  );
  saddle.position.set(-0.048, 0.0, 0.02);
  root.add(saddle);

  for (let i = 0; i < 6; i++) {
    const shellGroup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.01, 0.052, 8),
      shellRed,
    );
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0105, 0.0105, 0.016, 8),
      brass,
    );
    cap.position.y = -0.022;
    shellGroup.add(cap);
    shellGroup.position.set(-0.058, 0.008, 0.09 - i * 0.03);
    shells.push(shellGroup);
    root.add(shellGroup);
  }

  // 10. Muzzle flash burst
  const muzzleFlash = new THREE.Group();
  muzzleFlash.position.set(0, 0.032, -0.69);
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd27a,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const flashCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 8),
    flashMat,
  );
  flashCore.scale.set(1.1, 1.1, 1.8);
  muzzleFlash.add(flashCore);

  const starMat = new THREE.MeshBasicMaterial({
    color: 0xff8c2b,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (let i = 0; i < 3; i++) {
    const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.14), starMat);
    fin.rotation.z = (i * Math.PI) / 3;
    muzzleFlash.add(fin);
  }
  muzzleFlash.visible = false;
  root.add(muzzleFlash);

  const muzzleLight = new THREE.PointLight(0xffb55a, 0, 14, 2);
  muzzleLight.position.set(0, 0.05, -0.78);
  root.add(muzzleLight);

  return {
    root,
    pump,
    muzzleFlash,
    muzzleLight,
    shells,
    dispose: () => {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
    },
  };
}

export function createFlashlightRig(): FlashlightRig {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x20252a,
    metalness: 0.82,
    roughness: 0.36,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x15181b,
    metalness: 0.15,
    roughness: 0.85,
  });
  const brassRingMat = new THREE.MeshStandardMaterial({
    color: 0xc89a40,
    metalness: 0.9,
    roughness: 0.25,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c8,
    emissive: 0xffd280,
    emissiveIntensity: 2.2,
    roughness: 0.12,
    metalness: 0.05,
  });

  // Main barrel
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.024, 0.24, 12),
    bodyMat,
  );
  barrel.rotation.x = Math.PI / 2;
  root.add(barrel);

  // Knurled rubber grip collar
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.1, 12),
    gripMat,
  );
  grip.rotation.x = Math.PI / 2;
  grip.position.z = 0.03;
  root.add(grip);

  // Flared bezel head
  const head = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.027, 0.075, 14),
    bodyMat,
  );
  head.rotation.x = Math.PI / 2;
  head.position.z = -0.14;
  root.add(head);

  // Brass accent ring
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.039, 0.004, 8, 16),
    brassRingMat,
  );
  ring.position.z = -0.17;
  root.add(ring);

  // Glowing lens disc
  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(0.036, 14),
    lensMat,
  );
  lens.position.z = -0.179;
  lens.rotation.y = Math.PI;
  root.add(lens);

  // Side switch button
  const btn = new THREE.Mesh(
    new THREE.BoxGeometry(0.016, 0.012, 0.03),
    brassRingMat,
  );
  btn.position.set(0, 0.028, -0.06);
  root.add(btn);

  return {
    root,
    lensMat,
    dispose: () => {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
    },
  };
}

let cachedContactTex: THREE.CanvasTexture | null = null;

export function createCreatureRig(scale = 1.0): CreatureRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.0;
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x3b3532,
    roughness: 0.86,
    metalness: 0.08,
  });
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0x9b907f,
    roughness: 0.54,
    metalness: 0.1,
  });
  const clawMat = new THREE.MeshStandardMaterial({
    color: 0x1c1716,
    roughness: 0.34,
    metalness: 0.35,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffd185,
    emissive: 0xff5a28,
    emissiveIntensity: 3.0,
    roughness: 0.2,
  });

  const hitMeshes: THREE.Mesh[] = [];
  const register = (mesh: THREE.Mesh) => {
    hitMeshes.push(mesh);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // Ground contact shadow plane
  if (!cachedContactTex) {
    cachedContactTex = makeContactShadowTexture();
  }
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.5),
    new THREE.MeshBasicMaterial({
      map: cachedContactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    }),
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.02;
  root.add(shadowMesh);

  // Pelvis
  const pelvis = register(
    new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.32), skinMat),
  );
  pelvis.position.set(0, 0.92, 0);
  body.add(pelvis);

  // Hunched torso & ribcage
  const torso = register(
    new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.21, 0.78, 8), skinMat),
  );
  torso.position.set(0, 1.42, 0.08);
  torso.rotation.x = 0.24;
  body.add(torso);

  // Broad hunched shoulders
  const shoulders = register(
    new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.3, 0.42), skinMat),
  );
  shoulders.position.set(0, 1.72, 0.14);
  shoulders.rotation.x = 0.18;
  body.add(shoulders);

  // Back spine ridges (accent osteoderms)
  for (let i = 0; i < 4; i++) {
    const spike = new THREE.Mesh(
      new THREE.ConeGeometry(0.065, 0.22 - i * 0.02, 5),
      boneMat,
    );
    spike.position.set(0, 1.78 - i * 0.2, -0.11 - i * 0.025);
    spike.rotation.x = -1.2;
    body.add(spike);
  }

  // Head pivot
  const head = new THREE.Group();
  head.position.set(0, 1.94, 0.28);
  body.add(head);

  const cranium = register(
    new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.42), boneMat),
  );
  cranium.position.set(0, 0.08, 0.04);
  head.add(cranium);

  const jaw = register(
    new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.28), skinMat),
  );
  jaw.position.set(0, -0.1, 0.12);
  head.add(jaw);

  // Curved horns for unmistakable dark-corridor silhouette
  [-1, 1].forEach((side) => {
    const horn = new THREE.Mesh(
      new THREE.ConeGeometry(0.045, 0.26, 6),
      clawMat,
    );
    horn.position.set(side * 0.15, 0.26, -0.05);
    horn.rotation.z = side * -0.45;
    horn.rotation.x = -0.35;
    head.add(horn);

    // Glowing recessed eyes
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), eyeMat);
    eye.position.set(side * 0.09, 0.08, 0.25);
    head.add(eye);
  });

  // Articulated arms with long claws
  const buildArm = (side: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.48, 1.7, 0.12);

    const upper = register(
      new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.62, 7), skinMat),
    );
    upper.position.set(0, -0.28, 0.04);
    upper.rotation.x = -0.18;
    pivot.add(upper);

    const fore = register(
      new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.66, 7), skinMat),
    );
    fore.position.set(0, -0.74, 0.2);
    fore.rotation.x = -0.42;
    pivot.add(fore);

    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(
        new THREE.ConeGeometry(0.022, 0.26, 5),
        clawMat,
      );
      claw.position.set(c * 0.036, -1.08, 0.34);
      claw.rotation.x = Math.PI * 0.85;
      pivot.add(claw);
    }

    return pivot;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  body.add(leftArm);
  body.add(rightArm);

  // Articulated legs anchored so feet sit flush at y = 0
  const buildLeg = (side: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.18, 0.86, 0);

    const thigh = register(
      new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.095, 0.46, 7), skinMat),
    );
    thigh.position.set(0, -0.22, 0.03);
    pivot.add(thigh);

    const shin = register(
      new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.46, 7), skinMat),
    );
    shin.position.set(0, -0.64, -0.02);
    pivot.add(shin);

    const foot = register(
      new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.28), clawMat),
    );
    foot.position.set(0, -0.82, 0.06);
    pivot.add(foot);

    return pivot;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  body.add(leftLeg);
  body.add(rightLeg);

  root.scale.setScalar(scale);

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    eyeMat,
    skinMat,
    hitMeshes,
    shadowMesh,
  };
}

export function createBlastDoor(textures: BunkerTextureSet): BlastDoorRig {
  const root = new THREE.Group();

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x262c32,
    metalness: 0.78,
    roughness: 0.48,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    map: textures.doorMap,
    bumpMap: textures.doorBump,
    bumpScale: 0.08,
    metalness: 0.72,
    roughness: 0.44,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xd9483b,
    emissive: 0xd9483b,
    emissiveIntensity: 3.2,
    roughness: 0.2,
  });

  const doorW = CELL_SIZE * 0.74;
  const doorH = WALL_HEIGHT * 0.84;

  // Frame posts
  [-1, 1].forEach((side) => {
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, doorH + 0.35, 0.45),
      frameMat,
    );
    post.position.set(side * (doorW / 2 + 0.14), (doorH + 0.35) / 2, 0.12);
    root.add(post);
  });

  const lintel = new THREE.Mesh(
    new THREE.BoxGeometry(doorW + 0.64, 0.42, 0.5),
    frameMat,
  );
  lintel.position.set(0, doorH + 0.22, 0.12);
  root.add(lintel);

  // Sliding heavy leaves
  const leafW = doorW / 2;
  const leftLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(leafW, doorH, 0.22),
    doorMat,
  );
  leftLeaf.position.set(-leafW / 2, doorH / 2, 0.08);
  root.add(leftLeaf);

  const rightLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(leafW, doorH, 0.22),
    doorMat,
  );
  rightLeaf.position.set(leafW / 2, doorH / 2, 0.08);
  root.add(rightLeaf);

  // Overhead exit status beacon
  const beaconHousing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.16, 0.12, 12),
    frameMat,
  );
  beaconHousing.rotation.x = Math.PI / 2;
  beaconHousing.position.set(0, doorH + 0.26, 0.4);
  root.add(beaconHousing);

  const beaconBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 12, 10),
    beaconMat,
  );
  beaconBulb.position.set(0, doorH + 0.26, 0.44);
  root.add(beaconBulb);

  const beaconLight = new THREE.PointLight(0xd9483b, 6.5, 11, 1.8);
  beaconLight.position.set(0, doorH + 0.18, 0.9);
  root.add(beaconLight);

  return { root, leftLeaf, rightLeaf, beaconMat, beaconLight };
}

export function createPickupMesh(kind: PickupKind): {
  group: THREE.Group;
  light: THREE.PointLight;
} {
  const group = new THREE.Group();

  if (kind === 'key') {
    const brass = new THREE.MeshStandardMaterial({
      color: 0xe6b95c,
      emissive: 0x735213,
      emissiveIntensity: 0.7,
      metalness: 0.92,
      roughness: 0.22,
    });
    const bow = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.042, 10, 18),
      brass,
    );
    bow.position.set(-0.18, 0, 0);
    group.add(bow);

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.46, 10),
      brass,
    );
    shaft.rotation.z = Math.PI / 2;
    shaft.position.set(0.12, 0, 0);
    group.add(shaft);

    const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.13, 0.04), brass);
    tooth1.position.set(0.24, -0.07, 0);
    group.add(tooth1);

    const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.04), brass);
    tooth2.position.set(0.32, -0.05, 0);
    group.add(tooth2);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.015, 8, 24),
      new THREE.MeshBasicMaterial({
        color: 0xe6b95c,
        transparent: true,
        opacity: 0.55,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.35;
    group.add(ring);

    const light = new THREE.PointLight(0xe6b95c, 4.2, 6.5, 2);
    light.position.y = 0.15;
    group.add(light);
    return { group, light };
  }

  if (kind === 'ammo') {
    const crateMat = new THREE.MeshStandardMaterial({
      color: 0x3f4c36,
      metalness: 0.35,
      roughness: 0.65,
    });
    const redShell = new THREE.MeshStandardMaterial({
      color: 0xc9352b,
      roughness: 0.45,
      metalness: 0.1,
    });
    const brassCap = new THREE.MeshStandardMaterial({
      color: 0xd9ab4f,
      metalness: 0.9,
      roughness: 0.25,
    });

    const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.32), crateMat);
    group.add(box);

    for (let i = -1; i <= 1; i++) {
      const sh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 0.18, 8),
        redShell,
      );
      sh.position.set(i * 0.11, 0.16, 0);
      group.add(sh);
      const cp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.042, 0.05, 8),
        brassCap,
      );
      cp.position.set(i * 0.11, 0.08, 0);
      group.add(cp);
    }

    const light = new THREE.PointLight(0xd9733b, 3.0, 5.2, 2);
    light.position.y = 0.32;
    group.add(light);
    return { group, light };
  }

  if (kind === 'battery') {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x222629,
      metalness: 0.65,
      roughness: 0.4,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xe09f3e,
      emissive: 0x6e4711,
      emissiveIntensity: 0.65,
      metalness: 0.78,
      roughness: 0.28,
    });

    const cell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.38, 12),
      bodyMat,
    );
    group.add(cell);

    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.144, 0.144, 0.12, 12),
      capMat,
    );
    band.position.y = 0.09;
    group.add(band);

    const tip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.07, 10),
      capMat,
    );
    tip.position.y = 0.22;
    group.add(tip);

    const light = new THREE.PointLight(0xe09f3e, 3.0, 5.0, 2);
    light.position.y = 0.25;
    group.add(light);
    return { group, light };
  }

  // medkit
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xd8dddf,
    metalness: 0.2,
    roughness: 0.45,
  });
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xc9352b,
    emissive: 0x5c110d,
    emissiveIntensity: 0.6,
    metalness: 0.1,
    roughness: 0.38,
  });
  const caseMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.32, 0.16),
    whiteMat,
  );
  group.add(caseMesh);

  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.06, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x262c30, metalness: 0.6, roughness: 0.5 }),
  );
  handle.position.y = 0.19;
  group.add(handle);

  // Cross emblem on both front and back faces
  [-0.085, 0.085].forEach((zOff) => {
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.02), redMat);
    vBar.position.z = zOff;
    group.add(vBar);
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.02), redMat);
    hBar.position.z = zOff;
    group.add(hBar);
  });

  const light = new THREE.PointLight(0x52c484, 3.0, 5.0, 2);
  light.position.y = 0.25;
  group.add(light);
  return { group, light };
}

export function createEmergencyLamp(): {
  group: THREE.Group;
  bulbMat: THREE.MeshStandardMaterial;
  light: THREE.PointLight;
} {
  const group = new THREE.Group();
  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x262c32,
    metalness: 0.78,
    roughness: 0.48,
  });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffd08a,
    emissive: 0xe09536,
    emissiveIntensity: 2.2,
    roughness: 0.18,
  });

  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.64, 0.08, 0.24),
    housingMat,
  );
  base.position.y = WALL_HEIGHT - 0.05;
  group.add(base);

  const bulb = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.09, 0.13),
    bulbMat,
  );
  bulb.position.y = WALL_HEIGHT - 0.13;
  group.add(bulb);

  const light = new THREE.PointLight(0xe5a24a, 6.8, 12.5, 1.85);
  light.position.y = WALL_HEIGHT - 0.55;
  group.add(light);

  return { group, bulbMat, light };
}
