import assert from 'node:assert/strict';
import test from 'node:test';
import { eyeCameraUrl, isEyeCameraPage } from '../src/features/tests/eyeCameraUrl.js';

test('Pages opens the HTML file directly and accepts only the same request parameters', () => {
  const base = 'https://example.github.io/Project/';
  const uri = eyeCameraUrl(base, 'vi', 'smooth-pursuit', 1);
  assert.equal(uri, `${base}index.html?v=24&lang=vi&test=smooth-pursuit&retry=1`);
  assert(isEyeCameraPage(`${base}index.html?retry=1&test=smooth-pursuit&lang=vi&v=24`, uri));
  assert.equal(eyeCameraUrl(base, 'vi', 'npc-assist', 0), `${base}index.html?v=24&lang=vi&test=npc-assist`);
  assert(!isEyeCameraPage(`${uri}&next=elsewhere`, uri));
  assert(!isEyeCameraPage(uri.replace('smooth-pursuit', 'okn'), uri));
  assert(!isEyeCameraPage(uri.replace('example.github.io', 'other.github.io'), uri));
  assert(!isEyeCameraPage(uri.replace('index.html', 'other.html'), uri));
  assert.equal(eyeCameraUrl('http://example.github.io/', 'vi', 'okn', 0), null);
});

test('offline WebView accepts only the same local document and test parameters', () => {
  const file = 'file:///private/var/mobile/eye-offline-v1.html?lang=vi&test=okn';
  assert(isEyeCameraPage('file:///private/var/mobile/eye-offline-v1.html?test=okn&lang=vi', file));
  assert(!isEyeCameraPage(file.replace('file:', 'custom:'), file));
  assert(!isEyeCameraPage(file.replace('file:///', 'file://external/'), file));
  assert(!isEyeCameraPage(file.replace('test=okn', 'test=gaze-evoked'), file));
});
