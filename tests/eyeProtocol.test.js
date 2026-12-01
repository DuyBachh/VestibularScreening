import assert from 'node:assert/strict';
import test from 'node:test';
import { cueSequence, stimulusAt, stimulusGeometryMetrics } from '../web/eye-camera/protocol.mjs';
import { cameraQuality } from '../web/eye-camera/quality.mjs';
import { oknMotionPlan } from '../src/features/tests/oknMotion.js';
import { gazeCueAt } from '../src/features/tests/gazeCue.js';
import { saccadeDwellMs } from '../src/features/tests/saccadeCue.js';
import { testDurationMs } from '../src/features/tests/testDuration.js';
import { countCatchUpSaccades, scoreTransition, transitionMetrics, pursuitMetrics, oknMetrics, gazeMetrics } from '../web/eye-camera/metrics.mjs';
import { eyeMeasurementCompleteness, eyeResultRows, eyeRetakeReason, readEyeResult } from '../src/features/tests/eyeResult.js';
import { compareEyeMetrics, comparisonTimeline } from '../src/features/tests/eyeComparison.js';
import { angularCalibration, calibrationIssue, calibrationPoint, chooseVerticalEye, measuredGeometry } from '../web/eye-camera/calibration.mjs';

test('target settings use measured geometry and stay separate from eye measurements', () => {
  const geometry = { distance: 35, size: 10 };
  const metrics = stimulusGeometryMetrics('smooth-pursuit', geometry, 400);
  assert.deepEqual(metrics, { stimulusHorizontalAmplitude: 5.71, stimulusPursuitSpeed: 3.81 });
  assert.deepEqual(stimulusGeometryMetrics('okn', geometry, 400), { stimulusOknCenterSpeed: 1.23 });
  assert.deepEqual(stimulusGeometryMetrics('vertical-saccades', null, 400), {});
  assert.deepEqual(stimulusGeometryMetrics('gaze-evoked', null, 400, geometry), { stimulusVerticalAmplitude: 5.71 });
  const eyeResult = { total: 10, valid: 9, latencyMs: null, validCues: 0, cues: 0, metrics };
  const saved = readEyeResult(eyeResult);
  assert.deepEqual(saved, eyeResult);
  assert(eyeResultRows(saved, 'en', 'smooth-pursuit').some(([label, value]) => label === 'Horizontal target eccentricity' && value === '5.71°'));
  const { catalog } = compareEyeMetrics([{ id: 'record', status: 'completed', test_id: 'smooth-pursuit', eye_result: JSON.stringify(saved) }], 'en');
  assert(!catalog.some(([key]) => key.startsWith('stimulus')));
});

test('comparison timeline retains selected older sessions and gaps without duplicating recent rows', () => {
  const earlier = { id: 'selected-old', ended_at: '2026-11-01T00:00:00Z' };
  const gap = { id: 'no-measurement', ended_at: '2026-11-02T00:00:00Z' };
  const later = { id: 'selected-recent', ended_at: '2026-11-03T00:00:00Z' };
  assert.deepEqual(comparisonTimeline([later, gap], earlier, later), [earlier, gap, later]);
  assert.deepEqual(comparisonTimeline([], earlier, later), [earlier, later]);
});

test('camera quality tolerates one bad anchor and warns on repeated movement or low light', () => {
  const frames = Array.from({ length: 8 }, (_, index) => ({
    time: index * 100, both: true, light: .5, anchor: { x: .5, y: .5 },
  }));
  const displace = (frame, index) => ({ ...frame, anchor: { x: index >= 5 ? .58 : .5, y: .5 } });
  assert.equal(cameraQuality(frames.map((frame, index) => index === 5 ? displace(frame, index) : frame), 700).stable, true);
  const moved = cameraQuality(frames.map(displace), 700);
  assert.equal(moved.moved, true);
  assert.equal(moved.stable, false);
  assert.equal(cameraQuality(frames.map(frame => ({ ...frame, light: .1 })), 700).dark, true);
});

test('Anti-Saccade shows optional horizontal calibration without a saccade peak metric', () => {
  const result = { total: 60, valid: 55, latencyMs: null, validCues: 0, cues: 0, metrics: { responseAccuracy: 60 } };
  const calibration = 'Angular calibration check';
  assert(!eyeResultRows(result, 'en', 'anti-saccade').some(([label]) => label === calibration));
  const rows = Object.fromEntries(eyeResultRows({ ...result, metrics: { ...result.metrics, angleAccepted: 1, angleCheckError: 1.5 } }, 'en', 'anti-saccade'));
  assert.equal(rows[calibration], 'Passed');
  assert.equal(rows['Check-point error'], '1.5°');
  assert(!Object.hasOwn(rows, 'Estimated mean peak speed'));
});

