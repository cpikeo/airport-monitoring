import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ZPBS_ARP,
  assessBirdIntrusionRisk,
  computeBearingDeg,
  distanceMeters2D,
  enuToGeo,
  formatSimTime,
  geoToEnu,
  interpolateWaypoints,
  nextDisposalStage,
  runwayToEnu,
  summarizeTargets,
} from './geospatial';
import { INITIAL_TARGETS } from '../data/baoshanAirport';

test('enuToGeo and geoToEnu round-trip accurately at Baoshan Airport', () => {
  const original = { east: 350, north: -420, up: 125 };
  const geo = enuToGeo(original);
  const back = geoToEnu(geo);
  assert.ok(Math.abs(back.east - original.east) < 0.01);
  assert.ok(Math.abs(back.north - original.north) < 0.01);
  assert.equal(back.up, 125);
});

test('runwayToEnu preserves runway distance length', () => {
  const northThreshold = runwayToEnu(0, ZPBS_ARP.runwayLengthM / 2, 0);
  const southThreshold = runwayToEnu(0, -ZPBS_ARP.runwayLengthM / 2, 0);
  const length = distanceMeters2D(northThreshold, southThreshold);
  assert.ok(Math.abs(length - 2400) < 0.1);
});

test('computeBearingDeg returns expected cardinal bearings', () => {
  assert.equal(Math.round(computeBearingDeg({ east: 0, north: 0 }, { east: 0, north: 100 })), 0);
  assert.equal(Math.round(computeBearingDeg({ east: 0, north: 0 }, { east: 100, north: 0 })), 90);
  assert.equal(Math.round(computeBearingDeg({ east: 0, north: 0 }, { east: 0, north: -100 })), 180);
});

test('interpolateWaypoints interpolates position, altitude, and speed smoothly', () => {
  const state = interpolateWaypoints(
    [
      { minute: 0, east: 0, north: 0, alt: 100, speedMps: 10 },
      { minute: 10, east: 100, north: 200, alt: 300, speedMps: 30 },
    ],
    5
  );
  assert.equal(state.east, 50);
  assert.equal(state.north, 100);
  assert.equal(state.alt, 200);
  assert.equal(state.speedMps, 20);
});

test('assessBirdIntrusionRisk flags high risk flock inside north approach funnel', () => {
  const insideNorth = runwayToEnu(-90, 990, 260);
  const highRes = assessBirdIntrusionRisk(insideNorth, 38);
  assert.equal(highRes.risk, 'high');

  const farAway = runwayToEnu(1200, 300, 800);
  const lowRes = assessBirdIntrusionRisk(farAway, 4);
  assert.equal(lowRes.risk, 'low');
});

test('summarizeTargets matches the 32-target inventory breakdown', () => {
  const summary = summarizeTargets(INITIAL_TARGETS);
  assert.equal(summary.total, 32);
  assert.equal(summary.byCategory.bird, 14);
  assert.equal(summary.byCategory.uav, 1);
  assert.equal(summary.byCategory.aircraft, 8);
  assert.equal(summary.byCategory.vehicle, 5);
  assert.equal(summary.byCategory.personnel, 2);
  assert.equal(summary.byCategory.other, 2);
  assert.equal(summary.byRisk.high, 1);
});

test('formatSimTime and nextDisposalStage behave deterministically', () => {
  assert.equal(formatSimTime(9, 84.6), '10:24:36');
  assert.equal(nextDisposalStage('detected'), 'identified');
  assert.equal(nextDisposalStage('reviewed'), 'reviewed');
});
