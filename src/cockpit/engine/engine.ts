import type * as CesiumNS from 'cesium';
import {
  AIRPORT_STANDS,
  DEFAULT_SIM_MINUTE,
  INITIAL_DEVICES,
  INITIAL_TARGETS,
} from '../data/baoshanAirport';
import { BASE_STATIONS, type AlertItem } from '../../data/mock';
import { RISK_COLOR, schematicToGeo } from '../model';
import type {
  AirportTarget,
  CameraPresetKey,
  DeviceNode,
  ImageryMode,
  LayerKey,
  SceneViewMode,
} from '../types';
import {
  ZPBS_ARP,
  buildRingPolygon,
  enuToGeo,
  interpolateWaypoints,
  runwayToEnu,
} from '../utils/geospatial';
import {
  buildAircraftGlb,
  buildBirdGlb,
  buildCargoTerminalGlb,
  buildControlTowerGlb,
  buildDroneGlb,
  buildFireStationGlb,
  buildHangarGlb,
  buildOpsCenterGlb,
  buildParkingDeckGlb,
  buildRadarTowerGlb,
  buildTerminalGlb,
  buildVehicleGlb,
} from '../utils/airportModels';
import { glbBufferToObjectUrl } from '../utils/glbBuilder';
import {
  createApronTextureCanvas,
  createOfflineEarthDataUrl,
  createRunwayTextureCanvas,
  getTargetIconDataUrl,
} from '../utils/proceduralAssets';

export interface EngineCallbacks {
  onSelectTarget?: (targetId: string | null) => void;
  onSelectDevice?: (deviceId: string | null) => void;
  onHoverInfo?: (
    info: {
      id: string;
      title: string;
      subtitle: string;
      risk?: string;
      x: number;
      y: number;
    } | null
  ) => void;
  onCameraTelemetry?: (telemetry: {
    altitudeM: number;
    headingDeg: number;
    pitchDeg: number;
    tierLabel: string;
  }) => void;
  onImageryError?: (message: string) => void;
  onSelectAlert?: (alertId: string) => void;
  onSelectStation?: (code: string) => void;
}

declare global {
  interface Window {
    CESIUM_BASE_URL?: string;
    Cesium?: typeof CesiumNS;
  }
}

const getCesium = (): typeof CesiumNS => {
  if (!window.Cesium) {
    throw new Error('CesiumJS 引擎脚本 (/cesium/Cesium.js) 未加载');
  }
  return window.Cesium;
};

export class BaoshanCesiumEngine {
  public readonly viewer: CesiumNS.Viewer;
  private readonly layers: Record<LayerKey, CesiumNS.CustomDataSource>;
  private readonly targetEntities = new Map<string, CesiumNS.Entity>();
  private readonly targetDropLines = new Map<string, CesiumNS.Entity>();
  private readonly birdSubEntities: Array<{
    flockId: string;
    entity: CesiumNS.Entity;
    offsetEast: number;
    offsetNorth: number;
    offsetAlt: number;
    phase: number;
  }> = [];
  private readonly trackingLineEntities = new Map<string, CesiumNS.Entity>();
  private readonly flockConeEntities = new Map<string, CesiumNS.Entity>();
  private readonly targetsById = new Map<string, AirportTarget>();
  private readonly devicesById = new Map<string, DeviceNode>();
  private readonly handler: CesiumNS.ScreenSpaceEventHandler;
  private readonly callbacks: EngineCallbacks;
  private readonly isSoftwareGl: boolean;
  private baseImageryLayer: CesiumNS.ImageryLayer | null = null;
  private readonly Cesium: typeof CesiumNS;
  private selectedTargetId: string | null = 'bird-flock-01';
  private trackedTargetId: string | null = null;
  private currentSimMinute = DEFAULT_SIM_MINUTE;
  private destroyed = false;
  private readonly alertsById = new Map<string, AlertItem>();
  private alertEntityIds: string[] = [];
  private tourTimerIds: number[] = [];
  private readonly modelUrls: Record<string, string> = {};
  private readonly blobUrlsToRevoke: string[] = [];

  private registerGlb(key: string, buffer: ArrayBuffer): string {
    const url = glbBufferToObjectUrl(buffer);
    this.modelUrls[key] = url;
    this.blobUrlsToRevoke.push(url);
    return url;
  }

  private getModelOrientation(
    position: CesiumNS.Cartesian3,
    geoHeadingDeg: number,
    pitchDeg = 0,
    rollDeg = 0
  ) {
    const Cesium = this.Cesium;
    // Cesium glTF 2.0 loader maps glTF +Z forward -> local +X (East), so subtract 90 deg
    const hpr = new Cesium.HeadingPitchRoll(
      Cesium.Math.toRadians(geoHeadingDeg - 90),
      Cesium.Math.toRadians(pitchDeg),
      Cesium.Math.toRadians(rollDeg)
    );
    return Cesium.Transforms.headingPitchRollQuaternion(position, hpr);
  }

  constructor(container: HTMLElement, callbacks: EngineCallbacks = {}) {
        this.Cesium = getCesium();
    const Cesium = this.Cesium;
    Cesium.Ion.defaultAccessToken = '';
    this.callbacks = callbacks;

    // Detect software GL (SwiftShader / llvmpipe) to keep frame budgets crisp and snappy
    this.isSoftwareGl = detectSoftwareWebGL();

    const initialImagery = createImageryProvider('satellite');

    this.viewer = new Cesium.Viewer(container, {
      animation: false,
      baseLayerPicker: false,
      fullscreenButton: false,
      vrButton: false,
      geocoder: false,
      homeButton: false,
      infoBox: false,
      sceneModePicker: false,
      selectionIndicator: false,
      timeline: false,
      navigationHelpButton: false,
      scene3DOnly: false,
      shouldAnimate: true,
      requestRenderMode: false,
      terrainProvider: new Cesium.EllipsoidTerrainProvider(),
      baseLayer: new Cesium.ImageryLayer(initialImagery),
      contextOptions: {
        webgl: {
          alpha: false,
          antialias: !this.isSoftwareGl,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
        },
      },
    });

    this.baseImageryLayer = this.viewer.imageryLayers.get(0) ?? null;
    if (this.baseImageryLayer) {
      // Calibrate satellite imagery to cool Titanium Aerospace alpine tone
      this.baseImageryLayer.brightness = 0.7;
      this.baseImageryLayer.contrast = 1.24;
      this.baseImageryLayer.saturation = 0.36;
      this.baseImageryLayer.gamma = 0.94;
    }

    // Monitor imagery tile errors cleanly and notify UI if needed
    initialImagery.errorEvent.addEventListener(() => {
      if (!this.destroyed) {
        this.callbacks.onImageryError?.('在线影像加载受限，可切换为离线深空底图');
      }
    });

    // Aerospace deep-space atmosphere & globe calibration
    const { scene } = this.viewer;
    scene.backgroundColor = Cesium.Color.fromCssColorString('#050a12');
    scene.globe.baseColor = Cesium.Color.fromCssColorString('#071222');
    scene.globe.enableLighting = false;
    scene.globe.depthTestAgainstTerrain = false;
    scene.globe.maximumScreenSpaceError = this.isSoftwareGl ? 3.0 : 1.75;
    scene.fog.enabled = true;
    scene.fog.density = 0.00018;
    if (scene.skyAtmosphere) {
      scene.skyAtmosphere.show = true;
      scene.skyAtmosphere.hueShift = -0.04;
      scene.skyAtmosphere.saturationShift = -0.15;
      scene.skyAtmosphere.brightnessShift = -0.08;
    }
    if (scene.sun) scene.sun.show = true;
    if (scene.moon) scene.moon.show = false;
    // Set bright crisp late-morning sunlight in Baoshan (UTC+8 ~11:00) so PBR titanium & glass shine
    this.viewer.clock.currentTime = Cesium.JulianDate.fromIso8601('2026-12-24T03:00:00Z');
    scene.light = new Cesium.DirectionalLight({
      direction: Cesium.Cartesian3.normalize(
        new Cesium.Cartesian3(-0.42, 0.56, -0.71),
        new Cesium.Cartesian3()
      ),
      color: Cesium.Color.fromCssColorString('#f0f6ff'),
      intensity: 2.3,
    });
    this.viewer.resolutionScale = this.isSoftwareGl ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.5);
    this.viewer.shadows = false;

    // Pre-generate real binary glTF 2.0 (.glb) 3D models once in memory
    this.registerGlb('terminal', buildTerminalGlb());
    this.registerGlb('tower', buildControlTowerGlb());
    this.registerGlb('hangar', buildHangarGlb());
    this.registerGlb('ops-hq', buildOpsCenterGlb());
    this.registerGlb('parking', buildParkingDeckGlb());
    this.registerGlb('fire-station', buildFireStationGlb());
    this.registerGlb('cargo', buildCargoTerminalGlb());
    this.registerGlb('ac-cyan', buildAircraftGlb([0.08, 0.52, 0.88, 1]));
    this.registerGlb('ac-red', buildAircraftGlb([0.82, 0.14, 0.22, 1]));
    this.registerGlb('ac-blue', buildAircraftGlb([0.05, 0.30, 0.72, 1]));
    this.registerGlb('ac-amber', buildAircraftGlb([0.92, 0.58, 0.12, 1]));
    this.registerGlb('veh-fire', buildVehicleGlb('fire'));
    this.registerGlb('veh-fuel', buildVehicleGlb('fuel'));
    this.registerGlb('veh-patrol', buildVehicleGlb('patrol'));
    this.registerGlb('veh-follow', buildVehicleGlb('follow'));
    this.registerGlb('drone', buildDroneGlb());
    this.registerGlb('bird-high', buildBirdGlb(true));
    this.registerGlb('bird-med', buildBirdGlb(false));
    this.registerGlb('radar-online', buildRadarTowerGlb(true));
    this.registerGlb('radar-warn', buildRadarTowerGlb(false));

