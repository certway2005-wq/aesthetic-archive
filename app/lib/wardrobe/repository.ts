import {
  applyDomainCommand,
  type DomainCommand,
} from './commands';
import { validateArchiveState } from './schema';
import type {
  AestheticArchiveV3,
  CommandContext,
  DomainError,
} from './types';

export const AESTHETIC_ARCHIVE_STORAGE_KEY = 'aesthetic_archive_v3';
export const AESTHETIC_ARCHIVE_WRITE_LOCK = 'aesthetic-archive-v2-write';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface RepositoryDependencies {
  storage: StorageLike;
  withWriteLock<T>(work: () => Promise<T>): Promise<T>;
  commandContext: CommandContext;
  storageKey?: string;
}

export interface CommandEnvelope {
  expectedRevision: number;
  command: DomainCommand;
}

export type RunnerErrorCode = 'REVISION_CONFLICT' | 'LOCK_UNAVAILABLE';
export type RepositoryErrorCode =
  | 'STORAGE_READ_FAILED'
  | 'STORAGE_WRITE_FAILED'
  | 'STORAGE_VERIFY_FAILED';

type DomainFailure = {
  ok: false;
  layer: 'domain';
  error: DomainError;
};

type RunnerFailure = {
  ok: false;
  layer: 'runner';
  error: { code: RunnerErrorCode };
};

type RepositoryFailure = {
  ok: false;
  layer: 'repository';
  error: { code: RepositoryErrorCode };
};

type PersistedFailure = DomainFailure | RunnerFailure | RepositoryFailure;

export type PersistedResult<T> =
  | { ok: true; state: AestheticArchiveV3; value: T }
  | PersistedFailure;

const runnerFailure = (
  code: RunnerErrorCode,
): RunnerFailure => ({
  ok: false,
  layer: 'runner',
  error: { code },
});

const repositoryFailure = (
  code: RepositoryErrorCode,
): RepositoryFailure => ({
  ok: false,
  layer: 'repository',
  error: { code },
});

const readRaw = (
  storage: StorageLike,
  storageKey: string,
): { ok: true; raw: string | null } | RepositoryFailure => {
  try {
    return { ok: true, raw: storage.getItem(storageKey) };
  } catch {
    return repositoryFailure('STORAGE_READ_FAILED');
  }
};

const parseState = (
  raw: string | null,
): { ok: true; state: AestheticArchiveV3 } | RepositoryFailure => {
  if (raw === null) return repositoryFailure('STORAGE_READ_FAILED');
  try {
    const validated = validateArchiveState(JSON.parse(raw));
    return validated.ok
      ? { ok: true, state: validated.value }
      : repositoryFailure('STORAGE_READ_FAILED');
  } catch {
    return repositoryFailure('STORAGE_READ_FAILED');
  }
};

const writeAndVerify = (
  storage: StorageLike,
  storageKey: string,
  state: AestheticArchiveV3,
): PersistedResult<{ persisted: true }> => {
  const serialized = JSON.stringify(state);
  try {
    storage.setItem(storageKey, serialized);
  } catch {
    return repositoryFailure('STORAGE_WRITE_FAILED');
  }

  let readBack: string | null;
  try {
    readBack = storage.getItem(storageKey);
  } catch {
    return repositoryFailure('STORAGE_VERIFY_FAILED');
  }
  if (readBack !== serialized) {
    return repositoryFailure('STORAGE_VERIFY_FAILED');
  }
  try {
    const validated = validateArchiveState(JSON.parse(readBack));
    if (!validated.ok || validated.value.revision !== state.revision) {
      return repositoryFailure('STORAGE_VERIFY_FAILED');
    }
  } catch {
    return repositoryFailure('STORAGE_VERIFY_FAILED');
  }

  return { ok: true, state, value: { persisted: true } };
};

export const runAndPersistCommand = async (
  envelope: CommandEnvelope,
  dependencies: RepositoryDependencies,
): Promise<PersistedResult<unknown>> => {
  const storageKey = dependencies.storageKey
    ?? AESTHETIC_ARCHIVE_STORAGE_KEY;
  try {
    return await dependencies.withWriteLock(async () => {
      const initialRaw = readRaw(dependencies.storage, storageKey);
      if (!initialRaw.ok) return initialRaw;
      const current = parseState(initialRaw.raw);
      if (!current.ok) return current;
      if (current.state.revision !== envelope.expectedRevision) {
        return runnerFailure('REVISION_CONFLICT');
      }

      const domain = applyDomainCommand(
        current.state,
        envelope.command,
        dependencies.commandContext,
      );
      if (!domain.ok) {
        return { ok: false, layer: 'domain', error: domain.error };
      }

      const nextState: AestheticArchiveV3 = {
        ...domain.state,
        revision: current.state.revision + 1,
        updatedAt: dependencies.commandContext.now,
      };
      if (!validateArchiveState(nextState).ok) {
        return repositoryFailure('STORAGE_VERIFY_FAILED');
      }

      // Without Web Locks this second read is only a best-effort stale-write
      // guard; it cannot provide the same cross-tab atomic guarantee.
      const beforeWriteRaw = readRaw(dependencies.storage, storageKey);
      if (!beforeWriteRaw.ok) return beforeWriteRaw;
      const beforeWrite = parseState(beforeWriteRaw.raw);
      if (!beforeWrite.ok) return beforeWrite;
      if (beforeWrite.state.revision !== envelope.expectedRevision) {
        return runnerFailure('REVISION_CONFLICT');
      }

      const persisted = writeAndVerify(
        dependencies.storage,
        storageKey,
        nextState,
      );
      if (!persisted.ok) return persisted;
      return { ok: true, state: nextState, value: domain.value };
    });
  } catch {
    return runnerFailure('LOCK_UNAVAILABLE');
  }
};

export const persistInitialMigration = async (
  candidate: AestheticArchiveV3,
  dependencies: RepositoryDependencies,
): Promise<PersistedResult<{ persisted: true }>> => {
  const storageKey = dependencies.storageKey
    ?? AESTHETIC_ARCHIVE_STORAGE_KEY;
  if (!validateArchiveState(candidate).ok) {
    return repositoryFailure('STORAGE_VERIFY_FAILED');
  }

  try {
    return await dependencies.withWriteLock(async () => {
      const current = readRaw(dependencies.storage, storageKey);
      if (!current.ok) return current;
      if (current.raw !== null) return runnerFailure('REVISION_CONFLICT');
      return writeAndVerify(dependencies.storage, storageKey, candidate);
    });
  } catch {
    return runnerFailure('LOCK_UNAVAILABLE');
  }
};

export const withBrowserWriteLock = async <T>(
  work: () => Promise<T>,
): Promise<T> => {
  if (typeof navigator === 'undefined' || !navigator.locks) {
    return work();
  }
  return navigator.locks.request(AESTHETIC_ARCHIVE_WRITE_LOCK, work);
};
