import { GlbMeshBuilder, type Vec3 } from './glbBuilder';

/**
 * High-precision procedural 3D glTF 2.0 (.glb) aviation & architectural models
 * calibrated in glTF Y-up metric coordinates (+X East/Right, +Y Up, +Z North/Forward).
 */

/** Sculpted commercial jetliner (Airbus A320 / B737 scale: ~37.5m length, ~35.8m wingspan) */
export function buildAircraftGlb(
  liveryAccent: [number, number, number, number] = [0.06, 0.42, 0.85, 1]
): ArrayBuffer {
  const b = new GlbMeshBuilder();
  const matHull = b.addMaterial({
    name: 'fuselage',
    baseColor: [0.92, 0.95, 0.98, 1],
    metallic: 0.25,
    roughness: 0.28,
  });
  const matBelly = b.addMaterial({
    name: 'belly',
    baseColor: [0.68, 0.74, 0.82, 1],
    metallic: 0.35,
    roughness: 0.35,
  });
  const matGlass = b.addMaterial({
    name: 'cockpit',
    baseColor: [0.04, 0.12, 0.22, 1],
    metallic: 0.85,
    roughness: 0.08,
  });
  const matAccent = b.addMaterial({
    name: 'livery',
    baseColor: liveryAccent,
    metallic: 0.3,
    roughness: 0.32,
  });
  const matEngine = b.addMaterial({
    name: 'engine',
    baseColor: [0.76, 0.82, 0.89, 1],
    metallic: 0.65,
    roughness: 0.25,
  });
  const matIntake = b.addMaterial({
    name: 'intake',
    baseColor: [0.1, 0.13, 0.17, 1],
    metallic: 0.7,
    roughness: 0.45,
  });
  const matNavCyan = b.addMaterial({
    name: 'nav',
    baseColor: [0.22, 0.78, 1.0, 1],
    metallic: 0.0,
    roughness: 0.2,
    emissive: [0.15, 0.65, 0.98],
  });

  // Streamlined pressurized fuselage along Z (-18 tail to +18.5 nose)
  b.addLoftZ(
    [
      [-18.6, 0.12, 0.12, 1.1],
      [-16.2, 0.58, 0.72, 0.95],
      [-12.5, 1.32, 1.52, 0.5],
      [-8.5, 1.88, 2.02, 0.05],
      [9.8, 1.92, 2.05, 0.0],
      [13.4, 1.72, 1.84, -0.05],
      [16.2, 1.15, 1.18, -0.18],
      [17.9, 0.55, 0.52, -0.35],
      [18.6, 0.08, 0.08, -0.4],
    ],
    18,
    matHull,
    0,
    3.6,
    0
  );

  // Subtle wing-to-body belly fairing
  b.addBox(0, 1.85, 0.8, 4.1, 1.1, 10.5, matBelly);

  // Cockpit windshield band
  b.addBox(0, 4.35, 14.5, 2.35, 0.62, 1.85, matGlass, 0, 0.24);

  // Swept tapered main wings with upturned sharklets
  for (const side of [-1, 1]) {
    const rootLe: Vec3 = [side * 1.65, 2.65, 5.2];
    const rootTe: Vec3 = [side * 1.65, 2.55, -2.4];
    const tipLe: Vec3 = [side * 17.6, 3.85, -3.1];
    const tipTe: Vec3 = [side * 17.6, 3.78, -5.2];
    const thR = 0.55;
    const thT = 0.16;

    const rLT: Vec3 = [rootLe[0], rootLe[1] + thR, rootLe[2]];
    const rTT: Vec3 = [rootTe[0], rootTe[1] + thR * 0.7, rootTe[2]];
    const tLT: Vec3 = [tipLe[0], tipLe[1] + thT, tipLe[2]];
    const tTT: Vec3 = [tipTe[0], tipTe[1] + thT * 0.7, tipTe[2]];

    if (side > 0) {
      b.addQuad(rLT, rTT, tTT, tLT, matHull); // top
      b.addQuad(rootLe, tipLe, tipTe, rootTe, matBelly); // bottom
      b.addQuad(rootLe, rLT, tLT, tipLe, matHull); // LE
      b.addQuad(rootTe, tipTe, tTT, rTT, matBelly); // TE
    } else {
      b.addQuad(rLT, tLT, tTT, rTT, matHull);
      b.addQuad(rootLe, rootTe, tipTe, tipLe, matBelly);
      b.addQuad(rootLe, tipLe, tLT, rLT, matHull);
      b.addQuad(rootTe, rTT, tTT, tipTe, matBelly);
    }

    // Sharklet wingtip fence
    b.addBox(side * 17.85, 4.75, -4.35, 0.24, 2.1, 1.85, matAccent, 0, -0.35, side * -0.18);
    // Wingtip strobe nav dot
    b.addBox(side * 17.95, 5.72, -4.8, 0.3, 0.26, 0.35, matNavCyan);

    // Under-wing twin turbofan engine nacelle + pylon
    const ex = side * 6.0;
    const ey = 1.65;
    const ez = 2.6;
    b.addBox(ex, 2.55, 2.1, 0.48, 1.35, 3.6, matBelly);
    b.addLoftZ(
      [
        [-2.0, 0.92, 0.92, 0],
        [-1.0, 1.18, 1.18, 0],
        [1.1, 1.24, 1.24, 0],
        [2.1, 1.08, 1.08, 0],
      ],
      14,
      matEngine,
      ex,
      ey,
      ez
    );
    b.addBox(ex, ey, ez + 1.88, 1.55, 1.55, 0.55, matIntake);
  }

  // Swept horizontal tailplanes
  for (const side of [-1, 1]) {
    const rLe: Vec3 = [side * 0.7, 4.4, -13.0];
    const rTe: Vec3 = [side * 0.7, 4.35, -16.8];
    const tLe: Vec3 = [side * 6.4, 4.85, -16.2];
    const tTe: Vec3 = [side * 6.4, 4.82, -17.9];
    const lift = 0.26;
    if (side > 0) {
      b.addQuad([rLe[0], rLe[1] + lift, rLe[2]], [rTe[0], rTe[1] + lift, rTe[2]], [tTe[0], tTe[1] + 0.1, tTe[2]], [tLe[0], tLe[1] + 0.1, tLe[2]], matHull);
      b.addQuad(rLe, tLe, tTe, rTe, matBelly);
    } else {
      b.addQuad([rLe[0], rLe[1] + lift, rLe[2]], [tLe[0], tLe[1] + 0.1, tLe[2]], [tTe[0], tTe[1] + 0.1, tTe[2]], [rTe[0], rTe[1] + lift, rTe[2]], matHull);
      b.addQuad(rLe, rTe, tTe, tLe, matBelly);
    }
  }

  // Tall swept vertical stabilizer fin (airline livery)
  const vThick = 0.28;
  for (const side of [-1, 1]) {
    const bF: Vec3 = [side * vThick, 4.6, -11.4];
    const bA: Vec3 = [side * vThick, 4.6, -17.8];
    const tF: Vec3 = [side * 0.11, 11.4, -15.6];
    const tA: Vec3 = [side * 0.11, 11.4, -18.8];
    if (side > 0) {
      b.addQuad(bF, bA, tA, tF, matAccent);
    } else {
      b.addQuad(bF, tF, tA, bA, matAccent);
    }
  }
  b.addBox(0, 7.9, -18.2, 0.26, 6.9, 1.4, matAccent, 0, -0.32);

  // Subtle landing gear struts & wheels so parked aircraft rest flush on concrete apron
  for (const [gx, gz] of [
    [0, 12.2],
    [-2.8, -0.8],
    [2.8, -0.8],
  ]) {
    b.addBox(gx, 0.95, gz, 0.26, 1.9, 0.26, matBelly);
    b.addBox(gx, 0.36, gz, 0.72, 0.72, 0.72, matIntake);
  }

  return b.buildGlb();
}

