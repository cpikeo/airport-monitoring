import test from 'node:test';
import assert from 'node:assert/strict';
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
} from './airportModels';

function assertValidGlb(buf: ArrayBuffer, name: string) {
  const dv = new DataView(buf);
  const magic = dv.getUint32(0, true);
  const version = dv.getUint32(4, true);
  const totalLen = dv.getUint32(8, true);

  assert.equal(magic, 0x46546c67, `${name}: invalid GLB magic`);
  assert.equal(version, 2, `${name}: must be glTF version 2`);
  assert.equal(totalLen, buf.byteLength, `${name}: total byte length mismatch`);
  assert.equal(totalLen % 4, 0, `${name}: GLB must be 4-byte aligned`);

  const jsonLen = dv.getUint32(12, true);
  const jsonType = dv.getUint32(16, true);
  assert.equal(jsonType, 0x4e4f534a, `${name}: first chunk must be JSON`);

  const jsonText = new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen));
  const gltf = JSON.parse(jsonText) as {
    asset: { version: string };
    meshes: Array<{ primitives: Array<{ indices: number }> }>;
    materials: unknown[];
    buffers: Array<{ byteLength: number }>;
  };
  assert.equal(gltf.asset.version, '2.0', `${name}: asset version must be 2.0`);
  assert.ok(gltf.meshes[0].primitives.length > 0, `${name}: must contain mesh primitives`);
  assert.ok(gltf.materials.length > 0, `${name}: must define materials`);

  const binOffset = 20 + jsonLen;
  const binLen = dv.getUint32(binOffset, true);
  const binType = dv.getUint32(binOffset + 4, true);
  assert.equal(binType, 0x004e4942, `${name}: second chunk must be BIN`);
  assert.equal(binLen, gltf.buffers[0].byteLength, `${name}: buffer byteLength mismatch`);
}

test('all procedural airport GLB 3D models produce valid binary glTF 2.0 files', () => {
  assertValidGlb(buildAircraftGlb(), 'aircraft');
  assertValidGlb(buildTerminalGlb(), 'terminal');
  assertValidGlb(buildControlTowerGlb(), 'controlTower');
  assertValidGlb(buildHangarGlb(), 'hangar');
  assertValidGlb(buildOpsCenterGlb(), 'opsCenter');
  assertValidGlb(buildParkingDeckGlb(), 'parkingDeck');
  assertValidGlb(buildFireStationGlb(), 'fireStation');
  assertValidGlb(buildCargoTerminalGlb(), 'cargoTerminal');
  assertValidGlb(buildVehicleGlb('fire'), 'vehicleFire');
  assertValidGlb(buildVehicleGlb('fuel'), 'vehicleFuel');
  assertValidGlb(buildVehicleGlb('patrol'), 'vehiclePatrol');
  assertValidGlb(buildDroneGlb(), 'drone');
  assertValidGlb(buildBirdGlb(true), 'birdHigh');
  assertValidGlb(buildRadarTowerGlb(true), 'radarTower');
});
