// Status chip: the status word first, a three-pip meter beside it as a second cue.
//   released ■■■  beta ■■□  in development ■□□  archived □□□  other: the word only.
// Colours come from components.css (.status[data-kind]).

import type { StatusKind } from '../data/types';

export interface StatusLike {
  kind: StatusKind;
  /** Interface word, or the raw value for an unknown status. */
  label: string;
}

export function createStatusChip(status: StatusLike): HTMLSpanElement {
  const chip = document.createElement('span');
  chip.className = 'status';
  chip.dataset.kind = status.kind;

  if (status.kind !== 'other') {
    const meter = document.createElement('span');
    meter.className = 'status__meter';
    meter.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 3; i++) meter.append(document.createElement('i'));
    chip.append(meter);
  }

  const label = document.createElement('span');
  label.className = 'status__label';
  label.textContent = status.label;
  if (status.kind === 'other') label.dir = 'auto';
  chip.append(label);
  return chip;
}
