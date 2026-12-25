import { useCallback, useEffect, useState } from 'preact/hooks';
import { browser } from 'wxt/browser';
import { FLAGS, NO_FILTERS, PEOPLE_CHOICES, SORTS, type Filters, type Flag, type Sort } from './shops';

/**
 * ブラウザ内に保存するのは、絞り込み条件と設定だけ（docs/04-architecture.md 7章）。
 * 店名・メモなど、Googleの画面から読んだ内容は保存しない。
 */
export function toStored({ keyword, minPeople, flags, showNoInfo, sort }: Filters) {
  return { filters: { keyword, minPeople, flags }, settings: { showNoInfo, sort } };
}

/** 保存された値を確かめながら読む。前の版の値や壊れた値は初期値に戻す */
export function fromStored(stored: Record<string, unknown>): Filters {
  const filters = asObject(stored.filters);
  const settings = asObject(stored.settings);
  const known: readonly Flag[] = [...FLAGS.parking, ...FLAGS.welcome];
  return {
    keyword: typeof filters.keyword === 'string' ? filters.keyword : NO_FILTERS.keyword,
    minPeople: PEOPLE_CHOICES.find((n) => n === filters.minPeople),
    flags: Array.isArray(filters.flags) ? known.filter((f) => (filters.flags as unknown[]).includes(f)) : [],
    showNoInfo: settings.showNoInfo === true,
    sort: SORTS.find((s) => s === settings.sort) ?? (NO_FILTERS.sort satisfies Sort),
  };
}

function asObject(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

/** 前回の条件で始め、変えるたびに保存する。保存に失敗しても絞り込みは使える */
export function useFilters(): [Filters, (filters: Filters) => void] {
  const [filters, setFilters] = useState<Filters>();
  useEffect(() => {
    browser.storage.local.get(['filters', 'settings']).then(
      // 読み終わる前に利用者が条件を変えていたら、そちらを優先する
      (stored) => setFilters((current) => current ?? fromStored(stored)),
      () => {},
    );
  }, []);
  const update = useCallback((next: Filters) => {
    setFilters(next);
    browser.storage.local.set(toStored(next)).catch(() => {});
  }, []);
  return [filters ?? NO_FILTERS, update];
}