/**
 * Iconic sculpted gull-wing titanium T1 Terminal for Baoshan Yunrui Airport.
 * Local footprint: ~128m wide (X: landside east +X, airside west -X) × 460m long (Z: north-south runway axis).
 */
export function buildTerminalGlb(): ArrayBuffer {
  const b = new GlbMeshBuilder();

  const matTitanium = b.addMaterial({
    name: 'titanium_roof',
    baseColor: [0.80, 0.85, 0.91, 1],
    metallic: 0.72,
    roughness: 0.28,
  });
  const matTitaniumDark = b.addMaterial({
    name: 'titanium_rib',
    baseColor: [0.46, 0.54, 0.64, 1],
    metallic: 0.78,
    roughness: 0.32,
  });
  const matGlass = b.addMaterial({
    name: 'curtain_wall',
    baseColor: [0.09, 0.24, 0.38, 0.90],
    metallic: 0.82,
    roughness: 0.08,
    alphaMode: 'BLEND',
  });
  const matSkylight = b.addMaterial({
    name: 'skylight_glow',
    baseColor: [0.30, 0.78, 0.98, 1],
    metallic: 0.15,
    roughness: 0.12,
    emissive: [0.16, 0.56, 0.82],
  });
  const matWarmDeck = b.addMaterial({
    name: 'interior_warm_deck',
    baseColor: [0.95, 0.84, 0.62, 1],
    metallic: 0.0,
    roughness: 0.65,
    emissive: [0.48, 0.36, 0.18],
  });
  const matPlinth = b.addMaterial({
    name: 'plinth_concrete',
    baseColor: [0.22, 0.27, 0.33, 1],
    metallic: 0.12,
    roughness: 0.78,
  });
  const matSteel = b.addMaterial({
    name: 'v_columns',
    baseColor: [0.72, 0.79, 0.86, 1],
    metallic: 0.85,
    roughness: 0.22,
  });

  // Grounded granite plinth base
  b.addBox(0, 1.4, 0, 92, 2.8, 466, matPlinth);

  // Recessed interior warm illuminated floor plates (gives authentic glowing night-airport terminal depth)
  b.addBox(0, 5.2, 0, 62, 1.0, 412, matWarmDeck);
  b.addBox(0, 10.6, 0, 58, 0.9, 392, matWarmDeck);
  b.addBox(22, 10.6, 0, 38, 1.0, 165, matWarmDeck);

  // Glazed concourse curtain wall shell
  b.addBox(-4, 9.6, 0, 70, 13.8, 424, matGlass);
  // Landside curved check-in atrium volume protruding east (+X)
  b.addBox(26, 11.4, 0, 46, 17.4, 172, matGlass);

  // Vertical mullion fins along airside & landside glass facade
  for (let z = -200; z <= 200; z += 25) {
    b.addBox(-39.5, 9.6, z, 1.4, 14.2, 1.2, matTitaniumDark);
    b.addBox(31.5, 9.6, z, 1.4, 14.2, 1.2, matTitaniumDark);
  }

  // Sweeping Sculpted Gull-Wing Arched Titanium Canopy Roof!
  // u = 0..1 across width (airside west -> landside east), v = 0..1 along length (south -> north)
  b.addExtrudedRibbonZ(
    (u, v) => {
      const z = -242 + v * 484;
      const vn = (v - 0.5) * 2; // -1..1 from center
      const centerBell = Math.exp(-vn * vn * 3.1); // sweeping central soaring crest
      const wingTaper = 0.62 + 0.38 * centerBell;
      const halfSpan = 52 * wingTaper + 16 * centerBell;
      const xCenter = 6 + 18 * centerBell;
      const un = (u - 0.5) * 2; // -1..1 west to east
      const x = xCenter + un * halfSpan;

      // Iconic gull-wing arch profile with upturned eaves
      const archCrown = 1 - un * un;
      const eaveLip = Math.pow(Math.abs(un), 3) * 3.8;
      const yTop = 16.5 + 10.5 * centerBell + archCrown * (5.2 + 4.8 * centerBell) + eaveLip;
      const thickness = 1.65 + archCrown * 1.15;
      return {
        top: [x, yTop, z],
        bottom: [x, yTop - thickness, z],
      };
    },
    18,
    30,
    matTitanium
  );

  // Architectural roof structural ribs running cross-wise over the gull-wing canopy
  for (let iv = 0; iv <= 12; iv++) {
    const v = iv / 12;
    const z = -222 + v * 444;
    const vn = (v - 0.5) * 2;
    const centerBell = Math.exp(-vn * vn * 3.1);
    const wingTaper = 0.62 + 0.38 * centerBell;
    const halfSpan = 50 * wingTaper + 15 * centerBell;
    const xCenter = 6 + 18 * centerBell;
    const peakY = 22.8 + 15.0 * centerBell;
    b.addBox(xCenter, peakY - 1.2, z, halfSpan * 1.9, 0.9, 2.2, matTitaniumDark);
  }

  // Glowing glacier-cyan central skylight spine crowning the gull-wing ridge
  b.addExtrudedRibbonZ(
    (u, v) => {
      const z = -215 + v * 430;
      const vn = (v - 0.5) * 2;
      const centerBell = Math.exp(-vn * vn * 3.1);
      const xCenter = 6 + 18 * centerBell;
      const x = xCenter + (u - 0.5) * (6.5 + 7.5 * centerBell);
      const y = 23.0 + 15.4 * centerBell;
      return {
        top: [x, y + 1.1, z],
        bottom: [x, y - 0.4, z],
      };
    },
    4,
    24,
    matSkylight
  );

  // Cantilevered Y/V-shaped steel support columns along airside & landside eaves
  for (let z = -190; z <= 190; z += 47.5) {
    const vn = z / 242;
    const centerBell = Math.exp(-vn * vn * 3.1);
    const wingTaper = 0.62 + 0.38 * centerBell;
    const halfSpan = 42 * wingTaper + 10 * centerBell;
    const xCenter = 6 + 18 * centerBell;
    for (const side of [-1, 1]) {
      const x = xCenter + side * halfSpan * 0.85;
      b.addBox(x, 10.5, z, 1.3, 18.5, 1.3, matSteel, 0, 0, side * 0.24);
      b.addBox(x - side * 2.2, 10.5, z, 1.2, 18.0, 1.2, matSteel, 0, 0, -side * 0.14);
    }
  }

  // Landside curved drop-off canopy
  b.addBox(58, 7.6, 0, 18, 1.1, 152, matTitaniumDark);
  b.addBox(64, 4.1, -60, 1.2, 7.0, 1.2, matSteel);
  b.addBox(64, 4.1, -20, 1.2, 7.0, 1.2, matSteel);
  b.addBox(64, 4.1, 20, 1.2, 7.0, 1.2, matSteel);
  b.addBox(64, 4.1, 60, 1.2, 7.0, 1.2, matSteel);

  return b.buildGlb();
}

