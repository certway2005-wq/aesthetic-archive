'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  finalizeAssetMetadataSuccess,
  garbageCollectAssets,
  IndexedDbAssetStore,
  onAssetMetadataFailure,
  stageAsset,
  type AssetStore,
} from './assets';
import type { DomainCommand } from './commands';
import type {
  ConfirmedItemInput,
  UpdateItemInput,
} from './commands/items';
import {
  createLegacyFallbackView,
  LEGACY_STORAGE_KEY,
  loadArchiveSnapshot,
  V3_STORAGE_KEY,
  type MigrationContext,
} from './migration';
import {
  persistInitialMigration,
  runAndPersistCommand,
  withBrowserWriteLock,
  type PersistedResult,
} from './repository';
import { validateArchiveState } from './schema';
import type {
  AestheticArchiveUIState,
  AestheticArchiveV3,
  CommandContext,
  LegacyFallbackView,
} from './types';

export const ARCHIVE_UI_STORAGE_KEY = 'aesthetic_archive_ui_v2';

export type WardrobeProviderStatus =
  | 'loading'
  | 'ready'
  | 'legacy-fallback'
  | 'error';

export type ProviderCommandResult =
  | PersistedResult<unknown>
  | {
      ok: false;
      layer: 'provider';
      error: { code: 'NOT_READY' | 'READ_ONLY_FALLBACK' };
    };

export interface WardrobeContextValue {
  status: WardrobeProviderStatus;
  state: AestheticArchiveV3 | null;
  legacyFallback: LegacyFallbackView | null;
  currentWardrobeId: string | null;
  setCurrentWardrobeId: (wardrobeId: string) => void;
  execute: (command: DomainCommand) => Promise<ProviderCommandResult>;
  saveConfirmedItem: (
    input: Omit<ConfirmedItemInput, 'image'>,
    imageFile?: File,
  ) => Promise<ProviderCommandResult>;
  updateConfirmedItem: (
    itemId: string,
    input: Omit<UpdateItemInput, 'itemId' | 'image'>,
    imageFile?: File,
  ) => Promise<ProviderCommandResult>;
  assetStore: AssetStore;
  message: string | null;
}

const WardrobeContext = createContext<WardrobeContextValue | null>(null);

const makeMigrationContext = (): MigrationContext => {
  const now = new Date().toISOString();
  const migrationId = crypto.randomUUID();
  return {
    now,
    defaultWardrobeId: `wardrobe:${migrationId}`,
    itemIdForLegacyRow: (index) => `item:legacy:${migrationId}:${index}`,
  };
};

const makeCommandContext = (): CommandContext => ({
  now: new Date().toISOString(),
  newId: (kind) => `${kind}:${crypto.randomUUID()}`,
});

const chooseCurrentWardrobeId = (
  state: AestheticArchiveV3,
): string => {
  try {
    const raw = localStorage.getItem(ARCHIVE_UI_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (
        typeof parsed === 'object'
        && parsed !== null
        && 'currentWardrobeId' in parsed
        && typeof parsed.currentWardrobeId === 'string'
        && state.wardrobes.some(
          (wardrobe) => wardrobe.id === parsed.currentWardrobeId,
        )
      ) {
        return parsed.currentWardrobeId;
      }
    }
  } catch {
    // Fall back to the first valid wardrobe below.
  }
  return state.wardrobes[0].id;
};

const persistUIState = (currentWardrobeId: string): void => {
  const uiState: AestheticArchiveUIState = {
    version: 1,
    currentWardrobeId,
  };
  localStorage.setItem(ARCHIVE_UI_STORAGE_KEY, JSON.stringify(uiState));
};

