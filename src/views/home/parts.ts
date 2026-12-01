// Small pieces the home screen shares between the first screen and the list.
import type { Project } from '../../data';
import { h } from '../../dom';
import { createProjectMark } from '../../kit';

/** Parses markup made by the kit (icons, marks, numerals). Never used for text from the data. */
export function kitNode(markup: string): Element {
  const template = document.createElement('template');
  template.innerHTML = markup;
  return template.content.firstElementChild!;
}

/**
 * The project's picture in the tile shape: its own image when the file is on this site,
 * otherwise (or when the file fails to load) its pixel mark. An image on another host is
 * not requested here; the project page offers it.
 */
export function projectIcon(p: Project, sizeClass: string): Element {
  const mark = () => {
    const svg = createProjectMark(p.id, p.name, { className: sizeClass });
    if (p.status.kind === 'archived') svg.classList.add('mark--muted');
    return svg;
  };
  if (p.image?.kind !== 'local') return mark();
  const img = h('img', {
    class: `mark-img ${sizeClass}`.trim(),
    src: p.image.src,
    alt: '',
    loading: 'lazy',
    decoding: 'async',
  });
  img.addEventListener('error', () => img.replaceWith(mark()), { once: true });
  return img;
}

export const prefersLessMotion = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** "1 project", "40 projects". */
export function projectCount(n: number): string {
  return `${n} ${n === 1 ? 'project' : 'projects'}`;
}

/** Spans on the 12-column grid for n items three to a row, with no row left part empty. */
export function desktopSpans(n: number): number[] {
  const spans = Array<number>(n).fill(4);
  if (n === 1) return [12];
  const widen = n % 3 === 2 ? 2 : n % 3 === 1 ? 4 : 0; // 2 → one row of two, 4 → two rows of two
  for (let i = n - widen; i < n; i++) spans[i] = 6;
  return spans;
}