    // Initialize 12 dedicated CustomDataSources for independent layer toggling
    const layerKeys: LayerKey[] = [
      'facilities',
      'runway',
      'terminal',
      'perimeter',
      'sensors',
      'aircraft',
      'vehicles',
      'personnel',
      'birds',
      'riskZones',
      'trajectories',
      'alerts',
    ];
    this.layers = {} as Record<LayerKey, CesiumNS.CustomDataSource>;
    for (const key of layerKeys) {
      const ds = new Cesium.CustomDataSource(`layer-${key}`);
      this.layers[key] = ds;
      this.viewer.dataSources.add(ds);
    }

    for (const t of INITIAL_TARGETS) this.targetsById.set(t.id, t);
    for (const d of INITIAL_DEVICES) this.devicesById.set(d.id, d);

    // Build complete Baoshan Yunrui Airport 3D Digital Twin
    this.buildRunwayAndTaxiways();
    this.buildTerminalAndTower();
    this.buildFacilitiesAndHangar();
    this.buildPerimeterAndRoads();
    this.buildRiskZones();
    this.buildSensors();
    this.buildTargetsAndTrajectories();
    this.buildBaseStations();
    this.buildHoloBoundary();

    // Update dynamic positions to initial snapshot (10:24:36)
    this.updateDynamicPositions(DEFAULT_SIM_MINUTE);

    // Set initial camera framing directly onto the hero 3D Baoshan Airport view
    this.flyToPreset('overview', true);

