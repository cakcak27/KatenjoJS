// Run headless on Linux: xvfb-run -a npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, tcl, tclScript, TclError } from '../src/index.js';

test('tcl() neutralises command substitution', () => {
  assert.equal(tcl('[exec rm -rf ~]'), '"\\[exec rm -rf ~\\]"');
  assert.equal(tcl('$HOME "x"'), '"\\$HOME \\"x\\""');
  assert.equal(tcl(42), '42');
});

test('window lifecycle: title, size, roundtrip, close', async () => {
  const app = await createApp({ title: 'Test', width: 400, height: 300, exitProcessOnClose: false,
    minTkVersion: process.env.KATENJO_MIN_TK ?? '9.0' });
  console.log('Tk', app.runtime.tkVersion, 'via', app.runtime.wish);

  assert.equal(await app.runtime.eval('wm title .'), 'Test');

  await app.setTitle('Ünïcødé ✓ [exec whoami]\nline2');
  assert.equal(await app.runtime.eval('wm title .'), 'Ünïcødé ✓ [exec whoami]\nline2');

  await app.setSize(500, 350);
  const size = await app.getSize();
  assert.ok(size.width > 0 && size.height > 0);

  await assert.rejects(app.runtime.eval('no_such_command'), TclError);
  assert.equal(await app.runtime.eval(tclScript`string length ${'a\nb'}`), '3');

  // simulate the user clicking the window's X button
  const closed = new Promise((r) => app.once('close', r));
  await app.runtime.eval('katenjo::emit window:close');
  await closed;

  const exited = new Promise((r) => app.once('exit', r));
  await app.quit();
  await exited;
  assert.equal(app.runtime.running, false);
});

test('rejects Tk older than minimum with a clear message', async () => {
  await assert.rejects(createApp({ minTkVersion: '99.0', exitProcessOnClose: false }), /Tcl\/Tk >= 99.0/);
});
