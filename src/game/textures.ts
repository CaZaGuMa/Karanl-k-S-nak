import * as THREE from 'three';

export interface BunkerTextureSet {
  wallMap: THREE.CanvasTexture;
  wallStripeMap: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
  wallRoughness: THREE.CanvasTexture;
  floorMap: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  ceilingMap: THREE.CanvasTexture;
  doorMap: THREE.CanvasTexture;
  doorBump: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function drawConcreteWall(
  size: number,
  withHazardStripe: boolean,
  seed: number,
): { albedo: HTMLCanvasElement; bump: HTMLCanvasElement; rough: HTMLCanvasElement } {
  const rand = seededRand(seed);
  const [albedo, aCtx] = makeCanvas(size);
  const [bump, bCtx] = makeCanvas(size);
  const [rough, rCtx] = makeCanvas(size);

  // Base damp concrete tone
  aCtx.fillStyle = '#3b4248';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#cfcfcf';
  rCtx.fillRect(0, 0, size, size);

  // Coarse mottled concrete variation
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 34;
    const shade = 44 + Math.floor(rand() * 34);
    const tintB = 4 + Math.floor(rand() * 6);
    aCtx.fillStyle = `rgba(${shade}, ${shade + 2}, ${shade + tintB}, 0.14)`;
    aCtx.beginPath();
    aCtx.arc(x, y, r, 0, Math.PI * 2);
    aCtx.fill();

    const bs = 100 + Math.floor(rand() * 56);
    bCtx.fillStyle = `rgba(${bs},${bs},${bs},0.16)`;
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.7, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Horizontal concrete formwork panels
  const panelCount = 4;
  const panelH = size / panelCount;
  for (let i = 0; i < panelCount; i++) {
    const y = i * panelH;
    aCtx.fillStyle = 'rgba(12, 16, 18, 0.55)';
    aCtx.fillRect(0, y, size, 3);
    aCtx.fillStyle = 'rgba(98, 108, 114, 0.22)';
    aCtx.fillRect(0, y + 3, size, 2);

    bCtx.fillStyle = '#303030';
    bCtx.fillRect(0, y, size, 4);

    // Tie-rod holes per panel
    for (let hx = 0; hx < 4; hx++) {
      const px = (hx + 0.5) * (size / 4);
      const py = y + panelH * 0.5;
      aCtx.fillStyle = 'rgba(16, 20, 22, 0.75)';
      aCtx.beginPath();
      aCtx.arc(px, py, 5, 0, Math.PI * 2);
      aCtx.fill();
      bCtx.fillStyle = '#181818';
      bCtx.beginPath();
      bCtx.arc(px, py, 6, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  // Vertical seam & rust streaks
  for (let vx = 0; vx < 2; vx++) {
    const x = vx * (size / 2);
    aCtx.fillStyle = 'rgba(12, 15, 18, 0.48)';
    aCtx.fillRect(x, 0, 3, size);
    bCtx.fillStyle = '#353535';
    bCtx.fillRect(x, 0, 4, size);
  }

  // Rust & moisture drips from top edge
  for (let i = 0; i < 24; i++) {
    const x = rand() * size;
    const h = 40 + rand() * (size * 0.55);
    const w = 3 + rand() * 9;
    const grad = aCtx.createLinearGradient(x, 0, x, h);
    grad.addColorStop(0, 'rgba(66, 38, 22, 0.34)');
    grad.addColorStop(1, 'rgba(66, 38, 22, 0)');
    aCtx.fillStyle = grad;
    aCtx.fillRect(x, 0, w, h);

    // Slightly smoother damp streak
    const rGrad = rCtx.createLinearGradient(x, 0, x, h);
    rGrad.addColorStop(0, 'rgba(115, 115, 115, 0.45)');
    rGrad.addColorStop(1, 'rgba(115, 115, 115, 0)');
    rCtx.fillStyle = rGrad;
    rCtx.fillRect(x, 0, w, h);
  }

  // Bottom grime & dark baseboard
  const bottomGrad = aCtx.createLinearGradient(0, size * 0.68, 0, size);
  bottomGrad.addColorStop(0, 'rgba(16, 19, 21, 0)');
  bottomGrad.addColorStop(1, 'rgba(12, 14, 16, 0.85)');
  aCtx.fillStyle = bottomGrad;
  aCtx.fillRect(0, size * 0.68, size, size * 0.32);

  // Subtle painted bunker band / hazard stripe variant
  if (withHazardStripe) {
    const bandY = size * 0.72;
    const bandH = size * 0.085;
    aCtx.save();
    aCtx.beginPath();
    aCtx.rect(0, bandY, size, bandH);
    aCtx.clip();

    aCtx.fillStyle = '#8b6a2c';
    aCtx.fillRect(0, bandY, size, bandH);
    aCtx.fillStyle = '#181a1c';
    for (let sx = -bandH; sx < size + bandH; sx += 44) {
      aCtx.beginPath();
      aCtx.moveTo(sx, bandY + bandH);
      aCtx.lineTo(sx + 22, bandY + bandH);
      aCtx.lineTo(sx + 44, bandY);
      aCtx.lineTo(sx + 22, bandY);
      aCtx.closePath();
      aCtx.fill();
    }
    aCtx.restore();

    // Weathering scuffs over the hazard band
    for (let i = 0; i < 60; i++) {
      const x = rand() * size;
      const y = bandY + rand() * bandH;
      aCtx.fillStyle = 'rgba(42, 46, 50, 0.45)';
      aCtx.fillRect(x, y, 4 + rand() * 14, 2 + rand() * 6);
    }

    rCtx.fillStyle = 'rgba(145, 145, 145, 0.5)';
    rCtx.fillRect(0, bandY, size, bandH);
  }

  // Fine mineral grain
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const bright = rand() > 0.5 ? 220 : 12;
    aCtx.fillStyle = `rgba(${bright},${bright},${bright},0.06)`;
    aCtx.fillRect(x, y, 2, 2);
  }

  return { albedo, bump, rough };
}

function drawFloor(size: number, seed: number): {
  albedo: HTMLCanvasElement;
  rough: HTMLCanvasElement;
} {
  const rand = seededRand(seed);
  const [albedo, aCtx] = makeCanvas(size);
  const [rough, rCtx] = makeCanvas(size);

  aCtx.fillStyle = '#24292e';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c4c4c4';
  rCtx.fillRect(0, 0, size, size);

  // Tile expansion grid (2x2 concrete slabs per cell)
  const tile = size / 2;
  for (let ty = 0; ty < 2; ty++) {
    for (let tx = 0; tx < 2; tx++) {
      const base = 32 + Math.floor(rand() * 10);
      aCtx.fillStyle = `rgb(${base}, ${base + 4}, ${base + 8})`;
      aCtx.fillRect(tx * tile + 2, ty * tile + 2, tile - 4, tile - 4);
    }
  }

  // Scuffs & dust speckles
  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 3 + rand() * 18;
    const s = 26 + Math.floor(rand() * 34);
    aCtx.fillStyle = `rgba(${s},${s + 2},${s + 4},0.16)`;
    aCtx.beginPath();
    aCtx.arc(x, y, r, 0, Math.PI * 2);
    aCtx.fill();
  }

  // Damp glossy puddle patches (lower roughness catches flashlight glare)
  for (let i = 0; i < 5; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const pr = 30 + rand() * 55;
    const grad = rCtx.createRadialGradient(px, py, 4, px, py, pr);
    grad.addColorStop(0, 'rgba(52, 52, 52, 0.9)');
    grad.addColorStop(0.65, 'rgba(110, 110, 110, 0.45)');
    grad.addColorStop(1, 'rgba(196, 196, 196, 0)');
    rCtx.fillStyle = grad;
    rCtx.beginPath();
    rCtx.arc(px, py, pr, 0, Math.PI * 2);
    rCtx.fill();

    const aGrad = aCtx.createRadialGradient(px, py, 4, px, py, pr);
    aGrad.addColorStop(0, 'rgba(12, 16, 20, 0.42)');
    aGrad.addColorStop(1, 'rgba(12, 16, 20, 0)');
    aCtx.fillStyle = aGrad;
    aCtx.beginPath();
    aCtx.arc(px, py, pr, 0, Math.PI * 2);
    aCtx.fill();
  }

  // Expansion joint lines
  aCtx.strokeStyle = '#0e1114';
  aCtx.lineWidth = 4;
  aCtx.strokeRect(0, 0, size, size);
  aCtx.beginPath();
  aCtx.moveTo(tile, 0);
  aCtx.lineTo(tile, size);
  aCtx.moveTo(0, tile);
  aCtx.lineTo(size, tile);
  aCtx.stroke();

  return { albedo, rough };
}

function drawCeiling(size: number, seed: number): HTMLCanvasElement {
  const rand = seededRand(seed);
  const [albedo, ctx] = makeCanvas(size);

  ctx.fillStyle = '#1b2024';
  ctx.fillRect(0, 0, size, size);

  // Ribbed industrial steel decking
  for (let y = 0; y < size; y += 32) {
    ctx.fillStyle = '#242a2f';
    ctx.fillRect(0, y, size, 16);
    ctx.fillStyle = '#121619';
    ctx.fillRect(0, y + 16, size, 4);
  }

  // Crossbeam frame
  ctx.fillStyle = '#161b1f';
  ctx.fillRect(0, 0, 18, size);
  ctx.fillRect(size - 18, 0, 18, size);
  ctx.fillRect(0, 0, size, 18);
  ctx.fillRect(0, size - 18, size, 18);

  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = `rgba(10,12,14,${(rand() * 0.18).toFixed(2)})`;
    ctx.fillRect(rand() * size, rand() * size, 6 + rand() * 14, 6 + rand() * 14);
  }

  return albedo;
}

function drawBlastDoor(size: number): {
  albedo: HTMLCanvasElement;
  bump: HTMLCanvasElement;
} {
  const rand = seededRand(909);
  const [albedo, aCtx] = makeCanvas(size);
  const [bump, bCtx] = makeCanvas(size);

  aCtx.fillStyle = '#313940';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Heavy recessed armored plate
  aCtx.strokeStyle = '#181c20';
  aCtx.lineWidth = 14;
  aCtx.strokeRect(20, 20, size - 40, size - 40);
  bCtx.strokeStyle = '#383838';
  bCtx.lineWidth = 14;
  bCtx.strokeRect(20, 20, size - 40, size - 40);

  // Brushed horizontal metal scratches
  for (let i = 0; i < 240; i++) {
    const y = rand() * size;
    const x = rand() * size;
    const w = 18 + rand() * 90;
    aCtx.fillStyle = rand() > 0.5 ? 'rgba(130,145,155,0.08)' : 'rgba(20,24,28,0.12)';
    aCtx.fillRect(x, y, w, 2);
  }

  // Diagonal hazard stripe near bottom
  aCtx.save();
  aCtx.beginPath();
  aCtx.rect(28, size * 0.78, size - 56, size * 0.11);
  aCtx.clip();
  aCtx.fillStyle = '#9a6d28';
  aCtx.fillRect(28, size * 0.78, size - 56, size * 0.11);
  aCtx.fillStyle = '#15181a';
  for (let x = 0; x < size + 80; x += 48) {
    aCtx.beginPath();
    aCtx.moveTo(x, size * 0.89);
    aCtx.lineTo(x + 24, size * 0.89);
    aCtx.lineTo(x + 56, size * 0.78);
    aCtx.lineTo(x + 32, size * 0.78);
    aCtx.closePath();
    aCtx.fill();
  }
  aCtx.restore();

  // Rivets around frame
  for (let i = 0; i < 9; i++) {
    const p = 36 + i * ((size - 72) / 8);
    const drawRivet = (rx: number, ry: number) => {
      aCtx.fillStyle = '#4e5962';
      aCtx.beginPath();
      aCtx.arc(rx, ry, 5, 0, Math.PI * 2);
      aCtx.fill();
      bCtx.fillStyle = '#d4d4d4';
      bCtx.beginPath();
      bCtx.arc(rx, ry, 6, 0, Math.PI * 2);
      bCtx.fill();
    };
    drawRivet(p, 36);
    drawRivet(p, size - 36);
    drawRivet(36, p);
    drawRivet(size - 36, p);
  }

  // Subtle rusted patches
  for (let i = 0; i < 18; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 32;
    const grad = aCtx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, 'rgba(92, 46, 26, 0.42)');
    grad.addColorStop(1, 'rgba(92, 46, 26, 0)');
    aCtx.fillStyle = grad;
    aCtx.beginPath();
    aCtx.arc(x, y, r, 0, Math.PI * 2);
    aCtx.fill();
  }

