// The illustrative district the 3D model draws: a regular street grid like Greater
// Noida's sectors, telling the same story as the 2D hero map. One unit is about 10 m.
export const COLS = 10;
export const ROWS = 8;
export const BLOCK = 14;
export const STREET = 5;
export const PITCH = BLOCK + STREET;

export type Point = readonly [number, number];

/** x of north–south street k (0…COLS). */
export const streetX = (k: number) => (k - COLS / 2) * PITCH;
/** z of east–west street m (0…ROWS). */
export const streetZ = (m: number) => (m - ROWS / 2) * PITCH;

export const START: Point = [streetX(1), streetZ(4)];
export const END: Point = [streetX(8), streetZ(4)];
export const ROUNDABOUT_RADIUS = 5.4;

/** Amber hotspot on the direct path, and the red one off to the side. */
export const CAUTION: Point = [(streetX(4) + streetX(5)) / 2, streetZ(4)];
export const CAUTION_RADIUS = 13;
export const RISK: Point = [streetX(7), streetZ(6)];
export const RISK_RADIUS = 10;

/** The report the story follows, then the two that turn it into a hotspot. */
export const REPORT: Point = [CAUTION[0] + 3.6, CAUTION[1] + 1.2];
export const FOLLOW_UPS: Point[] = [
  [CAUTION[0] - 3.8, CAUTION[1] - 1.3],
  [CAUTION[0] - 0.4, CAUTION[1] + 1.8],
];
export const RISK_PINS: Point[] = [
  [RISK[0] - 1.6, RISK[1] - 1.4],
  [RISK[0] + 1.8, RISK[1] - 1.1],
  [RISK[0] + 0.4, RISK[1] + 1.9],
];

export const DIRECT_PATH: Point[] = [START, [END[0] - (ROUNDABOUT_RADIUS + 2), END[1]]];
export const SAFE_ROUTE: Point[] = [
  START,
  [streetX(1), streetZ(3)],
  [streetX(3), streetZ(3)],
  [streetX(3), streetZ(2)],
  [streetX(6), streetZ(2)],
  [streetX(6), streetZ(3)],
  [streetX(8), streetZ(3)],
  [END[0], END[1] - (ROUNDABOUT_RADIUS + 2)],
];
export const WARD: Point[] = [
  [streetX(3), streetZ(3)],
  [streetX(6), streetZ(3)],
  [streetX(6), streetZ(6)],
  [streetX(3), streetZ(6)],
];
export const TEAM_PATH: Point[] = [
  [streetX(9), streetZ(7)],
  [streetX(5), streetZ(7)],
  [streetX(5), CAUTION[1] + 4.5],
];

const PARKS = new Set(["2,1", "4,5", "8,6", "0,6", "7,0", "5,2"]);

export type Plinth = { x: number; z: number; park: boolean };
export type Building = { x: number; z: number; w: number; d: number; h: number; tone: number };
export type Tree = { x: number; z: number; s: number };

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Deterministic city: the same blocks, parks and heights on every load. */
export function buildCity(seed = 11) {
  const random = mulberry32(seed);
  const plinths: Plinth[] = [];
  const buildings: Building[] = [];
  const trees: Tree[] = [];
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const center: Point = [(streetX(c) + streetX(c + 1)) / 2, (streetZ(r) + streetZ(r + 1)) / 2];
      const park = PARKS.has(`${c},${r}`);
      plinths.push({ x: center[0], z: center[1], park });
      if (park) {
        const count = 5 + Math.floor(random() * 4);
        for (let i = 0; i < count; i++)
          trees.push({ x: center[0] + (random() - 0.5) * 10, z: center[1] + (random() - 0.5) * 10, s: 1 + random() * 0.8 });
        continue;
      }
      // Low blocks around the story so close-ups stay open; taller towers frame the edges.
      const fromStory = distance(center, CAUTION);
      const maxHeight = fromStory < 34 ? 4.2 : fromStory > 80 ? 15 : 8.5;
      const minHeight = fromStory < 34 ? 1.4 : 2.2;
      const height = () => minHeight + random() ** 1.6 * (maxHeight - minHeight);
      if (random() < 0.2) {
        if (distance(center, END) > 16)
          buildings.push({ x: center[0], z: center[1], w: 9.5 + random() * 2, d: 9.5 + random() * 2, h: height() * 0.8, tone: random() });
        continue;
      }
      for (const [ox, oz] of [
        [-3.5, -3.5],
        [3.5, -3.5],
        [-3.5, 3.5],
        [3.5, 3.5],
      ]) {
        if (random() < 0.13) continue;
        const lot: Point = [center[0] + ox, center[1] + oz];
        if (distance(lot, END) < 12) continue;
        buildings.push({ x: lot[0], z: lot[1], w: 4.4 + random() * 1.8, d: 4.4 + random() * 1.8, h: height(), tone: random() });
      }
    }
  }
  return { plinths, buildings, trees };
}