test('result summary counts zero as a measurement and excludes coverage and optional calibration', () => {
  const result = { total: 60, valid: 55, latencyMs: null, validCues: 0, cues: 0 };
  assert.deepEqual(eyeMeasurementCompleteness({ ...result, metrics: {
    hold0: 90, hold1: 85, asymmetry: 0, oknGain: null, angleAccepted: 1, oknAngularSpeed: 2,
  } }, 'okn'), { available: 1, expected: 5 });
  assert.deepEqual(eyeMeasurementCompleteness({ ...result, latencyMs: 140 }, 'horizontal-saccades'), { available: 1, expected: 1 });
  assert.equal(eyeMeasurementCompleteness(result, 'okn'), null);
});

test('native and camera routes agree on duration, gaze holds, OKN reversal and saccade dwell', () => {
  for (const id of ['smooth-pursuit', 'horizontal-saccades', 'vertical-saccades', 'anti-saccade', 'gaze-evoked', 'okn']) {
    const duration = testDurationMs(id);
    assert(stimulusAt(id, duration - 1));
    assert.equal(stimulusAt(id, duration), null);
  }
  for (const elapsed of [0, 11999, 12000, 24000, 29999, 30000, 30001, 36000, 48000, 59999]) {
    assert.equal(stimulusAt('gaze-evoked', elapsed).cue, gazeCueAt(elapsed));
    assert(Math.abs(stimulusAt('okn', elapsed).stripes - oknMotionPlan(elapsed).start) < .001);
  }
  for (const id of ['horizontal-saccades', 'vertical-saccades', 'anti-saccade']) {
    for (const draw of [0, .3, .99]) {
      const cues = cueSequence(id, () => draw).slice(0, 5);
      for (let i = 0; i < cues.length - 1; i++) {
        const { start, position } = cues[i];
        assert(Math.abs(cues[i + 1].start - start - saccadeDwellMs(id, position === 'center' ? 0 : 1, draw)) < .001);
      }
    }
  }
});

test('saccades use axis-specific jumps with varied dwell; anti-saccade resets to fixation', () => {
  let draw = 0;
  const random = () => (++draw % 4) / 4;
  for (const [id, expected] of [
    ['horizontal-saccades', ['left', 'right', 'center']],
    ['vertical-saccades', ['up', 'down', 'center']],
  ]) {
    const plan = cueSequence(id, random);
    assert.deepEqual(plan.slice(0, 3).map(cue => cue.position), expected);
    assert.notEqual(plan[1].start, plan[2].start - plan[1].start);
    assert.equal(stimulusAt(id, plan[1].start - 1, plan).position, expected[0]);
    assert.equal(stimulusAt(id, plan[1].start, plan).position, expected[1]);
  }
  const anti = cueSequence('anti-saccade', random);
  assert(anti.every((cue, index) => (cue.position === 'center') === (index % 2 === 0)));
});

test('results distinguish pursuit and directional responses, including anti-saccade corrections', () => {
  const trace = Array.from({ length: 100 }, (_, index) => {
    const time = index * 100;
    return { time, x: .4 + (stimulusAt('smooth-pursuit', time).x - 15) / 70 * .2 };
  });
  assert.equal(pursuitMetrics(trace, { left: .4, right: .6 }, stimulusAt).pursuitGain, 1);
  const samples = [.5, .46, .4, .48, .55, .60].map((value, index) => ({ value, time: 60 + index * 80 }));
  const event = scoreTransition(samples, 0, .5, .6, true);
  assert.equal(event.correct, false);
  assert.equal(event.correction, 240);
  const metrics = transitionMetrics([event], true);
  const result = readEyeResult({ total: 6, valid: 6, latencyMs: null, validCues: 1, cues: 1, metrics });
  assert(eyeResultRows(result, 'en', 'anti-saccade').some(([label, value]) => label === 'Wrong-direction responses' && value === '100%'));
  assert(eyeResultRows({ ...result, metrics: {} }, 'en', 'okn').some(([label, value]) => label === 'Estimated OKN gain' && value === 'Unavailable'));
});

test('history distinguishes old median latency from current mean latency and skips cancelled runs', () => {
  const result = { total: 100, valid: 90, latencyMs: 230, validCues: 4, cues: 5 };
  const session = (id, eyeResult, status = 'completed') => ({
    id, test_id: 'horizontal-saccades', status, eye_result: JSON.stringify(eyeResult),
  });
  const { values } = compareEyeMetrics([
    session('old', result),
    session('new', { ...result, metrics: { meanLatency: 250, overshoot: 0 } }),
    session('cancelled', result, 'cancelled'),
  ], 'en');
  assert.equal(values.get('old').get('legacyLatency').value, 230);
  assert.equal(values.get('new').has('legacyLatency'), false);
  assert.equal(values.get('new').get('meanLatency').value, 250);
  assert.equal(values.get('new').get('overshoot').value, 0);
  assert.equal(values.get('cancelled').size, 0);
});

