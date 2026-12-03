import { createApp } from '../src/index.js';

const app = await createApp({
  title: 'Hello KatenjoJS',
  width: 480,
  height: 320,
});

app.on('log', (t) => process.stderr.write(t));

// Milestone 1 belum punya widget API; label ini sementara lewat runtime langsung.
await app.runtime.eval(
  'label .hello -text "Hello KatenjoJS" -font {Helvetica 20 bold}; pack .hello -expand 1'
);

console.log('Window size:', await app.getSize());

app.on('close', async () => {
  console.log('Window closed, shutting down...');
  await app.quit();
});
