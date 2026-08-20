import type { WardrobeSpace } from '../../lib/wardrobe/types';

export default function WardrobeSwitcher({
  currentWardrobeId,
  onChange,
  wardrobes,
}: {
  currentWardrobeId: string;
  onChange: (wardrobeId: string) => void;
  wardrobes: WardrobeSpace[];
}) {
  return (
    <div
      data-testid="workspace-wardrobe-switcher"
      className="flex flex-wrap gap-x-5 gap-y-2 border-b border-neutral-200 pb-4"
    >
      {wardrobes.map((wardrobe) => {
        const current = wardrobe.id === currentWardrobeId;
        return (
          <button
            key={wardrobe.id}
            type="button"
            onClick={() => onChange(wardrobe.id)}
            className={current
              ? 'border-b border-neutral-900 pb-1 text-xs tracking-[0.12em] text-neutral-900'
              : 'pb-1 text-xs tracking-[0.12em] text-neutral-400 transition-colors hover:text-neutral-900'}
          >
            {wardrobe.name}
          </button>
        );
      })}
    </div>
  );
}