test('calibration tolerates missed frames and rejects unstable or insufficient gaze separation', () => {
  const samples = [.50, .502, .499, .501, .55, .503, .50].map((value, index) => ({ value, time: index * 100 }));
  assert.equal(calibrationPoint(samples).value, .501);
  assert.equal(calibrationPoint(samples.map(sample => ({ ...sample, time: sample.time / 2 }))), null);
  assert.equal(calibrationPoint(samples.map((sample, index) => ({ ...sample, value: index % 2 ? .6 : .4 }))), null);
  const noise = { center: .002, left: .002, right: .002, centerY: .001, up: .001, down: .001 };
  const points = { center: .5, left: .478, right: .523, up: -.008, down: .011 };
  assert.equal(calibrationIssue(points, 0, noise, 'vertical-saccades'), null);
  assert.equal(calibrationIssue({ ...points, up: 0, down: 0 }, 0, noise, 'horizontal-saccades'), null);
  assert.equal(calibrationIssue({ ...points, down: 0 }, 0, noise, 'vertical-saccades'), 'vertical');
  assert.equal(calibrationIssue(points, 0, { ...noise, center: .01 }, 'horizontal-saccades'), 'horizontal');
});

test('vertical calibration uses one consistent eye with sufficient separation', () => {
  const estimate = value => ({ value, noise: .001 });
  const clear = { center: estimate(0), up: estimate(-.009), down: estimate(.013) };
  const blocked = { ...clear, down: null };
  assert.equal(chooseVerticalEye([blocked, clear]), 1);
  assert.equal(chooseVerticalEye([clear, { ...clear, down: estimate(.002) }]), 0);
  assert.equal(chooseVerticalEye([blocked, { ...clear, up: null }]), null);
  assert.equal(chooseVerticalEye([{ ...clear, up: estimate(.012) }, blocked]), null);
});

test('OKN reports separate directional gains and rejects stationary or single-direction traces', () => {
  const points = { left: .4, right: .6 };
  const width = 400;
  const reversal = 30000;
  const trace = Array.from({ length: 600 }, (_, index) => {
    const time = index * 100;
    const slope = time < reversal ? 18 : -12;
    return { time, x: .5 + slope * (time % 1000) / 1000 / (.84 * width / .2) };
  });
  const result = oknMetrics(trace, points, width, 30, reversal);
  assert.deepEqual(result, { oknRightGain: .6, oknLeftGain: .4, oknGain: .5, oknEyeSpeed: 15, asymmetry: 20 });
  assert.equal(oknMetrics(trace.map(point => ({ ...point, x: 1 - point.x })), { left: .6, right: .4 }, width, 30, reversal).oknGain, .5);
  assert.equal(oknMetrics(trace.map(point => ({ ...point, x: .5 })), points, width, 30, reversal).oknGain, null);
  assert.equal(oknMetrics(trace.slice(0, 300), points, width, 30, reversal).asymmetry, null);

  const toAngle = x => (x - .5) * (.84 * width / .2) / 10;
  const calibrated = oknMetrics(trace, points, width, 30, reversal, toAngle);
  const mirrored = trace.map(point => ({ ...point, x: 1 - point.x }));
  assert.deepEqual(calibrated, { ...result, oknAngularSpeed: 1.5 });
  assert.equal(oknMetrics(mirrored, { left: .6, right: .4 }, width, 30, reversal, x => toAngle(1 - x)).oknAngularSpeed, 1.5);
  assert.equal(oknMetrics(trace.slice(0, 300), points, width, 30, reversal, toAngle).oknAngularSpeed, null);
  assert.equal(oknMetrics(trace, points, width, 30, reversal, x => x < .5 ? null : toAngle(x)).oknAngularSpeed, null);

  const read = readEyeResult({
    total: 600, valid: 600, latencyMs: null, validCues: 0, cues: 0,
    metrics: { ...calibrated, angleAccepted: 1, angleCheckError: .25 },
  });
  assert(eyeResultRows(read, 'en', 'okn').some(([label, value]) =>
    label === 'Estimated angular OKN slow-phase velocity' && value === '1.5°/s'));
});

