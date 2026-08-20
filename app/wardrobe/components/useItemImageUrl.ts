'use client';

import { useEffect, useState } from 'react';

import type { AssetStore } from '../../lib/wardrobe/assets';
import { LEGACY_STORAGE_KEY } from '../../lib/wardrobe/migration';
import type { WardrobeItem } from '../../lib/wardrobe/types';

interface ItemImageUrlState {
  imageUrl: string | null;
  loading: boolean;
}

export const useItemImageUrl = (
  item: WardrobeItem,
  assetStore: AssetStore,
): ItemImageUrlState => {
  const [result, setResult] = useState<ItemImageUrlState>({
    imageUrl: null,
    loading: item.image.kind !== 'none',
  });

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | undefined;
    setResult({ imageUrl: null, loading: item.image.kind !== 'none' });

    const load = async () => {
      let imageUrl: string | null = null;
      try {
        if (item.image.kind === 'asset') {
          const asset = await assetStore.get(item.image.assetId);
          if (asset) {
            const nextObjectUrl = URL.createObjectURL(asset.blob);
            if (cancelled) {
              URL.revokeObjectURL(nextObjectUrl);
              return;
            }
            objectUrl = nextObjectUrl;
            imageUrl = nextObjectUrl;
          }
        } else if (item.image.kind === 'remote') {
          imageUrl = item.image.url.trim() || null;
        } else if (item.image.kind === 'legacy') {
          const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
          const rows: unknown = raw ? JSON.parse(raw) : [];
          const row = Array.isArray(rows)
            ? rows[item.image.legacyIndex]
            : undefined;
          if (
            typeof row === 'object'
            && row !== null
            && 'imageUrl' in row
            && typeof row.imageUrl === 'string'
          ) imageUrl = row.imageUrl.trim() || null;
        }
      } catch {
        imageUrl = null;
      }
      if (!cancelled) setResult({ imageUrl, loading: false });
    };

    void load();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [assetStore, item]);

  return result;
};