/** Iconic 58m hyperbolic fluted ATC Control Tower with cantilevered panoramic observation cab & radome */
export function buildControlTowerGlb(): ArrayBuffer {
  const b = new GlbMeshBuilder();
  const matConcrete = b.addMaterial({
    name: 'tower_body',
    baseColor: [0.76, 0.82, 0.88, 1],
    metallic: 0.42,
    roughness: 0.36,
  });
  const matDark = b.addMaterial({
    name: 'tower_trim',
    baseColor: [0.18, 0.24, 0.31, 1],
    metallic: 0.65,
    roughness: 0.38,
  });
  const matCabGlass = b.addMaterial({
    name: 'cab_glass',
    baseColor: [0.14, 0.56, 0.78, 0.86],
    metallic: 0.88,
    roughness: 0.06,
    emissive: [0.06, 0.24, 0.36],
    alphaMode: 'BLEND',
  });
  const matRadome = b.addMaterial({
    name: 'radome',
    baseColor: [0.95, 0.97, 1.0, 1],
    metallic: 0.15,
    roughness: 0.28,
  });
  const matBeacon = b.addMaterial({
    name: 'beacon_red',
    baseColor: [1.0, 0.22, 0.22, 1],
    metallic: 0.0,
    roughness: 0.1,
    emissive: [1.0, 0.18, 0.18],
  });

  // Base administrative podium
  b.addBox(0, 5.2, 0, 34, 10.4, 42, matDark);
  b.addBox(0, 10.8, 0, 36, 1.2, 44, matConcrete);

  // Sculpted hyperbolic tapered titanium shaft
  b.addLatheY(
    [
      [8.2, 10.5],
      [6.4, 18.0],
      [5.0, 29.0],
      [4.7, 38.0],
      [5.8, 43.0],
      [9.4, 46.8],
      [10.2, 48.0],
    ],
    20,
    matConcrete
  );

  // 8 vertical titanium architectural buttress ribs hugging the shaft
  for (let i = 0; i < 8; i++) {
    const theta = (i / 8) * Math.PI * 2;
    const rx = Math.cos(theta) * 5.6;
    const rz = Math.sin(theta) * 5.6;
    b.addBox(rx, 28, rz, 0.7, 32, 1.4, matDark, -theta);
  }

  // Cantilevered catwalk deck ring
  b.addLatheY(
    [
      [9.4, 47.2],
      [11.6, 47.8],
      [11.6, 48.6],
      [9.6, 48.6],
    ],
    18,
    matDark
  );

  // Angled outward-flaring panoramic 360° glass ATC cab
  b.addLatheY(
    [
      [9.2, 48.6],
      [11.5, 54.4],
    ],
    12,
    matCabGlass,
    0,
    0,
    0,
    false,
    false
  );

  // Overhanging titanium sun-visor roof crown
  b.addLatheY(
    [
      [12.8, 54.4],
      [12.2, 55.9],
      [7.8, 56.8],
    ],
    16,
    matConcrete
  );

  // Surface Movement Radar Radome (geodesic-look smooth sphere)
  b.addLatheY(
    [
      [0.2, 56.6],
      [2.6, 57.3],
      [3.5, 59.1],
      [3.2, 61.1],
      [1.8, 62.5],
      [0.15, 63.0],
    ],
    16,
    matRadome
  );

  // Communication antennas & red aviation obstruction beacon
  b.addBox(-5.2, 60.0, 2.0, 0.35, 8.5, 0.35, matDark);
  b.addBox(5.2, 59.2, -2.0, 0.35, 7.0, 0.35, matDark);
  b.addLatheY(
    [
      [0.05, 63.6],
      [0.75, 64.2],
      [0.05, 64.8],
    ],
    10,
    matBeacon
  );

  return b.buildGlb();
}

