import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveFirebaseAdminConfig } from './firebaseAdmin.ts';

test('resolveFirebaseAdminConfig uses env vars when config file is absent', () => {
  const resolved = resolveFirebaseAdminConfig(
    {
      FIREBASE_PROJECT_ID: 'my-public-project',
      FIREBASE_DATABASE_ID: 'custom-db',
    },
    {},
  );
  assert.equal(resolved.projectId, 'my-public-project');
  assert.equal(resolved.databaseId, 'custom-db');
});

test('resolveFirebaseAdminConfig falls back to firebase-applet-config when env vars are unset', () => {
  const resolved = resolveFirebaseAdminConfig(
    {},
    {
      projectId: 'file-project',
      firestoreDatabaseId: 'file-db',
    },
  );
  assert.equal(resolved.projectId, 'file-project');
  assert.equal(resolved.databaseId, 'file-db');
});

test('resolveFirebaseAdminConfig does not leak local file databaseId when FIREBASE_PROJECT_ID overrides project', () => {
  const resolved = resolveFirebaseAdminConfig(
    {
      FIREBASE_PROJECT_ID: 'override-project',
    },
    {
      projectId: 'file-project',
      firestoreDatabaseId: 'file-db',
    },
  );
  assert.equal(resolved.projectId, 'override-project');
  assert.equal(resolved.databaseId, '');
});

test('resolveFirebaseAdminConfig throws when unconfigured or holding remix placeholders', () => {
  assert.throws(() => resolveFirebaseAdminConfig({}, {}), /Firebase ainda não foi configurado/);
  assert.throws(
    () =>
      resolveFirebaseAdminConfig(
        {},
        { projectId: 'remixed-project-id', firestoreDatabaseId: 'remixed-firestore-database-id' },
      ),
    /Firebase ainda não foi configurado/,
  );
});
