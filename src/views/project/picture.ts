// The project's picture. A local file takes the place of the mark when it is roughly square
// (a logo or an icon), in the same tile and size as a mark; a wide or tall one (a screenshot)
// gets its own frame below the introduction, so it is never cropped.
//
// A picture that cannot be shown still is a field of the data, so its value is listed in the
// details: a file on another host as a link to it (it is never requested while the page
// loads), a value that is not an address of a picture as text, and a file of this site that
// failed to load as its path. Whatever fails falls back to the mark, never to an empty box.
import type { Project } from '../../data';
import { dataLink, dataText, h } from '../../dom';
import { safeHref } from '../../data';
import { mark } from './parts';

export interface Picture {
  /** Goes where the mark is: the mark itself or a square picture. */
  tile: Element;
  /** A frame for a wide picture, hidden until the picture turns out to be wide. */
  frame: HTMLElement | null;
  /** The value of the picture field for the details, when the picture is not shown. */
  detail: HTMLElement | null;
}

const SQUARE = { min: 0.8, max: 1.25 };

export function projectPicture(p: Project): Picture {
  const image = p.image;
  if (!image) return { tile: mark(p, 'xl'), frame: null, detail: null };
  if (image.kind === 'external') {
    const link = dataLink({ kind: 'other', label: image.raw, url: image.url, href: safeHref(image.url) }, { class: 'link pp-detail__url' });
    return { tile: mark(p, 'xl'), frame: null, detail: link };
  }
  if (image.kind === 'unusable') {
    return { tile: mark(p, 'xl'), frame: null, detail: dataText('span', image.raw, { class: 'pp-detail__url' }) };
  }

  const img = h('img', { class: 'mark-img mark--xl', alt: '', decoding: 'async' });
  const frame = h('figure', { class: 'pp-shot px', hidden: true });
  // Filled only if the file does not load; until then the details have no picture row.
  const detail = h('span', { class: 'pp-detail__url', hidden: true });
  img.addEventListener(
    'error',
    () => {
      img.replaceWith(mark(p, 'xl'));
      detail.replaceChildren(dataText('span', image.raw), h('span', { class: 't-quiet' }, ', the file could not be loaded'));
      detail.hidden = false;
      detail.dispatchEvent(new Event('picture-detail', { bubbles: true }));
    },
    { once: true },
  );
  img.addEventListener(
    'load',
    () => {
      const ratio = img.naturalWidth / img.naturalHeight;
      if (!ratio || (ratio >= SQUARE.min && ratio <= SQUARE.max)) return;
      img.replaceWith(mark(p, 'xl'));
      img.className = 'pp-shot__img';
      frame.append(img);
      frame.hidden = false;
    },
    { once: true },
  );
  img.src = image.src;
  return { tile: img, frame, detail };
}