/** Curved barrel-vault maintenance hangar with exposed structural steel arch ribs */
export function buildHangarGlb(): ArrayBuffer {
  const b = new GlbMeshBuilder();
  const matShell = b.addMaterial({
    name: 'hangar_shell',
    baseColor: [0.64, 0.72, 0.80, 1],
    metallic: 0.68,
    roughness: 0.34,
  });
  const matRib = b.addMaterial({
    name: 'hangar_rib',
    baseColor: [0.28, 0.35, 0.44, 1],
    metallic: 0.75,
    roughness: 0.38,
  });
  const matInterior = b.addMaterial({
    name: 'hangar_bay',
    baseColor: [0.06, 0.09, 0.14, 1],
    metallic: 0.15,
    roughness: 0.85,
  });
  const matGlow = b.addMaterial({
    name: 'hangar_light',
    baseColor: [0.85, 0.92, 1.0, 1],
    metallic: 0.0,
    roughness: 0.2,
    emissive: [0.45, 0.68, 0.88],
  });

  // Barrel vault arched roof over Z axis (-58..58)
  b.addExtrudedRibbonZ(
    (u, v) => {
      const theta = Math.PI * u;
      const rx = 38;
      const ry = 22;
      const x = Math.cos(theta) * rx;
      const y = 3.5 + Math.sin(theta) * ry;
      const z = -58 + v * 116;
      return {
        top: [x * 1.03, y + 1.4, z],
        bottom: [x * 0.97, y - 0.6, z],
      };
    },
    18,
    10,
    matShell
  );

  // Exterior structural truss arch ribs
  for (let z = -54; z <= 54; z += 18) {
    b.addExtrudedRibbonZ(
      (u, v) => {
        const theta = Math.PI * u;
        const x = Math.cos(theta) * 39.8;
        const y = 3.5 + Math.sin(theta) * 23.2;
        const zz = z + (v - 0.5) * 2.2;
        return {
          top: [x * 1.02, y + 1.2, zz],
          bottom: [x * 0.98, y - 0.5, zz],
        };
      },
      14,
      1,
      matRib
    );
  }

  // Ground side walls & recessed dark hangar bay
  b.addBox(37, 5, 0, 3.2, 10, 116, matRib);
  b.addBox(-37, 5, 0, 3.2, 10, 116, matRib);
  b.addBox(0, 11.5, -56.5, 74, 23, 3, matRib);
  b.addBox(0, 10, 56, 68, 19, 1.8, matInterior);
  // Subtle interior apron light strip
  b.addBox(0, 18.8, 54.5, 58, 0.9, 1.4, matGlow);

  return b.buildGlb();
}

