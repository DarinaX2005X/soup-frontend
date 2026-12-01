// The answer to the first question a visitor has: can I use this today, and how do I start.
import { formatDate, timeSince, type Project, type StatusKind } from '../../data';
import { dataText, h } from '../../dom';
import { createInstallBlock, createStatusChip } from '../../kit';

/** The status word explained in one plain sentence. An unknown status is shown as given, without one. */
const ANSWERS: Record<Exclude<StatusKind, 'other'>, string> = {
  released: 'Yes. It is ready for everyday use.',
  beta: 'You can try it now. It still changes while it is being tested.',
  in_development: 'Not yet. It is still being built.',
  archived: 'It is no longer worked on and stays here for reference.',
};

export function readinessPanel(p: Project): HTMLElement {
  const { kind } = p.status;
  return h(
    'section',
    { class: 'pp-ready tile', 'aria-labelledby': 'pp-ready', 'data-kind': kind },
    h('h2', { class: 'pp-ready__title t-subheading', id: 'pp-ready' }, 'Can I use it today?'),
    h(
      'div',
      { class: 'pp-ready__answer' },
      createStatusChip(p.status),
      kind !== 'other' && h('p', { class: 't-body' }, ANSWERS[kind]),
      p.statusNote && dataText('p', p.statusNote, { class: 'status-note' }),
    ),
    p.install && install(p.install),
    p.updated && updated(p.updated),
  );
}

function install(command: string): HTMLElement {
  return h(
    'div',
    { class: 'pp-ready__install' },
    h('p', { class: 't-label t-quiet' }, 'To install it, paste this into a terminal:'),
    createInstallBlock(command, 'Install command'),
  );
}

function updated(value: string): HTMLElement {
  const date = formatDate(value);
  const since = date.iso ? timeSince(date.iso) : null;
  return h(
    'p',
    { class: 'pp-ready__updated t-label t-quiet' },
    'Updated ',
    h('time', date.iso ? { datetime: date.iso, class: 't-num' } : { dir: 'auto' }, date.text),
    since && `, ${since}`,
  );
}
