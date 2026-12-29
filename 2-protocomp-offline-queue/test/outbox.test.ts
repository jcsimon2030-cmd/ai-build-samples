import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createOutbox, createOutboxItem, flushOutbox, isParkedOutboxItem, type StorageLike } from '../src/outbox.ts';

/** Stands in for the browser's localStorage. */
function fakeStorage(): StorageLike {
  const values = new Map<string, string>();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); }, removeItem: key => { values.delete(key); } };
}
const item = (id: string, value = 1, more = {}) => createOutboxItem('sam', { value }, { id, createdAt: 1, ...more });

test('a save made offline is still there after a restart, and goes out once', async () => {
  const storage = fakeStorage();
  createOutbox<{ value: number }>('sets').enqueue(item('set-1', 185), storage);
  const afterRestart = createOutbox<{ value: number }>('sets');
  const sent: number[] = [];
  const send = async (queued: { payload: { value: number } }) => { sent.push(queued.payload.value); return 'success' as const; };
  await flushOutbox(afterRestart, 'sam', send, { storage });
  await flushOutbox(afterRestart, 'sam', send, { storage });
  assert.deepEqual(sent, [185]);
  assert.deepEqual(afterRestart.read('sam', storage), []);
});

test('an edit made while the old version is being sent is not lost', async () => {
  const storage = fakeStorage();
  const outbox = createOutbox<{ value: number }>('ack', { requirePersistence: true });
  const old = item('stable', 1);
  outbox.enqueue(old, storage);
  const sent: number[] = [];
  const summary = await flushOutbox(outbox, 'sam', async queued => {
    sent.push(queued.payload.value);
    if (queued.payload.value === 1) outbox.enqueue({ ...old, payload: { value: 2 } }, storage);
    return queued.payload.value === 1 ? 'success' : 'retryable';
  }, { storage });
  assert.deepEqual(sent, [1, 2]);
  assert.equal(summary.remaining, 1);
  assert.equal(outbox.read('sam', storage)[0].payload.value, 2);
});

test('a newer save replaces the older one before it is sent', async () => {
  const storage = fakeStorage();
  const outbox = createOutbox<{ event: string; value: number }>('snapshot', { supersedes: (old, next) => old.payload.event === next.payload.event });
  outbox.enqueue(createOutboxItem('sam', { event: 'first', value: 1 }), storage);
  outbox.enqueue(createOutboxItem('sam', { event: 'next', value: 2 }), storage);
  const sent: number[] = [];
  await flushOutbox(outbox, 'sam', async queued => {
    sent.push(queued.payload.value);
    if (queued.payload.event === 'first') outbox.enqueue(createOutboxItem('sam', { event: 'next', value: 3 }), storage);
    return 'success';
  }, { storage });
  assert.deepEqual(sent, [1, 3]);
});

test('two sends at once do not send the same save twice, and a crash keeps it', async () => {
  const storage = fakeStorage();
  const outbox = createOutbox<{ value: number }>('serialized');
  outbox.enqueue(item('one'), storage);
  let calls = 0;
  let release!: () => void;
  const send = async () => { calls += 1; await new Promise<void>(resolve => { release = resolve; }); throw new Error('connection dropped'); };
  const running = flushOutbox(outbox, 'sam', send, { storage });
  assert.equal((await flushOutbox(outbox, 'sam', send, { storage })).skipped, true);
  release();
  await running;
  assert.equal(calls, 1);
  assert.equal(outbox.read('sam', storage).length, 1);
});

test('a full disk during an upgrade does not lose the old queue', () => {
  const storage = fakeStorage();
  const outbox = createOutbox<{ value: number }>('migration', { requirePersistence: true, legacyKeys: [{ key: 'old', map: () => item('legacy') }] });
  storage.setItem('old', '[{}]');
  const full = { ...storage, setItem: () => { throw new Error('quota'); } };
  assert.throws(() => outbox.read('sam', full), /quota/);
  assert.equal(storage.getItem('old'), '[{}]');
  assert.equal(outbox.read('sam', storage).length, 1);
  assert.equal(outbox.read('sam', storage).length, 1);
  assert.equal(storage.getItem('old'), null);
});

test('an upgrade never overwrites a newer save with an older one', () => {
  const storage = fakeStorage();
  const outbox = createOutbox<{ value: number }>('migration-newer', { supersedes: () => true, legacyKeys: [{ key: 'old', map: () => item('older', 1) }] });
  outbox.enqueue(item('newer', 2), storage);
  storage.setItem('old', '[{}]');
  assert.deepEqual(outbox.read('sam', storage).map(queued => queued.payload.value), [2]);
});

test('two people on one phone never see each other\'s saves', () => {
  const storage = fakeStorage();
  const outbox = createOutbox<{ value: number }>('sets');
  outbox.enqueue(item('hers'), storage);
  outbox.enqueue({ ...item('his'), userId: 'alex' }, storage);
  assert.deepEqual(outbox.read('sam', storage).map(queued => queued.id), ['hers']);
  assert.deepEqual(outbox.read('alex', storage).map(queued => queued.id), ['his']);
});

test('damaged storage reads as empty instead of blocking the screen', () => {
  const storage = fakeStorage();
  const outbox = createOutbox('sets');
  storage.setItem(outbox.key('sam'), '{not-json');
  assert.deepEqual(outbox.read('sam', storage), []);
});

test('retries wait longer each time, and never more than a minute', async () => {
  const storage = fakeStorage();
  const outbox = createOutbox<{ value: number }>('sets', { backoff: true });
  outbox.write('sam', [item('new'), item('old', 1, { attempts: 20 })], storage);
  await flushOutbox(outbox, 'sam', async () => 'retryable', { storage, now: 1000 });
  assert.deepEqual(outbox.read('sam', storage).map(queued => queued.nextAttemptAt), [3000, 61000]);
});

test('a save the server will never take is set aside and reported, not retried', async () => {
  const storage = fakeStorage();
  const outbox = createOutbox<{ value: number }>('sets');
  outbox.enqueue(item('bad'), storage);
  const reported: string[] = [];
  let calls = 0;
  const send = async () => { calls += 1; return 'terminal' as const; };
  await flushOutbox(outbox, 'sam', send, { storage, onTerminal: queued => reported.push(queued.id) });
  await flushOutbox(outbox, 'sam', send, { storage });
  assert.equal(calls, 1);
  assert.deepEqual(reported, ['bad']);
  assert.equal(isParkedOutboxItem(outbox.read('sam', storage)[0]), true);
});