/** Ground support vehicle (ARFF fire truck, fuel tanker, follow-me SUV, acoustic bird-repellent truck) */
export function buildVehicleGlb(
  kind: 'fire' | 'fuel' | 'patrol' | 'follow'
): ArrayBuffer {
  const b = new GlbMeshBuilder();
  const bodyColor: [number, number, number, number] =
    kind === 'fire'
      ? [0.85, 0.14, 0.16, 1]
      : kind === 'fuel'
      ? [0.92, 0.95, 0.98, 1]
      : kind === 'follow'
      ? [0.96, 0.72, 0.08, 1]
      : [0.16, 0.62, 0.85, 1];
  const matBody = b.addMaterial({
    name: 'veh_body',
    baseColor: bodyColor,
    metallic: 0.45,
    roughness: 0.28,
  });
  const matDark = b.addMaterial({
    name: 'veh_dark',
    baseColor: [0.12, 0.15, 0.19, 1],
    metallic: 0.35,
    roughness: 0.7,
  });
  const matGlass = b.addMaterial({
    name: 'veh_glass',
    baseColor: [0.06, 0.18, 0.28, 1],
    metallic: 0.9,
    roughness: 0.08,
  });
  const matBeacon = b.addMaterial({
    name: 'veh_beacon',
    baseColor: kind === 'fire' ? [1, 0.2, 0.2, 1] : [1, 0.75, 0.1, 1],
    metallic: 0,
    roughness: 0.15,
    emissive: kind === 'fire' ? [0.9, 0.12, 0.12] : [0.9, 0.62, 0.08],
  });

  // Chassis
  const len = kind === 'fuel' ? 11.5 : kind === 'fire' ? 10.2 : 6.4;
  const wid = kind === 'fuel' || kind === 'fire' ? 3.2 : 2.5;
  b.addBox(0, 1.35, 0, wid, 0.9, len, matDark);

  // Wheels
  const wheelZ = kind === 'fuel' ? [-4.0, -1.8, 3.6] : [-len * 0.34, len * 0.34];
  for (const wz of wheelZ) {
    for (const side of [-1, 1]) {
      b.addBox(side * (wid / 2 + 0.15), 0.7, wz, 0.55, 1.35, 1.35, matDark);
    }
  }

  // Forward cab
  b.addBox(0, 2.6, len * 0.30, wid * 0.95, 2.1, 3.2, matBody);
  b.addBox(0, 2.95, len * 0.44, wid * 0.85, 1.1, 0.45, matGlass);
  b.addBox(0, 3.85, len * 0.30, wid * 0.58, 0.36, 0.55, matBeacon);

  if (kind === 'fuel') {
    // Cylindrical white tank rear
    b.addLoftZ(
      [
        [-5.2, 1.4, 1.25, 0],
        [-4.2, 1.55, 1.35, 0],
        [0.8, 1.55, 1.35, 0],
        [1.4, 1.35, 1.2, 0],
      ],
      14,
      matBody,
      0,
      3.15,
      0
    );
  } else if (kind === 'fire') {
    b.addBox(0, 2.85, -1.2, wid, 2.5, 6.2, matBody);
    b.addBox(0, 4.35, -0.2, 0.8, 0.9, 1.6, matDark);
  } else if (kind === 'patrol') {
    // Acoustic bird-repellent dish turret on rear bed
    b.addBox(0, 2.2, -1.5, wid * 0.92, 1.1, 3.0, matDark);
    b.addLatheY(
      [
        [0.2, 2.9],
        [0.95, 3.9],
        [1.15, 4.2],
      ],
      12,
      matBody,
      0,
      0,
      -1.5
    );
  } else {
    b.addBox(0, 2.45, -1.2, wid * 0.9, 1.5, 3.2, matBody);
  }

  return b.buildGlb();
}

/** Quadcopter UAV drone with X-frame carbon arms, 4 rotor rings, and payload gimbal */
export function buildDroneGlb(): ArrayBuffer {
  const b = new GlbMeshBuilder();
  const matFrame = b.addMaterial({
    name: 'drone_frame',
    baseColor: [0.16, 0.19, 0.24, 1],
    metallic: 0.72,
    roughness: 0.32,
  });
  const matAmber = b.addMaterial({
    name: 'drone_accent',
    baseColor: [0.98, 0.62, 0.08, 1],
    metallic: 0.25,
    roughness: 0.25,
    emissive: [0.82, 0.42, 0.04],
  });

  b.addBox(0, 0.4, 0, 1.3, 0.55, 1.8, matFrame);
  b.addBox(0, -0.1, 0.35, 0.55, 0.45, 0.55, matAmber);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const yaw = Math.atan2(sx, sz);
      b.addBox(sx * 1.15, 0.45, sz * 1.15, 0.22, 0.18, 3.1, matFrame, yaw);
      b.addLatheY(
        [
          [0.95, 0.62],
          [1.08, 0.68],
          [1.08, 0.85],
          [0.95, 0.85],
        ],
        12,
        matAmber,
        sx * 2.1,
        0,
        sz * 2.1,
        false,
        false
      );
      b.addBox(sx * 2.1, 0.78, sz * 2.1, 1.8, 0.06, 0.16, matFrame, 0.45);
    }
  }
  return b.buildGlb();
}

