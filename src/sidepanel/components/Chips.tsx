import type { ComponentChildren } from 'preact';

export function ChipGroup({ label, children }: { label: string; children: ComponentChildren }) {
  return (
    <div class="chip-group" role="group" aria-label={label}>
      <span class="chip-label">{label}</span>
      <div class="chips">{children}</div>
    </div>
  );
}

export function Chip(props: { on: boolean; onClick: () => void; label?: string; children: ComponentChildren }) {
  return (
    <button type="button" class="chip" aria-pressed={props.on} aria-label={props.label} onClick={props.onClick}>
      {props.children}
    </button>
  );
}