export default function WardrobeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [status, setStatus] = useState<WardrobeProviderStatus>('loading');
  const [state, setState] = useState<AestheticArchiveV3 | null>(null);
  const [legacyFallback, setLegacyFallback] =
    useState<LegacyFallbackView | null>(null);
  const [currentWardrobeId, setCurrentWardrobeIdState] =
    useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const stateRef = useRef<AestheticArchiveV3 | null>(null);
  const statusRef = useRef<WardrobeProviderStatus>('loading');
  const assetStore = useMemo(() => new IndexedDbAssetStore(), []);

  const applyReadyState = useCallback((nextState: AestheticArchiveV3) => {
    const nextCurrentId = chooseCurrentWardrobeId(nextState);
    stateRef.current = nextState;
    statusRef.current = 'ready';
    setState(nextState);
    setLegacyFallback(null);
    setCurrentWardrobeIdState(nextCurrentId);
    persistUIState(nextCurrentId);
    setStatus('ready');
  }, []);

  const applyFallback = useCallback((view: LegacyFallbackView) => {
    stateRef.current = null;
    statusRef.current = 'legacy-fallback';
    setState(null);
    setLegacyFallback(view);
    setCurrentWardrobeIdState(null);
    setStatus('legacy-fallback');
  }, []);

  useEffect(() => {
    let cancelled = false;

    const bootstrap = async () => {
      try {
        const loaded = loadArchiveSnapshot(
          localStorage,
          makeMigrationContext(),
        );
        if (cancelled) return;
        if (loaded.kind === 'legacy-fallback') {
          applyFallback(loaded.view);
          return;
        }

        let nextState: AestheticArchiveV3;
        if (loaded.kind === 'v3') {
          nextState = loaded.state;
        } else {
          const persisted = await persistInitialMigration(loaded.candidate, {
            storage: localStorage,
            withWriteLock: withBrowserWriteLock,
            commandContext: makeCommandContext(),
          });
          if (cancelled) return;
          if (!persisted.ok) {
            if (persisted.layer === 'runner') {
              const raced = loadArchiveSnapshot(
                localStorage,
                makeMigrationContext(),
              );
              if (raced.kind === 'v3') {
                nextState = raced.state;
              } else {
                applyFallback(raced.kind === 'legacy-fallback'
                  ? raced.view
                  : createLegacyFallbackView(
                      localStorage.getItem(LEGACY_STORAGE_KEY),
                      '另一个页面刚更新了衣橱，这里暂时只显示原来的记录。',
                    ));
                return;
              }
            } else {
              applyFallback(createLegacyFallbackView(
                localStorage.getItem(LEGACY_STORAGE_KEY),
                '新版衣橱暂时无法保存，这里先按原记录显示。',
              ));
              return;
            }
          } else {
            nextState = persisted.state;
          }
        }

        applyReadyState(nextState);
        try {
          await garbageCollectAssets(nextState, assetStore);
        } catch {
          if (!cancelled) setMessage('本地图片清理没有完成，下次打开时会再试。');
        }
      } catch {
        if (cancelled) return;
        try {
          applyFallback(createLegacyFallbackView(
            localStorage.getItem(LEGACY_STORAGE_KEY),
            '衣橱没有正常载入，这里先按原记录显示。',
          ));
        } catch {
          statusRef.current = 'error';
          setStatus('error');
          setMessage('本地衣橱暂时无法读取。');
        }
      }
    };

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [applyFallback, applyReadyState, assetStore]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== V3_STORAGE_KEY || event.newValue === null) return;
      try {
        const validated = validateArchiveState(JSON.parse(event.newValue));
        if (validated.ok) applyReadyState(validated.value);
      } catch {
        // The current tab keeps its last valid snapshot.
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [applyReadyState]);

  const setCurrentWardrobeId = useCallback((wardrobeId: string) => {
    const currentState = stateRef.current;
    if (
      statusRef.current !== 'ready'
      || !currentState?.wardrobes.some(
        (wardrobe) => wardrobe.id === wardrobeId,
      )
    ) return;
    setCurrentWardrobeIdState(wardrobeId);
    persistUIState(wardrobeId);
  }, []);

  const execute = useCallback(async (
    command: DomainCommand,
  ): Promise<ProviderCommandResult> => {
    if (statusRef.current === 'legacy-fallback') {
      return {
        ok: false,
        layer: 'provider',
        error: { code: 'READ_ONLY_FALLBACK' },
      };
    }
    const currentState = stateRef.current;
    if (statusRef.current !== 'ready' || !currentState) {
      return {
        ok: false,
        layer: 'provider',
        error: { code: 'NOT_READY' },
      };
    }

    const result = await runAndPersistCommand({
      expectedRevision: currentState.revision,
      command,
    }, {
      storage: localStorage,
      withWriteLock: withBrowserWriteLock,
      commandContext: makeCommandContext(),
    });
    if (result.ok) {
      stateRef.current = result.state;
      setState(result.state);
      const stillExists = currentWardrobeId !== null
        && result.state.wardrobes.some(
          (wardrobe) => wardrobe.id === currentWardrobeId,
        );
      if (!stillExists) {
        const nextCurrentId = result.state.wardrobes[0].id;
        setCurrentWardrobeIdState(nextCurrentId);
        persistUIState(nextCurrentId);
      }
      try {
        await garbageCollectAssets(result.state, assetStore);
      } catch {
        setMessage('本地图片清理没有完成，下次打开时会再试。');
      }
    } else if (result.layer === 'runner') {
      const reloaded = loadArchiveSnapshot(
        localStorage,
        makeMigrationContext(),
      );
      if (reloaded.kind === 'v3') applyReadyState(reloaded.state);
    }
    return result;
  }, [applyReadyState, assetStore, currentWardrobeId]);

  const saveConfirmedItem = useCallback(async (
    input: Omit<ConfirmedItemInput, 'image'>,
    imageFile?: File,
  ): Promise<ProviderCommandResult> => {
    const assetContext = {
      now: new Date().toISOString(),
      newAssetId: () => `asset:${crypto.randomUUID()}`,
    };
    const staged = imageFile
      ? await stageAsset(assetStore, imageFile, assetContext)
      : undefined;
    const result = await execute({
      type: 'create-item',
      input: {
        ...input,
        image: staged
          ? { kind: 'asset', assetId: staged.assetId }
          : { kind: 'none' },
      },
    });
    if (!result.ok) {
      if (staged) await onAssetMetadataFailure(assetStore, staged.assetId);
      return result;
    }
    if (staged) {
      try {
        await finalizeAssetMetadataSuccess(
          assetStore,
          staged.assetId,
          result.state,
          new Date().toISOString(),
        );
      } catch {
        setMessage('衣物已经保存，但本地图片还没有完成整理。');
      }
    }
    return result;
  }, [assetStore, execute]);

  const updateConfirmedItem = useCallback(async (
    itemId: string,
    input: Omit<UpdateItemInput, 'itemId' | 'image'>,
    imageFile?: File,
  ): Promise<ProviderCommandResult> => {
    const assetContext = {
      now: new Date().toISOString(),
      newAssetId: () => `asset:${crypto.randomUUID()}`,
    };
    const staged = imageFile
      ? await stageAsset(assetStore, imageFile, assetContext)
      : undefined;
    const result = await execute({
      type: 'update-item',
      input: {
        itemId,
        ...input,
        ...(staged
          ? { image: { kind: 'asset' as const, assetId: staged.assetId } }
          : {}),
      },
    });
    if (!result.ok) {
      if (staged) await onAssetMetadataFailure(assetStore, staged.assetId);
      return result;
    }
    if (staged) {
      try {
        await finalizeAssetMetadataSuccess(
          assetStore,
          staged.assetId,
          result.state,
          new Date().toISOString(),
        );
      } catch {
        setMessage('衣物已经保存，但本地图片还没有完成整理。');
      }
    }
    return result;
  }, [assetStore, execute]);

  const value = useMemo<WardrobeContextValue>(() => ({
    status,
    state,
    legacyFallback,
    currentWardrobeId,
    setCurrentWardrobeId,
    execute,
    saveConfirmedItem,
    updateConfirmedItem,
    assetStore,
    message,
  }), [
    assetStore,
    currentWardrobeId,
    execute,
    legacyFallback,
    message,
    saveConfirmedItem,
    setCurrentWardrobeId,
    state,
    status,
    updateConfirmedItem,
  ]);

  return (
    <WardrobeContext.Provider value={value}>
      {children}
    </WardrobeContext.Provider>
  );
}

export const useWardrobe = (): WardrobeContextValue => {
  const value = useContext(WardrobeContext);
  if (!value) throw new Error('useWardrobe must be used inside WardrobeProvider.');
  return value;
};