    // Wire mouse pick & hover interactions
    this.handler = new Cesium.ScreenSpaceEventHandler(scene.canvas);
    this.handler.setInputAction((movement: { position: CesiumNS.Cartesian2 }) => {
      const picked = scene.pick(movement.position);
      if (Cesium.defined(picked) && picked.id instanceof Cesium.Entity) {
        const entityId = String(picked.id.id);
        const [kind, ref] = entityId.split(/:(.*)/s);
        if (kind.startsWith('alert')) {
          this.callbacks.onSelectAlert?.(ref);
          return;
        }
        if (kind.startsWith('station')) {
          this.callbacks.onSelectStation?.(ref);
          return;
        }
        const rawTargetId = entityId.replace(/^drop-/, '').replace(/^trail-/, '').replace(/^subbird-([^:]+):.*$/, '$1');
        if (this.targetsById.has(rawTargetId)) {
          this.setSelectedTarget(rawTargetId);
          this.callbacks.onSelectTarget?.(rawTargetId);
          return;
        }
        const rawDevId = entityId.replace(/^dev-cone-/, '').replace(/^dev-ring-/, '');
        if (this.devicesById.has(rawDevId)) {
          this.callbacks.onSelectDevice?.(rawDevId);
          return;
        }
      }
      this.callbacks.onSelectTarget?.(null);
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

    let lastHoverTs = 0;
    this.handler.setInputAction((movement: { endPosition: CesiumNS.Cartesian2 }) => {
      const now = performance.now();
      if (now - lastHoverTs < 45) return;
      lastHoverTs = now;
      const picked = scene.pick(movement.endPosition);
      if (Cesium.defined(picked) && picked.id instanceof Cesium.Entity) {
        const entityId = String(picked.id.id);
        const [kind, ref] = entityId.split(/:(.*)/s);
        const hovered = kind.startsWith('alert') ? this.alertsById.get(ref) : undefined;
        const station = kind.startsWith('station') ? BASE_STATIONS.find((b) => b.code === ref) : undefined;
        if (hovered || station) {
          scene.canvas.style.cursor = 'pointer';
          this.callbacks.onHoverInfo?.({
            id: entityId,
            title: hovered ? `${hovered.title} · ${hovered.status}` : `${station!.code} · ${station!.name}`,
            subtitle: hovered
              ? `${hovered.area} · ${hovered.time.slice(11)}`
              : `跟踪目标 ${station!.targets} · 时延 ${station!.latency}ms`,
            risk: hovered ? (hovered.risk === 'mid' ? 'medium' : hovered.risk) : undefined,
            x: movement.endPosition.x,
            y: movement.endPosition.y,
          });
          return;
        }
        const targetId = entityId.replace(/^drop-/, '').replace(/^trail-/, '').replace(/^subbird-([^:]+):.*$/, '$1');
        const target = this.targetsById.get(targetId);
        if (target) {
          scene.canvas.style.cursor = 'pointer';
          this.callbacks.onHoverInfo?.({
            id: target.id,
            title: `${target.callsign} · ${target.name}`,
            subtitle: `${target.zone} · ${target.altitudeLabel}`,
            risk: target.risk,
            x: movement.endPosition.x,
            y: movement.endPosition.y,
          });
          return;
        }
        const devId = entityId.replace(/^dev-cone-/, '').replace(/^dev-ring-/, '');
        const dev = this.devicesById.get(devId);
        if (dev) {
          scene.canvas.style.cursor = 'pointer';
          this.callbacks.onHoverInfo?.({
            id: dev.id,
            title: `${dev.code} · ${dev.name}`,
            subtitle: `覆盖半径 ${dev.coverageRadiusM}m · 在线率 ${dev.uptimePct}%`,
            x: movement.endPosition.x,
            y: movement.endPosition.y,
          });
          return;
        }
      }
      scene.canvas.style.cursor = 'grab';
      this.callbacks.onHoverInfo?.(null);
    }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

    // Emit camera altitude/heading telemetry cleanly (throttled)
    let lastCamTs = 0;
    scene.camera.changed.addEventListener(() => {
      const now = performance.now();
      if (now - lastCamTs < 180 || this.destroyed) return;
      lastCamTs = now;
      this.emitCameraTelemetry();
    });
    this.emitCameraTelemetry();
  }

  private emitCameraTelemetry() {
    const Cesium = this.Cesium;
    const cam = this.viewer.camera;
    const alt = Math.max(0, Math.round(cam.positionCartographic?.height || 0));
    const headingDeg = ((Cesium.Math.toDegrees(cam.heading) % 360) + 360) % 360;
    const pitchDeg = Math.round(Cesium.Math.toDegrees(cam.pitch));
    const tierLabel =
      alt > 180000
        ? 'LEVEL 01 · 全球地球视角'
        : alt > 12000
        ? 'LEVEL 02 · 保山区域地形'
        : 'LEVEL 03 · 机场数字孪生';
    this.callbacks.onCameraTelemetry?.({
      altitudeM: alt,
      headingDeg: Math.round(headingDeg),
      pitchDeg,
      tierLabel,
    });
  }

  private buildRunwayAndTaxiways() {
    const Cesium = this.Cesium;
    const ds = this.layers.runway;
    const rwCanvas = createRunwayTextureCanvas();
    const halfLen = ZPBS_ARP.runwayLengthM / 2;
    const halfWid = ZPBS_ARP.runwayWidthM / 2;

    // Grounded airfield shoulder slab beneath runway + taxiways
    const apronPoly = [
      runwayToEnu(-95, -1290, 0),
      runwayToEnu(430, -1290, 0),
      runwayToEnu(430, 1290, 0),
      runwayToEnu(-95, 1290, 0),
    ].map((p) => {
      const g = enuToGeo(p);
      return Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 0.2);
    });
    ds.entities.add({
      id: 'airfield-base-slab',
      polygon: {
        hierarchy: new Cesium.PolygonHierarchy(apronPoly),
        material: Cesium.Color.fromCssColorString('#141c24').withAlpha(0.76),
        outline: true,
        outlineColor: Cesium.Color.fromCssColorString('#38bdf8').withAlpha(0.24),
        height: 0.2,
      },
    });

    // Runway 01/19 textured surface aligned via rotated rectangle
    const rwyCenter = enuToGeo({ east: 0, north: 0, up: 0.6 });
    const headingRad = Cesium.Math.toRadians(ZPBS_ARP.runwayHeadingDeg);

    // Concrete blast pads at both ends
    for (const endSign of [-1, 1]) {
      const bp = enuToGeo(runwayToEnu(0, endSign * (halfLen + 45), 0.45));
      ds.entities.add({
        id: `blast-pad-${endSign > 0 ? 'n' : 's'}`,
        position: Cesium.Cartesian3.fromDegrees(bp.lon, bp.lat, 0.45),
        orientation: Cesium.Transforms.headingPitchRollQuaternion(
          Cesium.Cartesian3.fromDegrees(bp.lon, bp.lat, 0.45),
          new Cesium.HeadingPitchRoll(headingRad, 0, 0)
        ),
        box: {
          dimensions: new Cesium.Cartesian3(halfWid * 2.2, 90, 0.6),
          material: Cesium.Color.fromCssColorString('#242f3c'),
        },
      });
    }

    // Main Runway 01/19 with high-res markings canvas
    ds.entities.add({
      id: 'runway-01-19',
      position: Cesium.Cartesian3.fromDegrees(rwyCenter.lon, rwyCenter.lat, 0.8),
      orientation: Cesium.Transforms.headingPitchRollQuaternion(
        Cesium.Cartesian3.fromDegrees(rwyCenter.lon, rwyCenter.lat, 0.8),
        new Cesium.HeadingPitchRoll(headingRad, 0, 0)
      ),
      plane: {
        plane: new Cesium.Plane(Cesium.Cartesian3.UNIT_Z, 0),
        dimensions: new Cesium.Cartesian2(halfWid * 2, ZPBS_ARP.runwayLengthM),
        material: new Cesium.ImageMaterialProperty({
          image: rwCanvas,
          transparent: false,
        }),
      },
    });

    // Parallel Taxiway A (East side of runway)
    const txCenter = enuToGeo(runwayToEnu(145, 0, 0.55));
    ds.entities.add({
      id: 'taxiway-alpha',
      position: Cesium.Cartesian3.fromDegrees(txCenter.lon, txCenter.lat, 0.55),
      orientation: Cesium.Transforms.headingPitchRollQuaternion(
        Cesium.Cartesian3.fromDegrees(txCenter.lon, txCenter.lat, 0.55),
        new Cesium.HeadingPitchRoll(headingRad, 0, 0)
      ),
      box: {
        dimensions: new Cesium.Cartesian3(24, 2240, 0.5),
        material: Cesium.Color.fromCssColorString('#25303d'),
      },
    });

    // Taxiway yellow centerline guidance
    const txLinePts = [runwayToEnu(145, -1100, 1.0), runwayToEnu(145, 1100, 1.0)].map((p) => {
      const g = enuToGeo(p);
      return Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 1.0);
    });
    ds.entities.add({
      id: 'taxiway-alpha-centerline',
      polyline: {
        positions: txLinePts,
        width: 2,
        material: Cesium.Color.fromCssColorString('#eab308').withAlpha(0.85),
      },
    });

    // Connector taxiways linking runway to parallel taxiway A
    for (const [idx, y] of [-1080, -560, 0, 580, 1080].entries()) {
      const connCenter = enuToGeo(runwayToEnu(72, y, 0.52));
      ds.entities.add({
        id: `taxi-conn-${idx}`,
        position: Cesium.Cartesian3.fromDegrees(connCenter.lon, connCenter.lat, 0.52),
        orientation: Cesium.Transforms.headingPitchRollQuaternion(
          Cesium.Cartesian3.fromDegrees(connCenter.lon, connCenter.lat, 0.52),
          new Cesium.HeadingPitchRoll(headingRad, 0, 0)
        ),
        box: {
          dimensions: new Cesium.Cartesian3(145, 22, 0.45),
          material: Cesium.Color.fromCssColorString('#283340'),
        },
      });
      // Amber taxi guidance line
      const g1 = enuToGeo(runwayToEnu(18, y, 1.05));
      const g2 = enuToGeo(runwayToEnu(145, y, 1.05));
      ds.entities.add({
        id: `taxi-conn-line-${idx}`,
        polyline: {
          positions: [
            Cesium.Cartesian3.fromDegrees(g1.lon, g1.lat, 1.05),
            Cesium.Cartesian3.fromDegrees(g2.lon, g2.lat, 1.05),
          ],
          width: 1.5,
          material: Cesium.Color.fromCssColorString('#eab308').withAlpha(0.72),
        },
      });
    }

    // Commercial Apron concrete slab with expansion-joint grid texture in front of T1 terminal
    const apronCanvas = createApronTextureCanvas();
    const apronCenter = enuToGeo(runwayToEnu(268, 0, 0.62));
    ds.entities.add({
      id: 'commercial-apron',
      position: Cesium.Cartesian3.fromDegrees(apronCenter.lon, apronCenter.lat, 0.62),
      orientation: Cesium.Transforms.headingPitchRollQuaternion(
        Cesium.Cartesian3.fromDegrees(apronCenter.lon, apronCenter.lat, 0.62),
        new Cesium.HeadingPitchRoll(headingRad, 0, 0)
      ),
      plane: {
        plane: new Cesium.Plane(Cesium.Cartesian3.UNIT_Z, 0),
        dimensions: new Cesium.Cartesian2(215, 760),
        material: new Cesium.ImageMaterialProperty({
          image: apronCanvas,
          repeat: new Cesium.Cartesian2(3, 10),
          transparent: false,
        }),
        outline: true,
        outlineColor: Cesium.Color.fromCssColorString('#7dd3fc').withAlpha(0.32),
      },
    });

    // PAPI 4-light visual approach slope indicator beside both runway thresholds
    for (const endSign of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const g = enuToGeo(runwayToEnu(-38 - k * 8.5, endSign * (halfLen - 260), 1.6));
        ds.entities.add({
          id: `papi-${endSign > 0 ? 'n' : 's'}-${k}`,
          position: Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 1.6),
          point: {
            pixelSize: 6.5,
            color:
              k < 2
                ? Cesium.Color.fromCssColorString('#ef4444')
                : Cesium.Color.fromCssColorString('#ffffff'),
            outlineColor: Cesium.Color.fromCssColorString('#050a12'),
            outlineWidth: 1,
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 6500),
          },
        });
      }
    }

    // Apron stand markings + labels (S01..S05)
    for (const stand of AIRPORT_STANDS) {
      const g = enuToGeo({ east: stand.east, north: stand.north, up: 1.2 });
      ds.entities.add({
        id: `stand-box-${stand.id}`,
        position: Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 1.2),
        orientation: Cesium.Transforms.headingPitchRollQuaternion(
          Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 1.2),
          new Cesium.HeadingPitchRoll(headingRad, 0, 0)
        ),
        plane: {
          plane: new Cesium.Plane(Cesium.Cartesian3.UNIT_Z, 0),
          dimensions: new Cesium.Cartesian2(56, 62),
          material: Cesium.Color.fromCssColorString('#38bdf8').withAlpha(0.08),
          outline: true,
          outlineColor: Cesium.Color.fromCssColorString('#eab308').withAlpha(0.7),
        },
        label: {
          text: stand.id,
          font: '600 10px "IBM Plex Mono", monospace',
          fillColor: Cesium.Color.fromCssColorString('#bae6fd'),
          outlineColor: Cesium.Color.fromCssColorString('#050a12'),
          outlineWidth: 2,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.CENTER,
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 4800),
        },
      });
    }

    // Approach Lighting System (ALS) north & south of Runway 01/19
    for (const endSign of [-1, 1]) {
      for (let i = 1; i <= 10; i++) {
        const y = endSign * (halfLen + i * 52);
        const g = enuToGeo(runwayToEnu(0, y, 2.2));
        ds.entities.add({
          id: `als-${endSign > 0 ? 'n' : 's'}-${i}`,
          position: Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 2.2),
          point: {
            pixelSize: i <= 3 ? 6 : 4,
            color:
              i <= 2
                ? Cesium.Color.fromCssColorString('#ef4444')
                : Cesium.Color.fromCssColorString('#fef08a'),
            outlineColor: Cesium.Color.fromCssColorString('#ffffff').withAlpha(0.45),
            outlineWidth: 1,
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 9000),
          },
        });
      }
    }

    // Runway edge lights
    for (let y = -halfLen; y <= halfLen; y += 150) {
      for (const side of [-1, 1]) {
        const g = enuToGeo(runwayToEnu(side * (halfWid + 4), y, 1.5));
        ds.entities.add({
          id: `rwy-edge-${side}-${y}`,
          position: Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 1.5),
          point: {
            pixelSize: 3.5,
            color:
              Math.abs(y) > halfLen - 350
                ? Cesium.Color.fromCssColorString('#fbbf24')
                : Cesium.Color.fromCssColorString('#e0f2fe'),
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 6500),
          },
        });
      }
    }
  }

  /** Real sculpted glTF 2.0 gull-wing T1 Terminal + boarding bridges + hyperbolic ATC Control Tower */
  private buildTerminalAndTower() {
    const Cesium = this.Cesium;
    const ds = this.layers.terminal;
    const headingRad = Cesium.Math.toRadians(ZPBS_ARP.runwayHeadingDeg);

    const tGeo = enuToGeo(runwayToEnu(404, 0, 0.4));
    const tPos = Cesium.Cartesian3.fromDegrees(tGeo.lon, tGeo.lat, 0.4);
    ds.entities.add({
      id: 't1-terminal-glb',
      position: tPos,
      orientation: this.getModelOrientation(tPos, ZPBS_ARP.runwayHeadingDeg),
      model: {
        uri: this.modelUrls.terminal,
        scale: 1.0,
        minimumPixelSize: 0,
      },
    });

    // Terminal floating landmark label
    const tLabelGeo = enuToGeo(runwayToEnu(404, 0, 52));
    ds.entities.add({
      id: 't1-label',
      position: Cesium.Cartesian3.fromDegrees(tLabelGeo.lon, tLabelGeo.lat, 52),
      label: {
        text: 'T1 航站楼',
        font: '600 11px "Noto Sans SC", sans-serif',
        fillColor: Cesium.Color.fromCssColorString('#e6f4ff'),
        outlineColor: Cesium.Color.fromCssColorString('#050b14'),
        outlineWidth: 3,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        showBackground: true,
        backgroundColor: Cesium.Color.fromCssColorString('#071324').withAlpha(0.76),
        backgroundPadding: new Cesium.Cartesian2(7, 3),
        pixelOffset: new Cesium.Cartesian2(0, -14),
        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 3400),
      },
    });

    // 5 Articulated Passenger Boarding Bridges connecting T1 concourse to stands S01..S05
    AIRPORT_STANDS.forEach((stand, idx) => {
      const y = -240 + idx * 120;
      const bGeo = enuToGeo(runwayToEnu(334, y, 7.2));
      const bPos = Cesium.Cartesian3.fromDegrees(bGeo.lon, bGeo.lat, 7.2);
      ds.entities.add({
        id: `jetbridge-${stand.id}`,
        position: bPos,
        orientation: Cesium.Transforms.headingPitchRollQuaternion(
          bPos,
          new Cesium.HeadingPitchRoll(headingRad, 0, 0)
        ),
        box: {
          dimensions: new Cesium.Cartesian3(54, 5.2, 3.8),
          material: Cesium.Color.fromCssColorString('#c7d6e6'),
          outline: true,
          outlineColor: Cesium.Color.fromCssColorString('#38bdf8').withAlpha(0.45),
        },
      });
      const rGeo = enuToGeo(runwayToEnu(360, y, 5.5));
      const rPos = Cesium.Cartesian3.fromDegrees(rGeo.lon, rGeo.lat, 5.5);
      ds.entities.add({
        id: `jetbridge-rotunda-${stand.id}`,
        position: rPos,
        cylinder: {
          length: 10.5,
          topRadius: 4.5,
          bottomRadius: 4.5,
          material: Cesium.Color.fromCssColorString('#9bb0c6'),
          outline: true,
          outlineColor: Cesium.Color.fromCssColorString('#e0f2fe').withAlpha(0.35),
        },
      });
      const cabGeo = enuToGeo(runwayToEnu(308, y, 5.2));
      ds.entities.add({
        id: `jetbridge-cab-${stand.id}`,
        position: Cesium.Cartesian3.fromDegrees(cabGeo.lon, cabGeo.lat, 5.2),
        box: {
          dimensions: new Cesium.Cartesian3(6.5, 6.2, 4.6),
          material: Cesium.Color.fromCssColorString('#24384e'),
          outline: true,
          outlineColor: Cesium.Color.fromCssColorString('#7dd3fc').withAlpha(0.55),
        },
      });
    });

    // Iconic 64m Hyperbolic ATC Control Tower GLB
    const towerBaseGeo = enuToGeo(runwayToEnu(368, 340, 0.4));
    const towerPos = Cesium.Cartesian3.fromDegrees(towerBaseGeo.lon, towerBaseGeo.lat, 0.4);
    ds.entities.add({
      id: 'atc-tower-glb',
      position: towerPos,
      orientation: this.getModelOrientation(towerPos, ZPBS_ARP.runwayHeadingDeg),
      model: {
        uri: this.modelUrls.tower,
        scale: 1.0,
      },
    });

    // Obstruction beacon glow + label
    const beaconGeo = enuToGeo(runwayToEnu(368, 340, 65.5));
    ds.entities.add({
      id: 'atc-beacon',
      position: Cesium.Cartesian3.fromDegrees(beaconGeo.lon, beaconGeo.lat, 65.5),
      point: {
        pixelSize: 8,
        color: Cesium.Color.fromCssColorString('#ef4444'),
        outlineColor: Cesium.Color.fromCssColorString('#fecaca'),
        outlineWidth: 2,
      },
      label: {
        text: 'ATC 塔台',
        font: '600 10px "Noto Sans SC", sans-serif',
        fillColor: Cesium.Color.fromCssColorString('#bae6fd'),
        outlineColor: Cesium.Color.fromCssColorString('#050b14'),
        outlineWidth: 2,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        pixelOffset: new Cesium.Cartesian2(32, -12),
        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 3600),
      },
    });
  }

  /** Maintenance Hangar, ARFF Fire Station, Fuel Depot & Parking Deck */
  private buildFacilitiesAndHangar() {
    const Cesium = this.Cesium;
    const ds = this.layers.facilities;

    const addFacilityGlb = (
      id: string,
      cross: number,
      along: number,
      modelKey: string,
      label?: string,
      labelOffsetY = -28,
      headingOffsetDeg = 0
    ) => {
      const g = enuToGeo(runwayToEnu(cross, along, 0.4));
      const pos = Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 0.4);
      ds.entities.add({
        id,
        position: pos,
        orientation: this.getModelOrientation(pos, ZPBS_ARP.runwayHeadingDeg + headingOffsetDeg),
        model: {
          uri: this.modelUrls[modelKey],
          scale: 1.0,
        },
        label: label
          ? {
              text: label,
              font: '500 10px "Noto Sans SC", sans-serif',
              fillColor: Cesium.Color.fromCssColorString('#cbd5e1'),
              outlineColor: Cesium.Color.fromCssColorString('#050a12'),
              outlineWidth: 2,
              style: Cesium.LabelStyle.FILL_AND_OUTLINE,
              pixelOffset: new Cesium.Cartesian2(0, labelOffsetY),
              distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 1650),
            }
          : undefined,
      });
    };

    // Main Barrel-Vault Maintenance Hangar GLB (South of Apron, bay facing west toward apron)
    addFacilityGlb('fac-hangar-main', 395, -620, 'hangar', '机务维修机库', -34, -90);
    // ARFF Fire & Rescue Station GLB (apparatus doors & watchtower facing west toward runway)
    addFacilityGlb('fac-fire-station', 402, -460, 'fire-station', '消防救援站', -30, 0);
    // Air Cargo Logistics Terminal GLB (North of ATC tower)
    addFacilityGlb('fac-cargo', 418, 495, 'cargo', '航空货运站', -30, 0);
    // Tiered Glass Operations Control Center GLB & Multi-Deck Solar Parking Deck GLB
    addFacilityGlb('fac-ops-hq', 505, 80, 'ops-hq', '运行控制中心', -32, 0);
    addFacilityGlb('fac-parking', 525, -140, 'parking', undefined);

    // Aviation Fuel Depot (3 cylindrical white tanks)
    for (let i = 0; i < 3; i++) {
      const g = enuToGeo(runwayToEnu(435, -830 + i * 42, 7.5));
      ds.entities.add({
        id: `fac-fuel-tank-${i}`,
        position: Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 7.5),
        cylinder: {
          length: 14,
          topRadius: 13,
          bottomRadius: 13,
          material: Cesium.Color.fromCssColorString('#c7d4e2'),
          outline: true,
          outlineColor: Cesium.Color.fromCssColorString('#f59e0b').withAlpha(0.55),
        },
        label:
          i === 1
            ? {
                text: '航空油库',
                font: '500 10px "Noto Sans SC", sans-serif',
                fillColor: Cesium.Color.fromCssColorString('#fde68a'),
                outlineColor: Cesium.Color.fromCssColorString('#050a12'),
                outlineWidth: 2,
                style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                pixelOffset: new Cesium.Cartesian2(0, -20),
                distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 1650),
              }
            : undefined,
      });
    }
  }

  private buildPerimeterAndRoads() {
    const Cesium = this.Cesium;
    const ds = this.layers.perimeter;
    const fencePts = [
      runwayToEnu(-330, -1380, 2),
      runwayToEnu(590, -1380, 2),
      runwayToEnu(615, 760, 2),
      runwayToEnu(490, 1380, 2),
      runwayToEnu(-330, 1380, 2),
      runwayToEnu(-330, -1380, 2),
    ].map((p) => {
      const g = enuToGeo(p);
      return Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 2.5);
    });

    ds.entities.add({
      id: 'airport-perimeter-fence',
      polyline: {
        positions: fencePts,
        width: 2.2,
        material: new Cesium.PolylineDashMaterialProperty({
          color: Cesium.Color.fromCssColorString('#38bdf8').withAlpha(0.75),
          dashLength: 14,
        }),
      },
    });

    // West & East perimeter patrol roads
    for (const [name, cross] of [
      ['west', -160],
      ['east', 205],
    ] as const) {
      const r1 = enuToGeo(runwayToEnu(cross, -1240, 0.8));
      const r2 = enuToGeo(runwayToEnu(cross, 1240, 0.8));
      ds.entities.add({
        id: `service-road-${name}`,
        polyline: {
          positions: [
            Cesium.Cartesian3.fromDegrees(r1.lon, r1.lat, 0.8),
            Cesium.Cartesian3.fromDegrees(r2.lon, r2.lat, 0.8),
          ],
          width: 3,
          material: Cesium.Color.fromCssColorString('#64748b').withAlpha(0.75),
        },
      });
    }

    // Approach highway feeding terminal east side
    const hwyPts = [
      runwayToEnu(570, -1100, 1),
      runwayToEnu(555, -180, 1),
      runwayToEnu(475, 0, 1),
      runwayToEnu(555, 220, 1),
      runwayToEnu(580, 920, 1),
    ].map((p) => {
      const g = enuToGeo(p);
      return Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 1.0);
    });
    ds.entities.add({
      id: 'terminal-access-road',
      polyline: {
        positions: hwyPts,
        width: 5,
        material: Cesium.Color.fromCssColorString('#334155').withAlpha(0.9),
      },
    });
  }

  private buildRiskZones() {
    const Cesium = this.Cesium;
    const ds = this.layers.riskZones;

    // North RWY 19 approach clearance funnel & bird high-risk intrusion corridor
    const northZonePts = [
      runwayToEnu(-130, 620, 0),
      runwayToEnu(130, 620, 0),
      runwayToEnu(420, 1780, 0),
      runwayToEnu(-420, 1780, 0),
    ].map((p) => {
      const g = enuToGeo(p);
      return Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 2);
    });
    ds.entities.add({
      id: 'risk-zone-north-bird',
      polygon: {
        hierarchy: new Cesium.PolygonHierarchy(northZonePts),
        material: Cesium.Color.fromCssColorString('#ef4444').withAlpha(0.16),
        outline: true,
        outlineColor: Cesium.Color.fromCssColorString('#ef4444').withAlpha(0.75),
        outlineWidth: 2,
        height: 2,
      },
    });

    // West UAV geofence warning buffer
    const westRing = buildRingPolygon(runwayToEnu(-520, 180, 0), 340, 32).map((g) =>
      Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 3)
    );
    ds.entities.add({
      id: 'risk-zone-west-uav',
      polygon: {
        hierarchy: new Cesium.PolygonHierarchy(westRing),
        material: Cesium.Color.fromCssColorString('#f59e0b').withAlpha(0.13),
        outline: true,
        outlineColor: Cesium.Color.fromCssColorString('#f59e0b').withAlpha(0.7),
        outlineWidth: 1.5,
        height: 3,
      },
    });

    // South wetland caution buffer
    const southRing = buildRingPolygon(runwayToEnu(-200, -1080, 0), 320, 28).map((g) =>
      Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 2)
    );
    ds.entities.add({
      id: 'risk-zone-south-wetland',
      polygon: {
        hierarchy: new Cesium.PolygonHierarchy(southRing),
        material: Cesium.Color.fromCssColorString('#f59e0b').withAlpha(0.1),
        outline: true,
        outlineColor: Cesium.Color.fromCssColorString('#f59e0b').withAlpha(0.55),
        height: 2,
      },
    });
  }

  private buildSensors() {
    const Cesium = this.Cesium;
    const ds = this.layers.sensors;
    for (const dev of INITIAL_DEVICES) {
      const g = enuToGeo({ east: dev.east, north: dev.north, up: dev.heightM });
      const baseColor =
        dev.status === 'online'
          ? Cesium.Color.fromCssColorString('#38bdf8')
          : Cesium.Color.fromCssColorString('#f59e0b');

      // Sculpted 3D Radar / EO Pedestal Tower GLB
      const towerPos = Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 0.4);
      ds.entities.add({
        id: dev.id,
        position: towerPos,
        orientation: this.getModelOrientation(towerPos, 0),
        model: {
          uri: dev.status === 'online' ? this.modelUrls['radar-online'] : this.modelUrls['radar-warn'],
          scale: Math.max(0.65, dev.heightM / 28),
        },
        label: {
          text: dev.code,
          font: '600 9px "IBM Plex Mono", monospace',
          fillColor: Cesium.Color.fromCssColorString('#bae6fd'),
          outlineColor: Cesium.Color.fromCssColorString('#050a12'),
          outlineWidth: 2,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          pixelOffset: new Cesium.Cartesian2(0, -34),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 2800),
        },
      });

      // Translucent coverage ring on ground
      ds.entities.add({
        id: `dev-ring-${dev.id}`,
        position: Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 1.5),
        ellipse: {
          semiMajorAxis: dev.coverageRadiusM * 0.45,
          semiMinorAxis: dev.coverageRadiusM * 0.45,
          material: baseColor.withAlpha(0.025),
          outline: true,
          outlineColor: baseColor.withAlpha(0.2),
          outlineWidth: 1.5,
          height: 1.5,
        },
      });
    }
  }

  private buildTargetsAndTrajectories() {
    const Cesium = this.Cesium;
    for (const target of INITIAL_TARGETS) {
      const layerKey =
        target.category === 'bird'
          ? 'birds'
          : target.category === 'aircraft'
          ? 'aircraft'
          : target.category === 'vehicle'
          ? 'vehicles'
          : target.category === 'personnel'
          ? 'personnel'
          : target.category === 'uav'
          ? 'birds' // keep UAV visible under dynamic airspace/threat monitoring
          : 'facilities';

      const ds = this.layers[layerKey];
      const initState = interpolateWaypoints(target.waypoints, DEFAULT_SIM_MINUTE, target.headingDeg);
      const pos = Cesium.Cartesian3.fromDegrees(initState.geo.lon, initState.geo.lat, initState.alt);
      const isSelected = target.id === this.selectedTargetId;
      const isHeroLabel =
        target.id === 'bird-flock-01' ||
        target.id === 'uav-01' ||
        target.id === 'ac-mu5723';

      const use3dModel =
        target.category === 'aircraft' ||
        target.category === 'vehicle' ||
        target.category === 'uav' ||
        target.category === 'bird';

      const modelUri =
        target.category === 'aircraft'
          ? target.callsign.startsWith('MU')
            ? this.modelUrls['ac-red']
            : target.callsign.startsWith('CA') || target.callsign.startsWith('3U')
            ? this.modelUrls['ac-amber']
            : target.callsign.startsWith('CZ')
            ? this.modelUrls['ac-blue']
            : this.modelUrls['ac-cyan']
          : target.category === 'vehicle'
          ? target.id.includes('arff')
            ? this.modelUrls['veh-fire']
            : target.id.includes('fuel')
            ? this.modelUrls['veh-fuel']
            : target.id.includes('fme')
            ? this.modelUrls['veh-follow']
            : this.modelUrls['veh-patrol']
          : target.category === 'uav'
          ? this.modelUrls.drone
          : target.risk === 'high'
          ? this.modelUrls['bird-high']
          : this.modelUrls['bird-med'];

      const modelScale =
        target.category === 'aircraft'
          ? 1.08
          : target.category === 'vehicle'
          ? 1.65
          : target.category === 'uav'
          ? 4.2
          : target.risk === 'high'
          ? 2.8
          : 1.5;

      const labelOffset =
        target.id === 'bird-flock-01'
          ? new Cesium.Cartesian2(-86, -44)
          : target.id === 'ac-mu5723'
          ? new Cesium.Cartesian2(82, -26)
          : new Cesium.Cartesian2(-64, -28);

      const entity = ds.entities.add({
        id: target.id,
        position: pos,
        orientation: use3dModel
          ? this.getModelOrientation(
              pos,
              initState.headingDeg,
              target.id === 'ac-mu5723' ? -4 : target.id === 'ac-ca4182' ? 9 : 0
            )
          : undefined,
        model: use3dModel
          ? {
              uri: modelUri,
              scale: modelScale,
              minimumPixelSize:
                target.category === 'aircraft'
                  ? 34
                  : target.category === 'vehicle'
                  ? 22
                  : target.category === 'uav'
                  ? 28
                  : target.risk === 'high'
                  ? 30
                  : 14,
              maximumScale: target.category === 'aircraft' ? 120 : 60,
            }
          : undefined,
        billboard: !use3dModel
          ? {
              image: getTargetIconDataUrl(target.category, target.risk, isSelected),
              width: 22,
              height: 22,
              verticalOrigin: Cesium.VerticalOrigin.CENTER,
              disableDepthTestDistance: Number.POSITIVE_INFINITY,
            }
          : {
              // Subtle marker visible only when zoomed far out (regional/global scale)
              image: getTargetIconDataUrl(target.category, target.risk, isSelected),
              width: target.risk === 'high' ? 32 : 20,
              height: target.risk === 'high' ? 32 : 20,
              verticalOrigin: Cesium.VerticalOrigin.CENTER,
              disableDepthTestDistance: Number.POSITIVE_INFINITY,
              distanceDisplayCondition: new Cesium.DistanceDisplayCondition(4200, Number.POSITIVE_INFINITY),
            },
        label: isHeroLabel
          ? {
              text:
                target.id === 'bird-flock-01'
                  ? 'FLK-N01  鸟群 ×38'
                  : target.id === 'ac-mu5723'
                  ? `${target.callsign}  进近 RWY19`
                  : 'UAV-X01  低空目标',
              font: '600 10.5px "Noto Sans SC", sans-serif',
              fillColor:
                target.risk === 'high'
                  ? Cesium.Color.fromCssColorString('#fecaca')
                  : target.risk === 'medium'
                  ? Cesium.Color.fromCssColorString('#fde68a')
                  : Cesium.Color.fromCssColorString('#e0f2fe'),
              showBackground: true,
              backgroundColor:
                target.risk === 'high'
                  ? Cesium.Color.fromCssColorString('#450a0a').withAlpha(0.90)
                  : target.risk === 'medium'
                  ? Cesium.Color.fromCssColorString('#451a03').withAlpha(0.88)
                  : Cesium.Color.fromCssColorString('#07172a').withAlpha(0.88),
              backgroundPadding: new Cesium.Cartesian2(7, 4),
              pixelOffset: labelOffset,
              disableDepthTestDistance: Number.POSITIVE_INFINITY,
              distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 18000),
            }
          : undefined,
      });
      this.targetEntities.set(target.id, entity);

      // Vertical altitude drop line for airborne objects
      if (target.altitudeMaxM > 20) {
        const dropLine = ds.entities.add({
          id: `drop-${target.id}`,
          polyline: {
            positions: [
              Cesium.Cartesian3.fromDegrees(initState.geo.lon, initState.geo.lat, 1),
              pos,
            ],
            width: target.risk === 'high' ? 1.8 : 1.0,
            material: new Cesium.PolylineDashMaterialProperty({
              color:
                target.risk === 'high'
                  ? Cesium.Color.fromCssColorString('#ef4444').withAlpha(0.65)
                  : target.category === 'aircraft'
                  ? Cesium.Color.fromCssColorString('#38bdf8').withAlpha(0.5)
                  : Cesium.Color.fromCssColorString('#f59e0b').withAlpha(0.45),
              dashLength: 10,
            }),
          },
        });
        this.targetDropLines.set(target.id, dropLine);
      }

      // Full 3D flight/movement trajectory polyline in `trajectories` layer
      if (target.waypoints.length >= 2) {
        const trajPositions = target.waypoints.map((w) => {
          const g = enuToGeo({ east: w.east, north: w.north, up: w.alt });
          return Cesium.Cartesian3.fromDegrees(g.lon, g.lat, Math.max(w.alt, 2));
        });
        const isMajor =
          target.id === 'ac-mu5723' ||
          target.id === 'ac-ca4182' ||
          target.id === 'bird-flock-01' ||
          target.id === 'bird-flock-02' ||
          target.id === 'uav-01';

        this.layers.trajectories.entities.add({
          id: `trail-${target.id}`,
          polyline: {
            positions: trajPositions,
            width: target.id === 'ac-mu5723' ? 3.2 : target.id === 'bird-flock-01' ? 2.6 : 1.6,
            material: isMajor
              ? new Cesium.PolylineDashMaterialProperty({
                  color:
                    target.category === 'bird'
                      ? Cesium.Color.fromCssColorString(target.risk === 'high' ? '#ef4444' : '#f59e0b').withAlpha(0.88)
                      : target.category === 'uav'
                      ? Cesium.Color.fromCssColorString('#f59e0b').withAlpha(0.82)
                      : Cesium.Color.fromCssColorString('#38bdf8').withAlpha(0.92),
                  dashLength: 16,
                })
              : Cesium.Color.fromCssColorString(
                  target.category === 'bird'
                    ? '#f87171'
                    : target.category === 'vehicle'
                    ? '#34d399'
                    : '#7dd3fc'
                ).withAlpha(0.32),
          },
        });
      }

      // Multi-bird 3D flock formation + volumetric crimson risk cone for high-risk bird intrusion
      if (target.id === 'bird-flock-01' || target.id === 'bird-flock-02') {
        const isHigh = target.id === 'bird-flock-01';
        const coneEntity = this.layers.birds.entities.add({
          id: `flock-cone-${target.id}`,
          position: Cesium.Cartesian3.fromDegrees(initState.geo.lon, initState.geo.lat, initState.alt / 2),
          cylinder: {
            length: Math.max(initState.alt, 120),
            topRadius: isHigh ? 195 : 130,
            bottomRadius: isHigh ? 38 : 28,
            material: Cesium.Color.fromCssColorString(isHigh ? '#ef4444' : '#f59e0b').withAlpha(
              isHigh ? 0.22 : 0.14
            ),
            outline: true,
            outlineColor: Cesium.Color.fromCssColorString(isHigh ? '#f87171' : '#fbbf24').withAlpha(0.55),
          },
        });
        this.flockConeEntities.set(target.id, coneEntity);

        // Sculpted 3D gliding birds flying in swirling formation inside the intrusion envelope
        const subCount = isHigh ? 14 : 7;
        for (let i = 0; i < subCount; i++) {
          const angle = (i / subCount) * Math.PI * 2;
          const r = 38 + (i % 4) * 32;
          const entity = this.layers.birds.entities.add({
            id: `subbird-${target.id}:${i}`,
            position: pos,
            orientation: this.getModelOrientation(pos, initState.headingDeg),
            model: {
              uri: isHigh ? this.modelUrls['bird-high'] : this.modelUrls['bird-med'],
              scale: isHigh ? 1.85 + (i % 3) * 0.35 : 1.45,
              minimumPixelSize: 12,
            },
          });
          this.birdSubEntities.push({
            flockId: target.id,
            entity,
            offsetEast: Math.cos(angle) * r,
            offsetNorth: Math.sin(angle) * r,
            offsetAlt: ((i % 3) - 1) * 34,
            phase: i * 0.85,
          });
        }
      }

      // Sensor tracking sightline for key targets
      if (target.sensorId && (target.risk === 'high' || target.risk === 'medium')) {
        const dev = this.devicesById.get(target.sensorId);
        if (dev) {
          const devGeo = enuToGeo({ east: dev.east, north: dev.north, up: dev.heightM });
          const line = this.layers.alerts.entities.add({
            id: `trackline-${target.id}`,
            polyline: {
              positions: [
                Cesium.Cartesian3.fromDegrees(devGeo.lon, devGeo.lat, dev.heightM),
                pos,
              ],
              width: 1.4,
              material: new Cesium.PolylineDashMaterialProperty({
                color: Cesium.Color.fromCssColorString(
                  target.risk === 'high' ? '#ef4444' : '#f59e0b'
                ).withAlpha(0.7),
                dashLength: 12,
              }),
            },
          });
          this.trackingLineEntities.set(target.id, line);
        }
      }
    }
  }

  /** 5G-A 通感基站：实体塔 + 旋转扫描扇面 + 扩散波纹 */
  private buildBaseStations() {
    const Cesium = this.Cesium;
    const ds = this.layers.sensors;
    const cyan = Cesium.Color.fromCssColorString('#4cc9ff');
    BASE_STATIONS.forEach((bs, idx) => {
      const g = schematicToGeo(bs.pos);
      const center = Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 0.5);
      const frame = Cesium.Transforms.eastNorthUpToFixedFrame(center);
      const radius = 420;
      const sector = () => {
        const t = (performance.now() / 1000) * 0.9 + idx * 2.1;
        const pts = [new Cesium.Cartesian3(0, 0, 3)];
        for (let i = 0; i <= 10; i++) {
          const a = -t + (i / 10) * 0.75;
          pts.push(new Cesium.Cartesian3(Math.cos(a) * radius, Math.sin(a) * radius, 3));
        }
        return new Cesium.PolygonHierarchy(
          pts.map((p) => Cesium.Matrix4.multiplyByPoint(frame, p, new Cesium.Cartesian3()))
        );
      };
      ds.entities.add({
        id: `station-sweep:${bs.code}`,
        polygon: {
          hierarchy: new Cesium.CallbackProperty(sector, false),
          material: cyan.withAlpha(0.16),
          perPositionHeight: true,
        },
      });
      const ring = Array.from({ length: 73 }, (_, i) => {
        const a = (i / 72) * Math.PI * 2;
        return Cesium.Matrix4.multiplyByPoint(
          frame,
          new Cesium.Cartesian3(Math.cos(a) * radius, Math.sin(a) * radius, 3),
          new Cesium.Cartesian3()
        );
      });
      ds.entities.add({
        id: `station-ring:${bs.code}`,
        polyline: { positions: ring, width: 1.2, material: cyan.withAlpha(0.45) },
      });
      ds.entities.add({
        id: `station:${bs.code}`,
        position: Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 34),
        polyline: {
          positions: [center, Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 34)],
          width: 3,
          material: new Cesium.PolylineGlowMaterialProperty({ color: cyan, glowPower: 0.25 }),
        },
        point: {
          pixelSize: 8,
          color: Cesium.Color.WHITE,
          outlineColor: cyan,
          outlineWidth: 3,
        },
        label: {
          text: `5G-A · ${bs.code.slice(-2)}`,
          font: '600 11px "Barlow Semi Condensed", sans-serif',
          fillColor: Cesium.Color.fromCssColorString('#d6f3ff'),
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#061426').withAlpha(0.82),
          backgroundPadding: new Cesium.Cartesian2(7, 4),
          pixelOffset: new Cesium.Cartesian2(0, -22),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 5200),
        },
      });
    });
  }

  /** 飞行区全息电子围栏 + 跑道辉光轮廓 */
  private buildHoloBoundary() {
    const Cesium = this.Cesium;
    const ds = this.layers.perimeter;
    const ring = (w: number, l: number, h: number) =>
      [
        [-w, -l],
        [w, -l],
        [w, l],
        [-w, l],
        [-w, -l],
      ].map(([x, y]) => {
        const g = enuToGeo(runwayToEnu(x + 40, y, h));
        return Cesium.Cartesian3.fromDegrees(g.lon, g.lat, h);
      });
    const positions = ring(540, 1420, 0);
    ds.entities.add({
      id: 'holo-wall',
      wall: {
        positions,
        minimumHeights: positions.map(() => 0),
        maximumHeights: positions.map(() => 36),
        material: Cesium.Color.fromCssColorString('#4cc9ff').withAlpha(0.07),
        outline: true,
        outlineColor: Cesium.Color.fromCssColorString('#4cc9ff').withAlpha(0.35),
      },
    });
    ds.entities.add({
      id: 'holo-runway',
      polyline: {
        positions: ring(30, 1205, 2).map((p) => p),
        width: 7,
        material: new Cesium.PolylineGlowMaterialProperty({
          color: Cesium.Color.fromCssColorString('#4cc9ff').withAlpha(0.7),
          glowPower: 0.18,
        }),
      },
    });
  }

  private alertPosition(alert: AlertItem, up: number) {
    const g = schematicToGeo(alert.pos, up);
    return this.Cesium.Cartesian3.fromDegrees(g.lon, g.lat, up);
  }

  /** 以后台告警数据为唯一来源重建三维告警信标 */
  public setAlerts(alerts: AlertItem[], selectedId: string | null) {
    if (this.destroyed) return;
    const Cesium = this.Cesium;
    const ds = this.layers.alerts;
    for (const id of this.alertEntityIds) ds.entities.removeById(id);
    this.alertEntityIds = [];
    this.alertsById.clear();
    const add = (e: CesiumNS.Entity.ConstructorOptions) => {
      ds.entities.add(e);
      this.alertEntityIds.push(String(e.id));
    };

    alerts.forEach((alert, idx) => {
      this.alertsById.set(alert.id, alert);
      const sel = alert.id === selectedId;
      const color = Cesium.Color.fromCssColorString(alert.closed ? '#6f86a6' : RISK_COLOR[alert.risk]);
      const top = alert.altitude ?? (alert.closed ? 30 : alert.risk === 'high' ? 110 : 70);
      const base = this.alertPosition(alert, 4);
      const head = this.alertPosition(alert, top);
      const radius = alert.risk === 'high' ? 90 : 60;

      if (!alert.closed) {
        add({
          id: `alert-zone:${alert.id}`,
          position: base,
          ellipse: {
            semiMajorAxis: radius,
            semiMinorAxis: radius,
            material: color.withAlpha(sel ? 0.26 : 0.12),
            outline: true,
            outlineColor: color.withAlpha(0.85),
            height: 4,
          },
        });
        add({
          id: `alert-pulse:${alert.id}`,
          position: head,
          billboard: {
            image: ringImage(RISK_COLOR[alert.risk]),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
            scale: new Cesium.CallbackProperty(
              () => 0.35 + ((performance.now() / 1600 + idx * 0.17) % 1) * 0.75,
              false
            ),
            color: new Cesium.CallbackProperty(
              () => Cesium.Color.WHITE.withAlpha(1 - ((performance.now() / 1600 + idx * 0.17) % 1)),
              false
            ),
          },
        });
      }

      add({
        id: `alert:${alert.id}`,
        position: head,
        polyline: {
          positions: [base, head],
          width: sel ? 7 : alert.closed ? 1 : 4,
          material: new Cesium.PolylineGlowMaterialProperty({ color, glowPower: 0.22 }),
        },
        billboard: {
          image: markerImage(alert.closed ? '#6f86a6' : RISK_COLOR[alert.risk], sel),
          scale: sel ? 0.72 : alert.closed ? 0.32 : 0.5,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        label: sel
          ? {
              text: `${alert.title} · ${alert.status}\n${alert.area}`,
              font: '600 12px "PingFang SC", "Microsoft YaHei", sans-serif',
              fillColor: Cesium.Color.WHITE,
              showBackground: true,
              backgroundColor: Cesium.Color.fromCssColorString('#07162a').withAlpha(0.92),
              backgroundPadding: new Cesium.Cartesian2(10, 7),
              pixelOffset: new Cesium.Cartesian2(0, -48),
              disableDepthTestDistance: Number.POSITIVE_INFINITY,
            }
          : undefined,
      });
    });
  }

  public focusAlert(alertId: string) {
    const alert = this.alertsById.get(alertId);
    if (!alert || this.destroyed) return;
    const Cesium = this.Cesium;
    this.cancelTour();
    this.viewer.trackedEntity = undefined;
    this.trackedTargetId = null;
    this.viewer.camera.flyToBoundingSphere(
      new Cesium.BoundingSphere(this.alertPosition(alert, (alert.altitude ?? 20) * 0.6), 60),
      {
        offset: new Cesium.HeadingPitchRange(Cesium.Math.toRadians(318), Cesium.Math.toRadians(-31), 920),
        duration: 1.5,
      }
    );
  }

  public focusStation(code: string) {
    const bs = BASE_STATIONS.find((b) => b.code === code);
    if (!bs || this.destroyed) return;
    const Cesium = this.Cesium;
    this.cancelTour();
    this.viewer.trackedEntity = undefined;
    const g = schematicToGeo(bs.pos);
    this.viewer.camera.flyToBoundingSphere(
      new Cesium.BoundingSphere(Cesium.Cartesian3.fromDegrees(g.lon, g.lat, 20), 200),
      {
        offset: new Cesium.HeadingPitchRange(Cesium.Math.toRadians(325), Cesium.Math.toRadians(-36), 1300),
        duration: 1.4,
      }
    );
  }

  public updateDynamicPositions(simMinute: number) {
    const Cesium = this.Cesium;
    if (this.destroyed) return;
    this.currentSimMinute = simMinute;

    for (const target of INITIAL_TARGETS) {
      const entity = this.targetEntities.get(target.id);
      if (!entity) continue;
      const st = interpolateWaypoints(target.waypoints, simMinute, target.headingDeg);
      const pos = Cesium.Cartesian3.fromDegrees(st.geo.lon, st.geo.lat, st.alt);
      entity.position = new Cesium.ConstantPositionProperty(pos);

      if (entity.model) {
        entity.orientation = new Cesium.ConstantProperty(
          this.getModelOrientation(
            pos,
            st.headingDeg,
            target.id === 'ac-mu5723' ? -4 : target.id === 'ac-ca4182' ? 9 : 0
          )
        );
      }

      if (entity.label && target.id === 'ac-mu5723') {
        entity.label.text = new Cesium.ConstantProperty(
          `航班 ${target.callsign}\nH: ${Math.round(st.alt)}m  V: ${Math.round(st.speedMps * 3.6)}km/h`
        );
      }

      const dropLine = this.targetDropLines.get(target.id);
      if (dropLine?.polyline) {
        dropLine.polyline.positions = new Cesium.ConstantProperty([
          Cesium.Cartesian3.fromDegrees(st.geo.lon, st.geo.lat, 1),
          pos,
        ]);
      }

      const cone = this.flockConeEntities.get(target.id);
      if (cone) {
        cone.position = new Cesium.ConstantPositionProperty(
          Cesium.Cartesian3.fromDegrees(st.geo.lon, st.geo.lat, st.alt / 2)
        );
      }

      const trackLine = this.trackingLineEntities.get(target.id);
      if (trackLine?.polyline && target.sensorId) {
        const dev = this.devicesById.get(target.sensorId);
        if (dev) {
          const devGeo = enuToGeo({ east: dev.east, north: dev.north, up: dev.heightM });
          trackLine.polyline.positions = new Cesium.ConstantProperty([
            Cesium.Cartesian3.fromDegrees(devGeo.lon, devGeo.lat, dev.heightM),
            pos,
          ]);
        }
      }
    }

    // Animate flock satellite birds in gentle swirling motion
    const phaseTime = simMinute * 0.85;
    for (const sub of this.birdSubEntities) {
      const parent = this.targetsById.get(sub.flockId);
      if (!parent) continue;
      const st = interpolateWaypoints(parent.waypoints, simMinute, parent.headingDeg);
      const dx = sub.offsetEast + Math.sin(phaseTime + sub.phase) * 26;
      const dy = sub.offsetNorth + Math.cos(phaseTime * 1.2 + sub.phase) * 22;
      const dz = sub.offsetAlt + Math.sin(phaseTime * 1.6 + sub.phase) * 14;
      const g = enuToGeo({ east: st.east + dx, north: st.north + dy, up: Math.max(25, st.alt + dz) });
      const birdPos = Cesium.Cartesian3.fromDegrees(g.lon, g.lat, g.alt);
      sub.entity.position = new Cesium.ConstantPositionProperty(birdPos);
      sub.entity.orientation = new Cesium.ConstantProperty(
        this.getModelOrientation(
          birdPos,
          st.headingDeg + Math.cos(phaseTime + sub.phase) * 28,
          Math.sin(phaseTime * 1.6 + sub.phase) * 8,
          Math.sin(phaseTime * 1.2 + sub.phase) * 18
        )
      );
    }

    if (this.trackedTargetId) {
      const tracked = this.targetEntities.get(this.trackedTargetId);
      if (tracked && this.viewer.trackedEntity !== tracked) {
        this.viewer.trackedEntity = tracked;
      }
    }
  }

  public setSelectedTarget(targetId: string | null) {
    const Cesium = this.Cesium;
    if (this.selectedTargetId && this.targetEntities.has(this.selectedTargetId)) {
      const prev = this.targetsById.get(this.selectedTargetId);
      const prevEnt = this.targetEntities.get(this.selectedTargetId);
      if (prev && prevEnt?.billboard) {
        prevEnt.billboard.image = new Cesium.ConstantProperty(
          getTargetIconDataUrl(prev.category, prev.risk, false)
        );
      }
    }
    this.selectedTargetId = targetId;
    if (targetId && this.targetEntities.has(targetId)) {
      const next = this.targetsById.get(targetId);
      const nextEnt = this.targetEntities.get(targetId);
      if (next && nextEnt?.billboard) {
        nextEnt.billboard.image = new Cesium.ConstantProperty(
          getTargetIconDataUrl(next.category, next.risk, true)
        );
      }
    }
  }

  public setLayerVisibility(layers: Record<LayerKey, boolean>) {
    if (this.destroyed) return;
    (Object.keys(layers) as LayerKey[]).forEach((key) => {
      if (this.layers[key]) {
        this.layers[key].show = layers[key];
      }
    });
  }

  public setSceneMode(mode: SceneViewMode) {
    if (this.destroyed) return;
    this.viewer.trackedEntity = undefined;
    this.trackedTargetId = null;
    if (mode === '2D') {
      this.viewer.scene.morphTo2D(0.9);
    } else if (mode === '2.5D') {
      this.viewer.scene.morphToColumbusView(0.9);
    } else {
      this.viewer.scene.morphTo3D(0.9);
    }
  }

  public setImageryMode(mode: ImageryMode) {
    if (this.destroyed) return;
    const provider = createImageryProvider(mode);
    if (this.baseImageryLayer) {
      this.viewer.imageryLayers.remove(this.baseImageryLayer, true);
    }
    this.baseImageryLayer = this.viewer.imageryLayers.addImageryProvider(provider, 0);
    if (mode === 'dark') {
      this.baseImageryLayer.brightness = 1.15;
      this.baseImageryLayer.contrast = 1.18;
    } else if (mode === 'satellite') {
      this.baseImageryLayer.brightness = 0.7;
      this.baseImageryLayer.contrast = 1.24;
      this.baseImageryLayer.saturation = 0.36;
      this.baseImageryLayer.gamma = 0.94;
    }
    provider.errorEvent.addEventListener(() => {
      if (!this.destroyed) {
        this.callbacks.onImageryError?.('当前在线底图不可达，已保持本地可用视图');
      }
    });
  }

  public setAtmosphereEnabled(enabled: boolean) {
    if (this.destroyed) return;
    if (this.viewer.scene.skyAtmosphere) {
      this.viewer.scene.skyAtmosphere.show = enabled;
    }
    this.viewer.scene.fog.enabled = enabled;
  }

  public setFollowTarget(targetId: string | null) {
    if (this.destroyed) return;
    this.trackedTargetId = targetId;
    if (!targetId) {
      this.viewer.trackedEntity = undefined;
      return;
    }
    const entity = this.targetEntities.get(targetId);
    if (entity) {
      this.viewer.trackedEntity = entity;
    }
  }

  public focusTarget(targetId: string, instant = false) {
    const Cesium = this.Cesium;
    if (this.destroyed) return;
    const target = this.targetsById.get(targetId);
    if (!target) return;
    this.cancelTour();
    this.viewer.trackedEntity = undefined;
    this.trackedTargetId = null;
    this.setSelectedTarget(targetId);
    const st = interpolateWaypoints(target.waypoints, this.currentSimMinute, target.headingDeg);
    const range =
      target.id === 'bird-flock-01'
        ? 1150
        : target.category === 'aircraft'
        ? 1050
        : target.category === 'uav'
        ? 720
        : 650;
    const dest = Cesium.Cartesian3.fromDegrees(st.geo.lon, st.geo.lat, Math.max(st.alt, 8));
    this.viewer.camera.flyToBoundingSphere(new Cesium.BoundingSphere(dest, range * 0.25), {
      offset: new Cesium.HeadingPitchRange(
        Cesium.Math.toRadians(target.id === 'bird-flock-01' ? 235 : 220),
        Cesium.Math.toRadians(-32),
        range
      ),
      duration: instant ? 0 : 1.35,
    });
  }

  public focusDevice(deviceId: string) {
    const Cesium = this.Cesium;
    if (this.destroyed) return;
    const dev = this.devicesById.get(deviceId);
    if (!dev) return;
    this.cancelTour();
    this.viewer.trackedEntity = undefined;
    const g = enuToGeo({ east: dev.east, north: dev.north, up: dev.heightM });
    const dest = Cesium.Cartesian3.fromDegrees(g.lon, g.lat, dev.heightM);
    this.viewer.camera.flyToBoundingSphere(new Cesium.BoundingSphere(dest, 120), {
      offset: new Cesium.HeadingPitchRange(
        Cesium.Math.toRadians(225),
        Cesium.Math.toRadians(-34),
        680
      ),
      duration: 1.2,
    });
  }

  public resetNorth() {
    if (this.destroyed) return;
    const cam = this.viewer.camera;
    cam.flyTo({
      destination: cam.positionWC.clone(),
      orientation: {
        heading: 0,
        pitch: cam.pitch,
        roll: 0,
      },
      duration: 0.8,
    });
  }

  public flyToPreset(preset: CameraPresetKey, instant = false) {
    const Cesium = this.Cesium;
    if (this.destroyed) return;
    this.cancelTour();
    this.viewer.trackedEntity = undefined;
    this.trackedTargetId = null;
    const duration = instant ? 0 : 1.5;

    const targetView = (
      lon: number,
      lat: number,
      alt: number,
      headingDeg: number,
      pitchDeg: number
    ) => {
      this.viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(lon, lat, alt),
        orientation: {
          heading: Cesium.Math.toRadians(headingDeg),
          pitch: Cesium.Math.toRadians(pitchDeg),
          roll: 0,
        },
        duration,
      });
    };

    switch (preset) {
      case 'global':
        targetView(99.16833, 25.05333, 14500000, 0, -90);
        break;
      case 'regional':
        targetView(99.16833, 24.84, 34000, 4, -46);
        break;
      case 'overview':
        // Sweeping aerospace hero angle showing terminal east, runway center, north bird zone, and valley backdrop
        targetView(99.1935, 25.0372, 1500, 315, -27);
        break;
      case 'runway':
        targetView(99.1665, 25.0385, 340, 14, -15);
        break;
      case 'terminal': {
        // Airside west-southwest hero framing: apron stands, parked A320s, boarding bridges, gull-wing T1 facade & ATC tower
        const camGeo = enuToGeo(runwayToEnu(-75, -350, 182));
        targetView(camGeo.lon, camGeo.lat, camGeo.alt, 57, -17);
        break;
      }
      case 'birds':
        this.focusTarget('bird-flock-01', instant);
        break;
    }
  }

  /** Plays the continuous 3-tier cinematic flight: Level 01 Earth -> Level 02 Baoshan -> Level 03 Airport */
  public playGlobalToAirportTour() {
    if (this.destroyed) return;
    this.cancelTour();
    this.flyToPreset('global', false);
    const t1 = window.setTimeout(() => {
      if (!this.destroyed) this.flyToPreset('regional', false);
    }, 2200);
    const t2 = window.setTimeout(() => {
      if (!this.destroyed) this.flyToPreset('overview', false);
    }, 4500);
    this.tourTimerIds.push(t1, t2);
  }

  private cancelTour() {
    for (const id of this.tourTimerIds) {
      window.clearTimeout(id);
    }
    this.tourTimerIds = [];
  }

  public destroy() {
    this.destroyed = true;
    this.cancelTour();
    this.handler.destroy();
    if (!this.viewer.isDestroyed()) {
      this.viewer.destroy();
    }
    for (const url of this.blobUrlsToRevoke) {
      URL.revokeObjectURL(url);
    }
    this.blobUrlsToRevoke.length = 0;
  }
}