  return { albedo, bump };
}

export function createBunkerTextures(maxAnisotropy: number): BunkerTextureSet {
  const plain = drawConcreteWall(512, false, 101);
  const striped = drawConcreteWall(512, true, 202);
  const floor = drawFloor(512, 303);
  const ceiling = drawCeiling(512, 404);
  const door = drawBlastDoor(512);

  const wallMap = configureTexture(plain.albedo, true, maxAnisotropy);
  const wallStripeMap = configureTexture(striped.albedo, true, maxAnisotropy);
  const wallBump = configureTexture(plain.bump, false, maxAnisotropy);
  const wallRoughness = configureTexture(plain.rough, false, maxAnisotropy);
  const floorMap = configureTexture(floor.albedo, true, maxAnisotropy);
  const floorRoughness = configureTexture(floor.rough, false, maxAnisotropy);
  const ceilingMap = configureTexture(ceiling, true, maxAnisotropy);
  const doorMap = configureTexture(door.albedo, true, maxAnisotropy);
  const doorBump = configureTexture(door.bump, false, maxAnisotropy);

  const all = [
    wallMap,
    wallStripeMap,
    wallBump,
    wallRoughness,
    floorMap,
    floorRoughness,
    ceilingMap,
    doorMap,
    doorBump,
  ];

  return {
    wallMap,
    wallStripeMap,
    wallBump,
    wallRoughness,
    floorMap,
    floorRoughness,
    ceilingMap,
    doorMap,
    doorBump,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
