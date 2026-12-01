// The footer as a place: the company's name, very large, in glowing pixels standing on a strip
// of pixel ground in the dawn (the pixel field draws the dawn behind it); the company mark
// stands on the ground like a landmark, and a few project marks walk across in front of the
// name, stepping between their two frames. The pointer pushes the name's pixels aside like
// water; when it passes over a walker, the walker hops. Only a handful walk (the caller picks
// them, up to five); the footer never lines up every project.
//
// Decorative and hidden from screen readers. It listens to the pointer on `listenOn` (the
// footer) and never takes clicks. Walking pauses when the scene is off screen; under reduced
// motion the marks stand still in a row.

import { createPixelWordmark } from './pixelName';
import { companyMarkSVG, projectMarkSVG } from './projectMark';

export interface FooterSceneOptions {
  companyName?: string;
  /** Projects that walk, in order. More than five are ignored. */
  walkers: Array<{ id: string; name: string }>;
  /** Where pointer movement is watched (default: the scene's parent once mounted). */
  listenOn?: HTMLElement;
  /** When it aborts, the scene stops watching the pointer and the screen (it is being removed). */
  signal?: AbortSignal;
}

const MAX_WALKERS = 5;
const WALK_SECONDS = 34;

function fromMarkup(markup: string): Element {
  const t = document.createElement('template');
  t.innerHTML = markup;
  return t.content.firstElementChild!;
}

export function createFooterScene(options: FooterSceneOptions): HTMLElement {
  const scene = document.createElement('div');
  scene.className = 'walk';
  scene.setAttribute('aria-hidden', 'true');
  // The pixel field draws a glow rising from this scene's ground: an evening sky behind the walkers.
  scene.dataset.field = 'horizon';

  // The name stands on the ground, behind the walkers.
  if (options.companyName) {
    const name = createPixelWordmark(options.companyName);
    name.classList.add('walk__name');
    scene.append(name);
    scene.classList.add('walk--named');
  }

  const track = document.createElement('div');
  track.className = 'walk__track';
  const walkers = options.walkers.slice(0, MAX_WALKERS);
  walkers.forEach((p, i) => {
    const lane = document.createElement('div');
    lane.className = 'walk__lane';
    // Spread over the loop so they never bunch up; a little variation in pace.
    lane.style.setProperty('--walk-delay', `${(-WALK_SECONDS * i) / Math.max(walkers.length, 1)}s`);
    lane.style.setProperty('--walk-time', `${WALK_SECONDS + (i % 2) * 4}s`);
    lane.style.setProperty('--i', String(i));
    const body = document.createElement('div');
    body.className = 'walk__body mark-host';
    body.append(fromMarkup(projectMarkSVG(p.id, p.name, { className: 'mark--s' })));
    lane.append(body);
    track.append(lane);
  });

  if (options.companyName) {
    const home = document.createElement('div');
    home.className = 'walk__home mark-host';
    home.append(fromMarkup(companyMarkSVG(options.companyName, { className: 'mark--m' })));
    track.append(home);
  }

  const ground = document.createElement('div');
  ground.className = 'walk__ground';
  scene.append(track, ground);

  // Hop when the pointer passes over a walker.
  const onMove = (e: PointerEvent) => {
    for (const body of scene.querySelectorAll<HTMLElement>('.walk__body, .walk__home')) {
      const r = body.getBoundingClientRect();
      const near = Math.abs(e.clientX - (r.left + r.width / 2)) < r.width && e.clientY > r.top - 80 && e.clientY < r.bottom + 40;
      if (near && !body.classList.contains('is-hop')) {
        body.classList.add('is-hop');
        window.setTimeout(() => body.classList.remove('is-hop'), 420);
      }
    }
  };

  const io = new IntersectionObserver((entries) => {
    scene.classList.toggle('is-paused', !entries.some((e) => e.isIntersecting));
  });
  // Wire up once the scene is in the document.
  queueMicrotask(() => {
    if (options.signal?.aborted) return;
    const target = options.listenOn ?? scene.parentElement ?? scene;
    target.addEventListener('pointermove', onMove, { passive: true });
    io.observe(scene);
    options.signal?.addEventListener(
      'abort',
      () => {
        target.removeEventListener('pointermove', onMove);
        io.disconnect();
      },
      { once: true },
    );
  });
  return scene;
}
