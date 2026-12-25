import type { CreatureSpawn, GridCoord, LevelConfig, PickupSpawn } from './types';

export interface GeneratedMaze {
  size: number;
  /** 1 = solid bunker wall, 0 = walkable corridor */
  grid: number[][];
  spawn: GridCoord;
  exit: GridCoord;
  /** Facing direction for the exit blast door: inward corridor offset */
  exitNormal: GridCoord;
  pickups: PickupSpawn[];
  creatures: CreatureSpawn[];
  lamps: GridCoord[];
}

const DIRS: GridCoord[] = [
  { x: 0, z: -1 },
  { x: 1, z: 0 },
  { x: 0, z: 1 },
  { x: -1, z: 0 },
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function manhattan(a: GridCoord, b: GridCoord): number {
  return Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
}

export function computeDistancesBFS(
  grid: number[][],
  start: GridCoord,
): number[][] {
  const size = grid.length;
  const dist = Array.from({ length: size }, () => Array(size).fill(-1));
  const queue: GridCoord[] = [start];
  dist[start.z][start.x] = 0;

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const curDist = dist[cur.z][cur.x];
    for (const d of DIRS) {
      const nx = cur.x + d.x;
      const nz = cur.z + d.z;
      if (
        nx >= 0 &&
        nx < size &&
        nz >= 0 &&
        nz < size &&
        grid[nz][nx] === 0 &&
        dist[nz][nx] === -1
      ) {
        dist[nz][nx] = curDist + 1;
        queue.push({ x: nx, z: nz });
      }
    }
  }
  return dist;
}

export function findNextStepBFS(
  grid: number[][],
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
): GridCoord | null {
  const size = grid.length;
  if (
    fromX < 0 ||
    fromX >= size ||
    fromZ < 0 ||
    fromZ >= size ||
    toX < 0 ||
    toX >= size ||
    toZ < 0 ||
    toZ >= size
  ) {
    return null;
  }
  if (fromX === toX && fromZ === toZ) {
    return { x: fromX, z: fromZ };
  }
  if (grid[toZ][toX] !== 0) {
    return null;
  }

  const visited = Array.from({ length: size }, () => Array(size).fill(false));
  const parentX = Array.from({ length: size }, () => Array(size).fill(-1));
  const parentZ = Array.from({ length: size }, () => Array(size).fill(-1));

  const qx: number[] = [fromX];
  const qz: number[] = [fromZ];
  visited[fromZ][fromX] = true;

  let head = 0;
  let found = false;
  while (head < qx.length) {
    const cx = qx[head];
    const cz = qz[head];
    head++;

    if (cx === toX && cz === toZ) {
      found = true;
      break;
    }

    for (const d of DIRS) {
      const nx = cx + d.x;
      const nz = cz + d.z;
      if (
        nx >= 0 &&
        nx < size &&
        nz >= 0 &&
        nz < size &&
        !visited[nz][nx] &&
        grid[nz][nx] === 0
      ) {
        visited[nz][nx] = true;
        parentX[nz][nx] = cx;
        parentZ[nz][nx] = cz;
        qx.push(nx);
        qz.push(nz);
      }
    }
  }

  if (!found) {
    return null;
  }

  let sx = toX;
  let sz = toZ;
  while (parentX[sz][sx] !== fromX || parentZ[sz][sx] !== fromZ) {
    const px = parentX[sz][sx];
    const pz = parentZ[sz][sx];
    if (px === -1 || pz === -1) break;
    sx = px;
    sz = pz;
  }
  return { x: sx, z: sz };
}

/**
 * Checks clear line of sight between two world grid coordinates (in cell units,
 * e.g. 1.5 = center of cell 1).
 */
export function hasGridLineOfSight(
  grid: number[][],
  ax: number,
  az: number,
  bx: number,
  bz: number,
): boolean {
  const size = grid.length;
  const dx = bx - ax;
  const dz = bz - az;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05) return true;

  const steps = Math.ceil(dist * 6);
  const stepX = dx / steps;
  const stepZ = dz / steps;

  let x = ax;
  let z = az;
  for (let i = 1; i < steps; i++) {
    x += stepX;
    z += stepZ;
    const gx = Math.floor(x);
    const gz = Math.floor(z);
    if (gx < 0 || gx >= size || gz < 0 || gz >= size) {
      return false;
    }
    if (grid[gz][gx] === 1) {
      return false;
    }
  }
  return true;
}

