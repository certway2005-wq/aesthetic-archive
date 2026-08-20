import assert from 'node:assert/strict';
import test from 'node:test';

import {
  AESTHETIC_ARCHIVE_STORAGE_KEY,
  persistInitialMigration,
  runAndPersistCommand,
  type RepositoryDependencies,
} from '../../app/lib/wardrobe/repository';
import type { DomainCommand } from '../../app/lib/wardrobe/commands';
import type { AestheticArchiveV3 } from '../../app/lib/wardrobe/types';
import { fixedContext, makeState } from '../helpers/fixtures';
import { MemoryStorage } from '../helpers/memory-storage';

const updateCommand: DomainCommand = {
  type: 'update-wardrobe',
  input: {
    wardrobeId: 'wardrobe:mine',
    name: 'Daily wardrobe',
    rawSetting: 'Work and weekends.',
    structuredSetting: {
      useCases: ['work'],
      stylePreferences: [],
      colorPreferences: [],
      constraints: [],
      avoid: [],
      notes: [],
      tags: [],
    },
  },
};

const stateAtRevision = (revision: number): AestheticArchiveV3 => ({
  ...makeState(),
  revision,
});

const dependenciesFor = (
  storage: MemoryStorage,
): RepositoryDependencies => ({
  storage,
  commandContext: fixedContext,
  withWriteLock: async (work) => work(),
});

test('rejects a stale write before running the domain command', async () => {
  const current = stateAtRevision(4);
  const storage = new MemoryStorage({
    [AESTHETIC_ARCHIVE_STORAGE_KEY]: JSON.stringify(current),
  });

  const result = await runAndPersistCommand({
    expectedRevision: 3,
    command: updateCommand,
  }, dependenciesFor(storage));

  assert.deepEqual(result, {
    ok: false,
    layer: 'runner',
    error: { code: 'REVISION_CONFLICT' },
  });
  assert.equal(storage.writeCount, 0);
  assert.equal(
    JSON.parse(storage.peek(AESTHETIC_ARCHIVE_STORAGE_KEY) ?? '').revision,
    4,
  );
});

test('increments revision once and verifies the stored value', async () => {
  const storage = new MemoryStorage({
    [AESTHETIC_ARCHIVE_STORAGE_KEY]: JSON.stringify(stateAtRevision(4)),
  });

  const result = await runAndPersistCommand({
    expectedRevision: 4,
    command: updateCommand,
  }, dependenciesFor(storage));

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  assert.equal(result.state.revision, 5);
  assert.equal(result.state.wardrobes[0].name, 'Daily wardrobe');
  assert.equal(storage.writeCount, 1);
  assert.equal(
    JSON.parse(storage.peek(AESTHETIC_ARCHIVE_STORAGE_KEY) ?? '').revision,
    5,
  );
});

test('maps a storage read failure to a repository error', async () => {
  const storage = new MemoryStorage();
  storage.failRead = true;

  const result = await runAndPersistCommand({
    expectedRevision: 0,
    command: updateCommand,
  }, dependenciesFor(storage));

  assert.deepEqual(result, {
    ok: false,
    layer: 'repository',
    error: { code: 'STORAGE_READ_FAILED' },
  });
});

test('maps a storage write failure without claiming persistence', async () => {
  const storage = new MemoryStorage({
    [AESTHETIC_ARCHIVE_STORAGE_KEY]: JSON.stringify(makeState()),
  });
  storage.failWrite = true;

  const result = await runAndPersistCommand({
    expectedRevision: 0,
    command: updateCommand,
  }, dependenciesFor(storage));

  assert.deepEqual(result, {
    ok: false,
    layer: 'repository',
    error: { code: 'STORAGE_WRITE_FAILED' },
  });
  assert.equal(storage.writeCount, 0);
});

test('rejects a read-back value that does not match the written state', async () => {
  const storage = new MemoryStorage({
    [AESTHETIC_ARCHIVE_STORAGE_KEY]: JSON.stringify(makeState()),
  });
  storage.readbackValue = JSON.stringify({
    ...makeState(),
    revision: 99,
  });

  const result = await runAndPersistCommand({
    expectedRevision: 0,
    command: updateCommand,
  }, dependenciesFor(storage));

  assert.deepEqual(result, {
    ok: false,
    layer: 'repository',
    error: { code: 'STORAGE_VERIFY_FAILED' },
  });
});

test('returns a domain error without writing', async () => {
  const storage = new MemoryStorage({
    [AESTHETIC_ARCHIVE_STORAGE_KEY]: JSON.stringify(makeState()),
  });

  const result = await runAndPersistCommand({
    expectedRevision: 0,
    command: {
      type: 'delete-wardrobe',
      input: { wardrobeId: 'wardrobe:mine' },
    },
  }, dependenciesFor(storage));

  assert.equal(result.ok, false);
  assert.ok(!result.ok);
  assert.equal(result.layer, 'domain');
  assert.equal(result.error.code, 'LAST_WARDROBE');
  assert.equal(storage.writeCount, 0);
});

test('does not overwrite an existing v2 value during initial migration', async () => {
  const existing = makeState();
  existing.wardrobes[0].name = 'Already migrated elsewhere';
  const existingRaw = JSON.stringify(existing);
  const storage = new MemoryStorage({
    [AESTHETIC_ARCHIVE_STORAGE_KEY]: existingRaw,
  });

  const result = await persistInitialMigration(
    makeState(),
    dependenciesFor(storage),
  );

  assert.deepEqual(result, {
    ok: false,
    layer: 'runner',
    error: { code: 'REVISION_CONFLICT' },
  });
  assert.equal(storage.writeCount, 0);
  assert.equal(storage.peek(AESTHETIC_ARCHIVE_STORAGE_KEY), existingRaw);
});

test('persists an initial migration only when the v2 key is absent', async () => {
  const candidate = makeState();
  const storage = new MemoryStorage();

  const result = await persistInitialMigration(
    candidate,
    dependenciesFor(storage),
  );

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  assert.equal(result.state.revision, 0);
  assert.equal(storage.writeCount, 1);
  assert.deepEqual(
    JSON.parse(storage.peek(AESTHETIC_ARCHIVE_STORAGE_KEY) ?? ''),
    candidate,
  );
});
