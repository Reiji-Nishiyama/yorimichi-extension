import type { Mark } from '../../shared/note/types';

const PATHS = {
  good: 'M5 12.5l4.5 4.5L19 7.5',
  caution: 'M12 4L3 20h18L12 4zM12 10v4.5M12 17.2v.1',
  bad: 'M6 6l12 12M18 6L6 18',
  back: 'M19 12H5M11 6l-6 6 6 6',
  external: 'M14 5h5v5M19 5l-8 8M17 14v5H5V7h5',
} satisfies Record<Mark | 'back' | 'external', string>;

/** 線のアイコン（線幅2px）。意味は必ずそばの文字で伝えるので、読み上げからは外す */
export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
