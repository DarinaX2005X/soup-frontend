// The project's picture. A local file takes the place of the mark when it is roughly square
// (a logo or an icon); a wide or tall one (a screenshot) gets its own frame below the
// introduction, so it is never cropped. A file on another host is not requested until the
// visitor asks for it. Whatever fails to load falls back to the mark, never to an empty box.
import type { Project } from '../../data';
import { dataText, h } from '../../dom';
import { mark } from './parts';

export interface Picture {
  /** Goes where the mark is: the mark itself or a square picture. */
  tile: Element;
  /** A frame for a wide picture, hidden until the picture turns out to be wide. */
  frame: HTMLElement | null;
  /** The offer to load a picture from another host, for the details. */
  remote: HTMLElement | null;
}

const SQUARE = { min: 0.8, max: 1.25 };

export function projectPicture(p: Project): Picture {
  if (!p.image) return { tile: mark(p, 'xl'), frame: null, remote: null };
  if (p.image.kind === 'external') {
    return { tile: mark(p, 'xl'), frame: null, remote: remotePicture(p.image.url, p.image.host) };
  }

  const img = h('img', { class: 'mark-img mark--xl', alt: '', decoding: 'async' });
  const frame = h('figure', { class: 'pp-shot px', hidden: true });
  img.addEventListener('error', () => img.replaceWith(mark(p, 'xl')), { once: true });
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
  img.src = p.image.src;
  return { tile: img, frame, remote: null };
}

function remotePicture(url: string, host: string): HTMLElement {
  const button = h('button', { type: 'button', class: 'btn btn--secondary' }, 'Show picture');
  const note = h('p', { class: 't-body' }, 'The picture is on ', dataText('span', host, { class: 't-strong' }), '. It loads only if you ask for it.');
  const box = h('div', { class: 'pp-remote' }, note, button);

  button.addEventListener('click', () => {
    button.disabled = true;
    button.textContent = 'Loading picture';
    const img = h('img', { class: 'pp-remote__img', alt: 'Picture of the project' });
    img.addEventListener(
      'load',
      () => box.replaceChildren(img, h('p', { class: 't-label t-quiet' }, 'Loaded from ', dataText('span', host), '.')),
      { once: true },
    );
    img.addEventListener(
      'error',
      () => box.replaceChildren(h('p', { class: 't-body' }, 'The picture could not be loaded from ', dataText('span', host), '.')),
      { once: true },
    );
    img.src = url;
  });
  return box;
}
