import { readFileSync } from 'node:fs';
import { analyzeSynchronizedSaccades } from '../src/features/analysis/synchronizedSaccades.js';
import { analyzeLandmarkSaccades } from '../src/features/analysis/horizontalCalibration.js';

try {
  if (process.argv.length !== 3) throw new Error('Usage: node scripts/phase1-saccades.mjs synchronized-run.json');
  const { frames, cues, calibration } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  const result = calibration ? analyzeLandmarkSaccades(frames, cues, calibration) : analyzeSynchronizedSaccades(frames, cues);
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