test('gaze holding reports repeating drift and reset, while fixed gaze and unsupported directions stay blank', () => {
  const points = { center: .5, left: .46, right: .54, up: -.02, down: .02 };
  const trace = Array.from({ length: 120 }, (_, index) => ({
    time: 24000 + index * 100, x: .54 - .012 * (index % 10) / 10, y: 0,
  }));
  assert.deepEqual(gazeMetrics(trace, points, 0), { spv: .012, beatFrequency: 1, nystagmusDirection: 2 });
  assert.equal(gazeMetrics(trace, points, 0, { x: value => (value - .5) * 100 }).angularSpv, 1.2);
  assert.equal(gazeMetrics(trace, points, 0, { y: value => value * 100 }).angularSpv, null);
  assert.equal(gazeMetrics(trace.map(point => ({ ...point, x: .54 })), points, 0).beatFrequency, null);
  assert.equal(gazeMetrics(trace.map(point => ({ ...point, time: point.time - 24000 })), points, 0).spv, null);
  assert.equal(gazeMetrics(trace.filter((_, index) => index % 2 === 0), points, 0).nystagmusDirection, null);
  const result = readEyeResult({ total: 100, valid: 70, latencyMs: null, cues: 0, validCues: 0, metrics: gazeMetrics(trace, points, 0) });
  assert(eyeResultRows(result, 'en', 'gaze-evoked').some(([label, value]) => label === 'Fast-phase direction' && value === 'Right'));
});

test('pursuit counts only visible jumps that close lag without bouncing back', () => {
  const duration = 12000;
  const points = { left: .4, right: .6 };
  const trace = Array.from({ length: 150 }, (_, index) => {
    const time = index * 80;
    const target = (stimulusAt('smooth-pursuit', time).x - 8) / 84;
    const lag = time >= 480 && time < 1440 ? .12 : 0;
    return { time, x: .4 + (target - lag) * .2 };
  });
  assert.equal(countCatchUpSaccades(trace, points, stimulusAt, duration), 1);
  const smooth = trace.map(point => ({ ...point, x: .4 + (stimulusAt('smooth-pursuit', point.time).x - 8) / 84 * .2 }));
  assert.equal(countCatchUpSaccades(smooth, points, stimulusAt, duration), 0);
  assert.equal(countCatchUpSaccades(trace.filter((_, i) => i % 2 === 0), points, stimulusAt, duration), null);
  const glitch = trace.map(point => point.time >= 1520 && point.time < 1840 ? { ...point, x: point.x - .024 } : point);
  assert.equal(countCatchUpSaccades(glitch.filter(point => point.time !== 1840), points, stimulusAt, duration), 0);
});

test('retake guidance distinguishes missing tracking from missing responses', () => {
  const result = { total: 100, valid: 70, latencyMs: null, cues: 5, validCues: 2 };
  assert.equal(eyeRetakeReason({ ...result, valid: 69 }, 'vertical-saccades'), 'tracking');
  assert.equal(eyeRetakeReason(result, 'vertical-saccades'), 'cues');
  assert.equal(eyeRetakeReason({ ...result, validCues: 3 }, 'vertical-saccades'), null);
  assert.equal(eyeRetakeReason({ ...result, cues: 0, validCues: 0 }, 'gaze-evoked'), null);
  assert.equal(eyeRetakeReason({ ...result, total: 0, valid: 0 }, 'okn'), 'tracking');
});

test('angular calibration uses physical dimensions and rejects a mismatched check point', () => {
  const geometry = measuredGeometry(35, 6);
  const points = { left: .4, center: .5, right: .6, check: .5 + .1 * 18 / 42 };
  const result = angularCalibration(points, geometry);
  assert(result.error < .001);
  assert.equal(result.toAngle(.5), 0);
  assert.equal(result.toAngle(.7), null);
  assert(Math.abs(result.toAngle(.6) - Math.atan(2.52 / 35) * 180 / Math.PI) < .001);
  const mirror = Object.fromEntries(Object.entries(points).map(([key, value]) => [key, 1 - value]));
  assert.equal(angularCalibration(mirror, geometry).toAngle(.4), result.toAngle(.6));
  assert.equal(angularCalibration({ ...points, check: .5 }, geometry).toAngle, null);
  assert.equal(angularCalibration(points, measuredGeometry(0, 6)), null);
});

test('vertical angular calibration uses the vertical spans and a same-axis check', () => {
  const geometry = measuredGeometry(35, 5);
  const points = { up: -.03, centerY: .01, down: .03, checkY: .01 + .02 * 18 / 42 };
  const angle = angularCalibration(points, geometry, true);
  assert(angle.error < .001);
  assert(angle.toAngle(points.up) < 0);
  assert(angle.toAngle(points.down) > 0);
  assert.equal(angle.toAngle(.04), null);
  assert.equal(angularCalibration({ ...points, checkY: -.025 }, geometry, true).toAngle, null);
  const result = readEyeResult({ total: 10, valid: 10, latencyMs: null, cues: 0, validCues: 0,
    metrics: { angleAccepted: 1, angleCheckError: .25, angularSaccadePeak: 34.5 } });
  assert(eyeResultRows(result, 'en', 'vertical-saccades').some(([, value]) => value === '34.5°/s'));
});