export function generateBunkerMaze(config: LevelConfig): GeneratedMaze {
  const size = config.size;
  const grid: number[][] = Array.from({ length: size }, () =>
    Array(size).fill(1),
  );

  // Recursive backtracker starting at (1, 1)
  const spawn: GridCoord = { x: 1, z: 1 };
  const stack: GridCoord[] = [spawn];
  grid[spawn.z][spawn.x] = 0;

  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const neighbors = shuffle(DIRS).filter((d) => {
      const nx = current.x + d.x * 2;
      const nz = current.z + d.z * 2;
      return (
        nx > 0 &&
        nx < size - 1 &&
        nz > 0 &&
        nz < size - 1 &&
        grid[nz][nx] === 1
      );
    });

    if (neighbors.length === 0) {
      stack.pop();
      continue;
    }

    const chosen = neighbors[0];
    const mx = current.x + chosen.x;
    const mz = current.z + chosen.z;
    const nx = current.x + chosen.x * 2;
    const nz = current.z + chosen.z * 2;
    grid[mz][mx] = 0;
    grid[nz][nx] = 0;
    stack.push({ x: nx, z: nz });
  }

  // Braid maze: open selected interior walls to create escape loops
  for (let z = 2; z < size - 2; z++) {
    for (let x = 2; x < size - 2; x++) {
      if (grid[z][x] !== 1) continue;
      const horizontalPassage = grid[z][x - 1] === 0 && grid[z][x + 1] === 0;
      const verticalPassage = grid[z - 1][x] === 0 && grid[z + 1][x] === 0;
      const openNeighbors =
        (grid[z][x - 1] === 0 ? 1 : 0) +
        (grid[z][x + 1] === 0 ? 1 : 0) +
        (grid[z - 1][x] === 0 ? 1 : 0) +
        (grid[z + 1][x] === 0 ? 1 : 0);

      if ((horizontalPassage || verticalPassage) && openNeighbors === 2) {
        if (Math.random() < config.braidChance) {
          grid[z][x] = 0;
        }
      }
    }
  }

  // Ensure player has a clean starting junction with at least 2 exits
  const spawnOpenDirs = DIRS.filter((d) => {
    const nx = spawn.x + d.x;
    const nz = spawn.z + d.z;
    return nx > 0 && nx < size - 1 && nz > 0 && nz < size - 1 && grid[nz][nx] === 0;
  });
  if (spawnOpenDirs.length < 2) {
    if (grid[1][2] === 1 && grid[1][3] === 0) grid[1][2] = 0;
    if (grid[2][1] === 1 && grid[3][1] === 0) grid[2][1] = 0;
  }

  // Compute walkable cells and BFS distances from spawn
  const distMap = computeDistancesBFS(grid, spawn);
  const walkable: GridCoord[] = [];
  for (let z = 1; z < size - 1; z++) {
    for (let x = 1; x < size - 1; x++) {
      if (grid[z][x] === 0 && distMap[z][x] >= 0) {
        walkable.push({ x, z });
      }
    }
  }

  // Pick exit cell among farthest walkable cells, preferring one adjacent to a border wall
  const sortedByDist = [...walkable].sort(
    (a, b) => distMap[b.z][b.x] - distMap[a.z][a.x],
  );
  let exit = sortedByDist[0] ?? { x: size - 2, z: size - 2 };
  for (const candidate of sortedByDist.slice(0, 8)) {
    const nearBorder =
      candidate.x === size - 2 ||
      candidate.z === size - 2 ||
      candidate.x === 1 ||
      candidate.z === 1;
    if (nearBorder) {
      exit = candidate;
      break;
    }
  }

  // Determine which face of the exit cell has a wall for mounting the heavy blast door
  let exitNormal: GridCoord = { x: 0, z: 1 };
  for (const d of [
    { x: 1, z: 0 },
    { x: 0, z: 1 },
    { x: -1, z: 0 },
    { x: 0, z: -1 },
  ]) {
    const wx = exit.x + d.x;
    const wz = exit.z + d.z;
    if (wx < 0 || wx >= size || wz < 0 || wz >= size || grid[wz][wx] === 1) {
      exitNormal = { x: -d.x, z: -d.z };
      break;
    }
  }

  const occupied = new Set<string>();
  const keyStr = (c: GridCoord) => `${c.x},${c.z}`;
  occupied.add(keyStr(spawn));
  occupied.add(keyStr(exit));

  const pickups: PickupSpawn[] = [];

  // Place keys spread far from spawn and each other
  const keyCandidates = walkable.filter(
    (c) => !occupied.has(keyStr(c)) && distMap[c.z][c.x] >= Math.floor(size * 0.45),
  );
  const chosenKeys: GridCoord[] = [];
  for (let i = 0; i < config.keyCount; i++) {
    let best: GridCoord | null = null;
    let bestScore = -Infinity;
    for (const c of keyCandidates) {
      if (occupied.has(keyStr(c))) continue;
      const distSpawn = distMap[c.z][c.x];
      const distExit = manhattan(c, exit);
      const minKeyDist =
        chosenKeys.length === 0
          ? 6
          : Math.min(...chosenKeys.map((k) => manhattan(c, k)));
      const score = minKeyDist * 2.1 + Math.min(distSpawn, 18) * 0.6 + distExit * 0.4 + Math.random() * 1.5;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    if (best) {
      chosenKeys.push(best);
      occupied.add(keyStr(best));
      pickups.push({
        id: `key-${config.level}-${i}`,
        kind: 'key',
        gx: best.x,
        gz: best.z,
        collected: false,
      });
    }
  }

  // Place utility pickups (ammo boxes, batteries, medkits) spread around corridors
  const placeUtilities = (
    kind: PickupSpawn['kind'],
    count: number,
    minDistFromSpawn: number,
  ) => {
    const pool = shuffle(
      walkable.filter(
        (c) => !occupied.has(keyStr(c)) && distMap[c.z][c.x] >= minDistFromSpawn,
      ),
    );
    let placed = 0;
    for (const c of pool) {
      if (placed >= count) break;
      const tooCloseToSame = pickups.some(
        (p) => p.kind === kind && manhattan({ x: p.gx, z: p.gz }, c) < 4,
      );
      if (tooCloseToSame) continue;
      occupied.add(keyStr(c));
      pickups.push({
        id: `${kind}-${config.level}-${placed}`,
        kind,
        gx: c.x,
        gz: c.z,
        collected: false,
      });
      placed++;
    }
  };

  placeUtilities('ammo', config.ammoBoxes, 3);
  placeUtilities('battery', config.batteries, 3);
  placeUtilities('medkit', config.extraMedkits, 4);

  // Place creatures away from spawn (>= 6 BFS steps if possible, else >= 4)
  const creaturePool = shuffle(
    walkable.filter(
      (c) =>
        distMap[c.z][c.x] >= 6 &&
        !(c.x === exit.x && c.z === exit.z),
    ),
  );
  const fallbackPool = shuffle(
    walkable.filter((c) => distMap[c.z][c.x] >= 4),
  );
  const chosenCreatures: GridCoord[] = [];
  const candidates =
    creaturePool.length >= config.creatureCount ? creaturePool : fallbackPool;

  const creatures: CreatureSpawn[] = [];
  for (let i = 0; i < config.creatureCount; i++) {
    let pick: GridCoord | null = null;
    for (const c of candidates) {
      const farEnough = chosenCreatures.every((other) => manhattan(other, c) >= 4);
      if (farEnough && !chosenCreatures.some((o) => o.x === c.x && o.z === c.z)) {
        pick = c;
        break;
      }
    }
    if (!pick) {
      pick = candidates.find(
        (c) => !chosenCreatures.some((o) => o.x === c.x && o.z === c.z),
      ) ?? null;
    }
    if (!pick) continue;
    chosenCreatures.push(pick);

    // Build a 3-point patrol route near the creature's home cell
    const patrol: GridCoord[] = [pick];
    const nearby = shuffle(
      walkable.filter((c) => {
        const d = manhattan(c, pick!);
        return d >= 3 && d <= 7 && distMap[c.z][c.x] >= 3;
      }),
    );
    for (let p = 0; p < Math.min(2, nearby.length); p++) {
      patrol.push(nearby[p]);
    }

    creatures.push({
      id: `creature-${config.level}-${i}`,
      gx: pick.x,
      gz: pick.z,
      patrol,
    });
  }

  // Place overhead emergency bunker lamps spaced out for moody lighting
  const lamps: GridCoord[] = [spawn];
  const lampPool = shuffle(walkable);
  for (const c of lampPool) {
    if (lamps.length >= config.lampCount) break;
    if (lamps.every((l) => manhattan(l, c) >= 3.5)) {
      lamps.push(c);
    }
  }
  if (!lamps.some((l) => l.x === exit.x && l.z === exit.z)) {
    lamps.push(exit);
  }

  return {
    size,
    grid,
    spawn,
    exit,
    exitNormal,
    pickups,
    creatures,
    lamps,
  };
}