/** Sculpted gliding 3D bird silhouette (swept cambered wings + tapered tail) */
export function buildBirdGlb(isHighRisk = true): ArrayBuffer {
  const b = new GlbMeshBuilder();
  const mat = b.addMaterial({
    name: 'bird_body',
    baseColor: isHighRisk ? [0.98, 0.26, 0.26, 1] : [0.98, 0.72, 0.16, 1],
    metallic: 0.1,
    roughness: 0.4,
    emissive: isHighRisk ? [0.85, 0.12, 0.12] : [0.75, 0.45, 0.05],
    doubleSided: true,
  });

  // Streamlined body along +Z
  b.addLoftZ(
    [
      [-3.4, 0.15, 0.08, 0.1],
      [-1.8, 0.42, 0.34, 0.05],
      [0.4, 0.58, 0.46, 0.0],
      [2.2, 0.32, 0.26, -0.04],
      [3.1, 0.08, 0.08, -0.08],
    ],
    8,
    mat,
    0,
    0,
    0
  );

  // Swept wide arched gliding wings
  for (const side of [-1, 1]) {
    const rF: Vec3 = [side * 0.35, 0.1, 1.4];
    const rA: Vec3 = [side * 0.35, 0.0, -1.2];
    const mF: Vec3 = [side * 3.8, 1.35, 0.2];
    const mA: Vec3 = [side * 3.5, 1.15, -1.5];
    const tF: Vec3 = [side * 6.9, 0.45, -1.6];
    const tA: Vec3 = [side * 6.4, 0.35, -2.5];
    if (side > 0) {
      b.addQuad(rF, rA, mA, mF, mat);
      b.addQuad(mF, mA, tA, tF, mat);
    } else {
      b.addQuad(rF, mF, mA, rA, mat);
      b.addQuad(mF, tF, tA, mA, mat);
    }
  }
  return b.buildGlb();
}

/** Radar / EO sensor pedestal tower with dish and titanium radome */
export function buildRadarTowerGlb(isOnline = true): ArrayBuffer {
  const b = new GlbMeshBuilder();
  const matMast = b.addMaterial({
    name: 'mast',
    baseColor: [0.34, 0.43, 0.54, 1],
    metallic: 0.78,
    roughness: 0.35,
  });
  const matAccent = b.addMaterial({
    name: 'radar_accent',
    baseColor: isOnline ? [0.22, 0.76, 0.98, 1] : [0.96, 0.65, 0.12, 1],
    metallic: 0.2,
    roughness: 0.25,
    emissive: isOnline ? [0.1, 0.52, 0.85] : [0.75, 0.42, 0.06],
  });
  const matWhite = b.addMaterial({
    name: 'dish',
    baseColor: [0.92, 0.96, 1.0, 1],
    metallic: 0.25,
    roughness: 0.26,
  });

  // Base pad & tapered lattice-style pedestal
  b.addBox(0, 1.0, 0, 11.5, 2.0, 11.5, matMast);
  b.addLatheY(
    [
      [4.2, 2.0],
      [2.6, 12.0],
      [2.0, 21.0],
      [3.8, 22.8],
      [4.2, 23.6],
    ],
    8,
    matMast
  );

  // Glowing status collar ring
  b.addLatheY(
    [
      [4.3, 22.8],
      [4.3, 23.8],
    ],
    16,
    matAccent,
    0,
    0,
    0,
    false,
    false
  );

  // Radome dome crown
  b.addLatheY(
    [
      [0.2, 23.8],
      [3.2, 24.4],
      [4.2, 26.8],
      [3.6, 29.4],
      [1.8, 30.8],
      [0.15, 31.2],
    ],
    16,
    matWhite
  );

  return b.buildGlb();
}

/**
 * Tiered titanium & glass Operations Control Center (OCC)
 * Footprint: ~54m wide (X) × 150m long (Z) × ~24m high.
 */
