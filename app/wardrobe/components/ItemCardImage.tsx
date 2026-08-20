'use client';

import { useEffect, useState } from 'react';

import type { WardrobeItem } from '../../lib/wardrobe/types';
import { useWardrobe } from '../../lib/wardrobe/WardrobeProvider';
import { useItemImageUrl } from './useItemImageUrl';

export default function ItemCardImage({ item }: { item: WardrobeItem }) {
  const { assetStore } = useWardrobe();
  const { imageUrl, loading } = useItemImageUrl(item, assetStore);
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [imageUrl]);

  return (
    <div
      data-testid="item-card-image"
      className="flex aspect-[4/3] w-full items-center justify-center border-b border-neutral-200 bg-[#f7f5ef] p-4"
    >
      {imageUrl && !failed ? (
        <img
          src={imageUrl}
          alt={item.name}
          onError={() => setFailed(true)}
          className="h-full w-full object-contain"
        />
      ) : !loading ? (
        <span className="font-mono text-[10px] tracking-[0.14em] text-neutral-300">
          暂无图像
        </span>
      ) : null}
    </div>
  );
}
