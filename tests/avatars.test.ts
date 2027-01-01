import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import { test } from 'node:test';
import zlib from 'node:zlib';
import { lock, unlock } from '../scripts/avatars/lock.mjs';

test('a locked character opens only with its own key, and only if nobody changed it', () => {
  const key = randomBytes(32);
  const data = randomBytes(5000);
  const file = lock(data, key);
  assert.deepEqual(unlock(file, key), data);
  assert.ok(!file.includes(data.subarray(0, 32)));
  assert.notDeepEqual(lock(data, key), file, 'locking twice never gives the same file');
  assert.throws(() => unlock(file, randomBytes(32)), /does not open/);
  const changed = Buffer.from(file);
  changed[changed.length - 1] ^= 1;
  assert.throws(() => unlock(changed, key), /does not open/);
  assert.throws(() => unlock(data, key), /not a locked/);
});
test('only characters that may be shared are left unlocked', () => {
  assert.deepEqual(fs.readdirSync('avatars/open').sort(), ['george.pack', 'leela.pack', 'mike.pack', 'people.pack', 'stan.pack']);
  for (const f of fs.readdirSync('avatars/open')) {
    const text = zlib.gunzipSync(fs.readFileSync(`avatars/open/${f}`)).toString('latin1');
    assert.doesNotMatch(text, /elf_|orc_|imp_body|puglin|lycan|skeleton|hellwarden|tidebreaker/, f);
  }
  for (const f of fs.readdirSync('avatars/locked')) {
    assert.match(f, /\.lock$/);
    assert.equal(fs.readFileSync(`avatars/locked/${f}`).subarray(0, 8).toString(), 'DRIVEIN1', f);
  }
  const known = execSync('git ls-files --cached --others --exclude-standard', { encoding: 'utf8' }).split('\n');
  assert.ok(!known.some((f) => /^models\/|\.env\.local$|\.(glb|gltf|fbx|blend|zip)$/.test(f)), 'no unlocked models or keys where Git can see them');
});
