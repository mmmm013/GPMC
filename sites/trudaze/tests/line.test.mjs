/* node --test tests/  : the private line's locks. */
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.TRUDAZE_LINE_DEV_MEMORY = '1';
process.env.TRUDAZE_LINE_FRIEND_TOKEN = 'testFriendLinkAAAAAAAAAAA';
process.env.TRUDAZE_LINE_OWNER_TOKEN = 'testOwnerLinkBBBBBBBBBBBB';
process.env.TRUDAZE_LINE_SECRET = 'local-test-secret-not-for-production-0123456789';
const L = await import('../api/_lib/line.js');

test('only the two links open a side', () => {
  assert.equal(L.roleFor('testFriendLinkAAAAAAAAAAA'), 'friend');
  assert.equal(L.roleFor('testOwnerLinkBBBBBBBBBBBB'), 'owner');
  assert.equal(L.roleFor('testFriendLinkAAAAAAAAAAB'), null);
  assert.equal(L.roleFor(''), null);
  assert.equal(L.roleFor(undefined), null);
});

test('nothing opens when a setting is missing', () => {
  const s = process.env.TRUDAZE_LINE_SECRET; process.env.TRUDAZE_LINE_SECRET = 'short';
  assert.equal(L.roleFor('testFriendLinkAAAAAAAAAAA'), null);
  process.env.TRUDAZE_LINE_SECRET = s;
});

test('notes are sealed at rest and read back', () => {
  const b = L.seal('hello');
  assert.ok(!b.includes('hello'));
  assert.equal(L.unseal(b), 'hello');
});

test('add, read, erase', async () => {
  await L.addNote('vision', 'friend', 'an idea');
  await L.addNote('note', 'owner', 'hi');
  assert.equal((await L.readAll()).length, 2);
  await L.eraseAll();
  assert.equal((await L.readAll()).length, 0);
});
