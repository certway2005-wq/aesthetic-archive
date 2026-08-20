import type {
  AestheticArchiveV3,
  ISODateString,
} from './types';

export const ASSET_DATABASE_NAME = 'aesthetic_archive_assets_v2';
export const ASSET_OBJECT_STORE_NAME = 'assets';

export type AssetStatus = 'staged' | 'committed';

export interface LocalAssetRecord {
  assetId: string;
  blob: Blob;
  status: AssetStatus;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface AssetStore {
  put(asset: LocalAssetRecord): Promise<void>;
  get(assetId: string): Promise<LocalAssetRecord | undefined>;
  delete(assetId: string): Promise<void>;
  list(): Promise<LocalAssetRecord[]>;
}

export interface AssetCommandContext {
  now: ISODateString;
  newAssetId: () => string;
}

const requestResult = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(
      request.error ?? new Error('IndexedDB request failed.'),
    );
  });

const transactionComplete = (
  transaction: IDBTransaction,
): Promise<void> => new Promise((resolve, reject) => {
  transaction.oncomplete = () => resolve();
  transaction.onerror = () => reject(
    transaction.error ?? new Error('IndexedDB transaction failed.'),
  );
  transaction.onabort = () => reject(
    transaction.error ?? new Error('IndexedDB transaction was aborted.'),
  );
});

export class IndexedDbAssetStore implements AssetStore {
  private databasePromise: Promise<IDBDatabase> | undefined;

  constructor(
    private readonly databaseName = ASSET_DATABASE_NAME,
    private readonly objectStoreName = ASSET_OBJECT_STORE_NAME,
  ) {}

  private openDatabase(): Promise<IDBDatabase> {
    if (this.databasePromise) return this.databasePromise;
    this.databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(this.databaseName, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(this.objectStoreName)) {
          request.result.createObjectStore(this.objectStoreName, {
            keyPath: 'assetId',
          });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(
        request.error ?? new Error('Could not open the asset database.'),
      );
      request.onblocked = () => reject(
        new Error('The asset database upgrade is blocked.'),
      );
    });
    return this.databasePromise;
  }

  async put(asset: LocalAssetRecord): Promise<void> {
    const database = await this.openDatabase();
    const transaction = database.transaction(this.objectStoreName, 'readwrite');
    transaction.objectStore(this.objectStoreName).put(asset);
    await transactionComplete(transaction);
  }

  async get(assetId: string): Promise<LocalAssetRecord | undefined> {
    const database = await this.openDatabase();
    const transaction = database.transaction(this.objectStoreName, 'readonly');
    const completed = transactionComplete(transaction);
    const result = await requestResult<LocalAssetRecord | undefined>(
      transaction.objectStore(this.objectStoreName).get(assetId),
    );
    await completed;
    return result;
  }

  async delete(assetId: string): Promise<void> {
    const database = await this.openDatabase();
    const transaction = database.transaction(this.objectStoreName, 'readwrite');
    transaction.objectStore(this.objectStoreName).delete(assetId);
    await transactionComplete(transaction);
  }

  async list(): Promise<LocalAssetRecord[]> {
    const database = await this.openDatabase();
    const transaction = database.transaction(this.objectStoreName, 'readonly');
    const completed = transactionComplete(transaction);
    const result = await requestResult<LocalAssetRecord[]>(
      transaction.objectStore(this.objectStoreName).getAll(),
    );
    await completed;
    return result;
  }
}

export const stageAsset = async (
  store: AssetStore,
  blob: Blob,
  context: AssetCommandContext,
): Promise<LocalAssetRecord> => {
  const asset: LocalAssetRecord = {
    assetId: context.newAssetId(),
    blob,
    status: 'staged',
    createdAt: context.now,
    updatedAt: context.now,
  };
  await store.put(asset);
  return asset;
};

export const stageReplacement = stageAsset;

export const readAsset = (
  store: AssetStore,
  assetId: string,
): Promise<LocalAssetRecord | undefined> => store.get(assetId);

export const commitAsset = async (
  store: AssetStore,
  assetId: string,
  now: ISODateString,
): Promise<LocalAssetRecord | undefined> => {
  const existing = await store.get(assetId);
  if (!existing) return undefined;
  const committed: LocalAssetRecord = {
    ...existing,
    status: 'committed',
    updatedAt: now,
  };
  await store.put(committed);
  return committed;
};

export const deleteAsset = (
  store: AssetStore,
  assetId: string,
): Promise<void> => store.delete(assetId);

export const onAssetMetadataFailure = async (
  store: AssetStore,
  stagedAssetId: string,
): Promise<void> => {
  const asset = await store.get(stagedAssetId);
  if (asset?.status === 'staged') await store.delete(stagedAssetId);
};

export const collectReferencedAssetIds = (
  state: AestheticArchiveV3,
): Set<string> => new Set(
  state.items.flatMap((item) =>
    item.image.kind === 'asset' ? [item.image.assetId] : []),
);

export const garbageCollectAssets = async (
  state: AestheticArchiveV3,
  store: AssetStore,
): Promise<string[]> => {
  const referenced = collectReferencedAssetIds(state);
  const removed: string[] = [];
  for (const asset of await store.list()) {
    if (!referenced.has(asset.assetId)) {
      await store.delete(asset.assetId);
      removed.push(asset.assetId);
    }
  }
  return removed;
};

export const finalizeAssetMetadataSuccess = async (
  store: AssetStore,
  stagedAssetId: string,
  persistedState: AestheticArchiveV3,
  now: ISODateString,
): Promise<string[]> => {
  const committed = await commitAsset(store, stagedAssetId, now);
  if (!committed) {
    throw new Error('The staged asset no longer exists.');
  }
  return garbageCollectAssets(persistedState, store);
};
