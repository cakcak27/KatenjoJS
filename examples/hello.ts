import { createApp } from '@katenjojs/core';

const app = await createApp({
  title: 'Hello KatenjoJS',
  width: 480,
  height: 320,
});

app.on('log', (t) => process.stderr.write(t));

// Milestone 1 has no widget API yet; temporary raw label.
await app.runtime.eval(
  'label .hello -text "Hello KatenjoJS" -font {Helvetica 20 bold}; pack .hello -expand 1',
);

console.log(`Tk ${app.runtime.tkVersion} via ${app.runtime.wish}`);
console.log('Window size:', await app.getSize());

app.on('close', async () => {
  console.log('Window closed, shutting down...');
  await app.quit();
});
