// Whose a file is, and what may be uploaded. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { isFileOf, userFolder } from '../lib/storage.ts';
import { uploadRefusal, UPLOAD_MAX_BYTES } from '../lib/upload-rules.ts';

const ORG = 'org_0123456789abcdef01234567';
const mine = `${ORG}/my-app-1a2b3c/users/alice/3f6c1c1e-0000-4000-8000-000000000000.png`;

test('a file in the person\'s own folder is theirs', () => {
  assert.equal(isFileOf(mine, ['alice']), true);
  assert.equal(isFileOf(mine, ['bob', 'alice']), true, 'a key they had before counts');
});

test('a file anywhere else is not: deleting it would delete someone else\'s file', () => {
  const notMine = [
    `${ORG}/my-app-1a2b3c/users/bob/x.png`, // another person's folder
    `${ORG}/my-app-1a2b3c/users/alice2/x.png`, // a folder that only starts like theirs
    `${ORG}/my-app-1a2b3c/site/logo.png`, // the app's own files
    `${ORG}/my-app-1a2b3c/users/alice/../bob/x.png`,
    `${ORG}/my-app-1a2b3c/users/alice/sub/x.png`,
    `${ORG}/my-app-1a2b3c/users/alice/`,
    `${ORG}/my-app-1a2b3c/users/alice/..`,
    `users/alice/x.png`,
    `https://storage.koompi.cloud/${mine}`,
    `${mine}?x=1`,
    '',
    null,
    undefined,
    42,
    { key: mine },
  ];
  for (const key of notMine) assert.equal(isFileOf(key, ['alice']), false, String(key));
  assert.equal(isFileOf(mine, []), false);
  assert.equal(isFileOf(`${ORG}/my-app-1a2b3c/users//x.png`, ['']), false);
});

test('the folder keeps only letters, digits, _ and - of the id', () => {
  assert.equal(userFolder('tg_12ab'), 'users/tg_12ab');
  assert.equal(userFolder('a/../b'), 'users/a____b');
  assert.equal(isFileOf(`${ORG}/app/users/a____b/x.png`, ['a/../b']), true);
});

test('only pictures up to the size limit may be uploaded', () => {
  assert.equal(uploadRefusal('image/png', 1000), null);
  assert.equal(uploadRefusal('image/jpeg', UPLOAD_MAX_BYTES), null);
  for (const type of ['text/html', 'image/svg+xml', 'application/javascript', 'application/octet-stream', '', undefined, 'IMAGE/PNG', 'image/png; charset=utf-8']) {
    assert.match(uploadRefusal(type, 1000) ?? '', /Only pictures/, String(type));
  }
  assert.match(uploadRefusal('image/png', UPLOAD_MAX_BYTES + 1) ?? '', /too big/);
  for (const size of [0, -1, 1.5, '1000', null, undefined, NaN]) {
    assert.notEqual(uploadRefusal('image/png', size), null, String(size));
  }
});