export function buildOpsCenterGlb(): ArrayBuffer {
  const b = new GlbMeshBuilder();
  const matShell = b.addMaterial({
    name: 'occ_shell',
    baseColor: [0.68, 0.76, 0.84, 1],
    metallic: 0.72,
    roughness: 0.30,
  });
  const matDark = b.addMaterial({
    name: 'occ_dark',
    baseColor: [0.16, 0.22, 0.29, 1],
    metallic: 0.65,
    roughness: 0.40,
  });
  const matGlass = b.addMaterial({
    name: 'occ_glass',
    baseColor: [0.08, 0.26, 0.42, 0.90],
    metallic: 0.88,
    roughness: 0.08,
    alphaMode: 'BLEND',
  });
  const matWarm = b.addMaterial({
    name: 'occ_warm',
    baseColor: [0.96, 0.84, 0.60, 1],
    metallic: 0.0,
    roughness: 0.55,
    emissive: [0.46, 0.34, 0.16],
  });
  const matCyan = b.addMaterial({
    name: 'occ_cyan',
    baseColor: [0.24, 0.78, 0.98, 1],
    metallic: 0.15,
    roughness: 0.20,
    emissive: [0.12, 0.54, 0.82],
  });

  // Ground podium plinth
  b.addBox(0, 1.4, 0, 56, 2.8, 152, matDark);

  // Recessed illuminated lobby & command floors
  b.addBox(0, 5.2, 0, 44, 2.2, 134, matWarm);
  b.addBox(0, 10.6, 0, 42, 1.8, 130, matWarm);
  b.addBox(0, 15.8, 0, 36, 1.6, 98, matWarm);

  // Main glazed curtain wall core (lower 2-story wing + stepped 3rd-story command wing)
  b.addBox(0, 8.2, 0, 48, 10.8, 140, matGlass);
  b.addBox(-3, 16.0, 6, 40, 5.2, 104, matGlass);

  // Sculpted horizontal aluminum louvers & slab fins creating crisp architectural rhythm
  for (const fy of [3.0, 7.6, 13.4]) {
    b.addBox(0, fy, 0, 54, 1.0, 148, matShell);
  }
  b.addBox(-3, 19.0, 6, 44, 1.1, 110, matShell);

  // Vertical titanium facade fins along both long sides
  for (let z = -66; z <= 66; z += 16.5) {
    b.addBox(24.5, 8.4, z, 1.2, 11.4, 1.1, matDark);
    b.addBox(-24.5, 8.4, z, 1.2, 11.4, 1.1, matDark);
  }

  // Cyan luminous fascia edge accent crowning the command roof
  b.addBox(-24.8, 19.2, 6, 0.6, 0.7, 108, matCyan);
  b.addBox(18.8, 19.2, 6, 0.6, 0.7, 108, matCyan);

  // Rooftop mechanical penthouse, HVAC chillers & compact solar array
  b.addBox(4, 21.0, -28, 18, 3.0, 26, matDark);
  b.addBox(4, 20.4, 34, 12, 1.8, 14, matShell);
  b.addBox(-11, 20.2, 22, 11, 0.5, 42, matGlass, 0, 0, 0.14);
  b.addBox(-11, 20.2, -26, 11, 0.5, 28, matGlass, 0, 0, 0.14);

  // North side entrance canopy
  b.addBox(-29, 5.2, 0, 10, 0.8, 42, matShell);
  b.addBox(-33, 2.6, -16, 0.9, 5.2, 0.9, matDark);
  b.addBox(-33, 2.6, 16, 0.9, 5.2, 0.9, matDark);

  return b.buildGlb();
}

/**
 * Multi-deck open Parking Structure with overhanging concrete floor slabs,
 * twin illuminated glass elevator cores, and angled rooftop solar canopies.
 * Footprint: ~66m wide (X) × 175m long (Z) × ~14m high.
 */
export function buildParkingDeckGlb(): ArrayBuffer {
  const b = new GlbMeshBuilder();
  const matConcrete = b.addMaterial({
    name: 'park_slab',
    baseColor: [0.52, 0.59, 0.68, 1],
    metallic: 0.25,
    roughness: 0.68,
  });
  const matDark = b.addMaterial({
    name: 'park_core',
    baseColor: [0.16, 0.22, 0.30, 1],
    metallic: 0.55,
    roughness: 0.45,
  });
  const matGlass = b.addMaterial({
    name: 'park_elevator_glass',
    baseColor: [0.12, 0.42, 0.64, 0.88],
    metallic: 0.85,
    roughness: 0.10,
    emissive: [0.04, 0.18, 0.28],
    alphaMode: 'BLEND',
  });
  const matSolar = b.addMaterial({
    name: 'park_solar',
    baseColor: [0.06, 0.16, 0.30, 1],
    metallic: 0.88,
    roughness: 0.14,
  });
  const matWarmStrip = b.addMaterial({
    name: 'park_light',
    baseColor: [0.95, 0.88, 0.68, 1],
    metallic: 0.0,
    roughness: 0.3,
    emissive: [0.40, 0.32, 0.16],
  });

  // Ground deck base
  b.addBox(0, 0.6, 0, 66, 1.2, 175, matDark);

  // 3 open concrete parking decks with recessed warm interior ceiling strips
  for (const [idx, y] of [3.8, 7.2, 10.6].entries()) {
    b.addBox(0, y, 0, 66, 0.9, 175, matConcrete);
    if (idx < 2) {
      // Recessed warm parking level lighting strip
      b.addBox(0, y - 0.6, 0, 56, 0.35, 160, matWarmStrip);
    }
    // Parapet edge trim lip
    b.addBox(-32.8, y + 0.9, 0, 0.7, 1.1, 175, matDark);
    b.addBox(32.8, y + 0.9, 0, 0.7, 1.1, 175, matDark);
  }

  // Structural perimeter columns between open decks
  for (let z = -80; z <= 80; z += 20) {
    b.addBox(-31.2, 5.6, z, 1.3, 10.0, 1.3, matDark);
    b.addBox(31.2, 5.6, z, 1.3, 10.0, 1.3, matDark);
  }

  // Twin vertical glass & titanium elevator / stair cores on terminal-facing side (-X)
  for (const cz of [-46, 46]) {
    b.addBox(-30.5, 8.2, cz, 10.5, 16.4, 13.5, matGlass);
    b.addBox(-30.5, 16.7, cz, 12.2, 0.9, 15.2, matConcrete);
    b.addBox(-35.4, 8.2, cz - 6.4, 1.1, 16.4, 1.1, matDark);
    b.addBox(-35.4, 8.2, cz + 6.4, 1.1, 16.4, 1.1, matDark);
  }

  // Rooftop photovoltaic solar canopy banks running along the top deck
  for (const sx of [-16, 0, 16]) {
    for (const sz of [-56, 0, 56]) {
      b.addBox(sx, 12.2, sz - 14, 0.7, 2.4, 0.7, matDark);
      b.addBox(sx, 12.2, sz + 14, 0.7, 2.4, 0.7, matDark);
      b.addBox(sx, 13.6, sz, 11.5, 0.35, 36, matSolar, 0, 0, 0.16);
    }
  }

  return b.buildGlb();
}