function createImageryProvider(mode: ImageryMode): CesiumNS.ImageryProvider {
  const Cesium = getCesium();
  if (mode === 'offline') {
    return new Cesium.SingleTileImageryProvider({
      url: createOfflineEarthDataUrl(),
      rectangle: Cesium.Rectangle.fromDegrees(-180, -90, 180, 90),
    });
  }
  if (mode === 'dark') {
    return new Cesium.UrlTemplateImageryProvider({
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      credit: 'Esri Dark Gray Canvas',
      maximumLevel: 16,
    });
  }
  return new Cesium.UrlTemplateImageryProvider({
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    credit: 'Esri World Imagery',
    maximumLevel: 18,
  });
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
    if (!gl) return true;
    const ext = (gl as WebGLRenderingContext).getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const renderer = String((gl as WebGLRenderingContext).getParameter(ext.UNMASKED_RENDERER_WEBGL));
    return /swiftshader|llvmpipe|software/i.test(renderer);
  } catch {
    return false;
  }
}

const imageCache = new Map<string, string>();
function drawImage(key: string, size: number, paint: (c: CanvasRenderingContext2D) => void) {
  let url = imageCache.get(key);
  if (!url) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    paint(canvas.getContext('2d')!);
    url = canvas.toDataURL();
    imageCache.set(key, url);
  }
  return url;
}

function ringImage(color: string) {
  return drawImage(`ring${color}`, 96, (c) => {
    c.strokeStyle = color;
    c.lineWidth = 4;
    c.beginPath();
    c.arc(48, 48, 44, 0, Math.PI * 2);
    c.stroke();
  });
}

function markerImage(color: string, selected: boolean) {
  return drawImage(`mk${color}${selected}`, 64, (c) => {
    c.translate(32, 32);
    if (selected) {
      c.strokeStyle = '#ffffff';
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(0, 0, 29, 0, Math.PI * 2);
      c.stroke();
    }
    c.rotate(Math.PI / 4);
    c.fillStyle = 'rgba(5,14,28,0.92)';
    c.fillRect(-16, -16, 32, 32);
    c.strokeStyle = color;
    c.lineWidth = 4;
    c.strokeRect(-16, -16, 32, 32);
    c.fillStyle = color;
    c.fillRect(-7, -7, 14, 14);
  });
}
