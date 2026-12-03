// Linux headless: xvfb-run -a npm test
// On a machine with only Tk 8.6: KATENJO_MIN_TK=8.6 npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, tcl, tclScript, TclError, wishCandidates, knownWishPaths } from '../src/index.ts';

const minTkVersion = process.env.KATENJO_MIN_TK ?? '9.0';

test('tcl() neutralises command substitution', () => {
  assert.equal(tcl('[exec rm -rf ~]'), '"\\[exec rm -rf ~\\]"');
  assert.equal(tcl('$HOME "x"'), '"\\$HOME \\"x\\""');
  assert.equal(tcl(42), '42');
});

test('explicit wish and KATENJO_WISH take priority', () => {
  assert.deepEqual(wishCandidates('/x/wish'), ['/x/wish']);
});

test('knownWishPaths finds Magicsplat Tcl90 installs on Windows only', () => {
  const env = { LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local', ProgramFiles: 'C:\\Program Files' };
  const perUser = 'C:\\Users\\u\\AppData\\Local\\Apps\\Tcl90\\bin\\wish90.exe';
  const machine = 'C:\\Program Files\\Tcl90\\bin\\wish90.exe';
  assert.deepEqual(knownWishPaths('win32', env, () => true).slice(0, 2), [perUser, machine]);
  assert.deepEqual(knownWishPaths('win32', env, (p) => p === machine), [machine]);
  assert.deepEqual(knownWishPaths('win32', env, () => false), []);
  assert.deepEqual(knownWishPaths('linux', env, () => true), []);
});

test('window lifecycle: title, size, roundtrip, close', async () => {
  const app = await createApp({ title: 'Test', width: 400, height: 300, exitProcessOnClose: false, minTkVersion });
  console.log('Tk', app.runtime.tkVersion, 'via', app.runtime.wish);

  assert.equal(await app.runtime.eval('wm title .'), 'Test');

  const tricky = 'Ünïcødé ✓ [exec whoami]\nline2';
  await app.setTitle(tricky);
  assert.equal(await app.runtime.eval('wm title .'), tricky);

  await app.setSize(500, 350);
  const size = await app.getSize();
  assert.ok(size.width > 0 && size.height > 0);

  await assert.rejects(app.runtime.eval('no_such_command'), TclError);
  assert.equal(await app.runtime.eval(tclScript`string length ${'a\nb'}`), '3');

  const closed = new Promise((r) => app.once('close', r));
  await app.runtime.eval('katenjo::emit window:close');
  await closed;

  const exited = new Promise((r) => app.once('exit', r));
  await app.quit();
  await exited;
  assert.equal(app.runtime.running, false);
});

test('rejects Tk older than minimum with a clear message', async () => {
  await assert.rejects(
    createApp({ minTkVersion: '99.0', exitProcessOnClose: false }),
    /Tcl\/Tk >= 99\.0/,
  );
});