/**
 * Modern ARFF Fire & Rescue Station with crimson apparatus bay headers,
 * cantilevered apron canopy, and integrated airside watchtower.
 * Footprint: ~44m wide (X) × 72m long (Z) × ~20m watchtower peak.
 */
export function buildFireStationGlb(): ArrayBuffer {
  const b = new GlbMeshBuilder();
  const matWall = b.addMaterial({
    name: 'fire_wall',
    baseColor: [0.64, 0.70, 0.76, 1],
    metallic: 0.45,
    roughness: 0.42,
  });
  const matRed = b.addMaterial({
    name: 'fire_red',
    baseColor: [0.82, 0.14, 0.16, 1],
    metallic: 0.35,
    roughness: 0.32,
  });
  const matDark = b.addMaterial({
    name: 'fire_dark',
    baseColor: [0.14, 0.19, 0.25, 1],
    metallic: 0.65,
    roughness: 0.44,
  });
  const matGlass = b.addMaterial({
    name: 'fire_glass',
    baseColor: [0.10, 0.32, 0.48, 0.88],
    metallic: 0.86,
    roughness: 0.10,
    alphaMode: 'BLEND',
  });

  // Main apparatus bay building
  b.addBox(0, 5.5, 0, 42, 11, 70, matWall);
  // Sloped titanium roof overhang facing airside (-X)
  b.addBox(-2, 11.5, 0, 49, 1.3, 74, matDark, 0, 0, -0.05);
  // High-visibility crimson rescue fascia band
  b.addBox(-22.5, 10.6, 0, 1.2, 2.0, 72, matRed);
  b.addBox(22.5, 10.6, 0, 1.2, 2.0, 72, matRed);

  // 4 recessed apparatus bay roll-up doors facing west toward runway (-X)
  for (const bz of [-22, -7.3, 7.3, 22]) {
    b.addBox(-21.2, 4.0, bz, 0.8, 7.2, 9.6, matDark);
    b.addBox(-21.6, 7.8, bz, 1.1, 0.6, 10.4, matRed);
  }

  // Elevated airside watchtower cab at north corner
  b.addBox(-11, 14.5, 24, 12, 8, 12, matWall);
  b.addBox(-11, 18.0, 24, 11.6, 3.2, 11.6, matGlass);
  b.addBox(-11, 20.1, 24, 14.2, 0.9, 14.2, matDark);
  b.addBox(-11, 21.8, 24, 0.45, 3.0, 0.45, matRed);

  return b.buildGlb();
}

/**
 * Air Cargo Logistics Terminal with standing-seam steel roof ribs,
 * skylight strips, loading dock canopies, and front office mezzanine.
 * Footprint: ~62m wide (X) × 140m long (Z) × ~16m high.
 */
export function buildCargoTerminalGlb(): ArrayBuffer {
  const b = new GlbMeshBuilder();
  const matShell = b.addMaterial({
    name: 'cargo_shell',
    baseColor: [0.58, 0.68, 0.78, 1],
    metallic: 0.68,
    roughness: 0.36,
  });
  const matRib = b.addMaterial({
    name: 'cargo_rib',
    baseColor: [0.24, 0.32, 0.42, 1],
    metallic: 0.72,
    roughness: 0.40,
  });
  const matGlass = b.addMaterial({
    name: 'cargo_glass',
    baseColor: [0.10, 0.30, 0.46, 0.88],
    metallic: 0.84,
    roughness: 0.12,
    alphaMode: 'BLEND',
  });
  const matSkylight = b.addMaterial({
    name: 'cargo_skylight',
    baseColor: [0.32, 0.74, 0.96, 1],
    metallic: 0.1,
    roughness: 0.2,
    emissive: [0.10, 0.36, 0.56],
  });

  // Main logistics hall
  b.addBox(0, 6.8, 0, 58, 13.6, 138, matShell);
  // Dark roof cornice band
  b.addBox(0, 14.1, 0, 62, 1.3, 142, matRib);

  // Standing-seam roof structural ribs & translucent skylight strips
  for (let z = -60; z <= 60; z += 20) {
    b.addBox(0, 15.0, z, 60, 0.9, 1.8, matRib);
  }
  b.addBox(-14, 14.9, 0, 4.5, 0.45, 118, matSkylight);
  b.addBox(14, 14.9, 0, 4.5, 0.45, 118, matSkylight);

  // Airside & landside cantilevered cargo loading dock canopies
  b.addBox(-32.5, 5.8, 0, 8.5, 0.9, 126, matRib);
  b.addBox(32.5, 5.8, 0, 8.5, 0.9, 126, matRib);
  for (let z = -52; z <= 52; z += 26) {
    b.addBox(-29.2, 3.0, z, 0.8, 5.4, 10, matRib);
    b.addBox(29.2, 3.0, z, 0.8, 5.4, 10, matRib);
  }

  // Glazed south-end administrative mezzanine
  b.addBox(0, 10.6, -69.5, 42, 4.2, 1.2, matGlass);

  return b.buildGlb();
}

