// Checks that run inside the page (passed to page.evaluate, so this function must not use
// anything from outside its own body). Returns { fails, warns }, each item { check, message }.
//
// expect: [{ field, value } | { field, pattern } | { field, imageSrc }, optional selector and level]
// forbid: texts from the public site.json that must not be on the page
// mode:   'home' (cut text is fine when the full text is one click away) or 'project'
export function inspectPage({ expect, forbid, mode }) {
  const fails = [];
  const warns = [];
  const add = (level, check, message) => (level === 'warn' ? warns : fails).push({ check, message });
  const norm = (s) => String(s).normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase();
  const short = (s) => {
    const t = String(s).replace(/\s+/g, ' ').trim();
    return t.length > 50 ? `${t.slice(0, 47)}…` : t;
  };
  const describe = (el) => `<${el.localName}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''}>`;
  const root = document.body;
  const doc = document.documentElement;
  const text = norm(root.innerText);

  // Every expected field is visible as text.
  for (const e of expect) {
    let ok;
    if (e.imageSrc) ok = [...document.images].some((img) => img.src === e.imageSrc);
    else if (e.pattern) ok = new RegExp(e.pattern, 'i').test(text);
    else ok = (e.value && text.includes(norm(e.value))) || Boolean(e.selector && document.querySelector(e.selector));
    if (!ok) add(e.level, e.check ?? 'field shown', `${e.field} not shown: "${short(e.value || e.imageSrc || e.pattern || e.selector)}"`);
  }

  // Nothing from the public data when another site.json is loaded.
  const withTitle = `${text} ${norm(document.title)}`;
  for (const value of forbid) {
    if (withTitle.includes(norm(value))) add('fail', 'gate #2', `public data left on page: "${short(value)}"`);
  }

  // No "null", "undefined" or "[object Object]" in text or attributes.
  const junk = /\b(undefined|null|NaN)\b|\[object Object\]/;
  const junkMatch = `${root.innerText}\n${document.title}`.match(junk);
  if (junkMatch) add('fail', 'no null/undefined', `the word "${junkMatch[0]}" is on the page`);
  for (const el of root.querySelectorAll('*')) {
    for (const attr of el.attributes) {
      if (/^(undefined|null|NaN)$|\/(undefined|null)$|\[object Object\]/.test(attr.value)) {
        add('fail', 'no null/undefined', `${describe(el)} ${attr.name}="${short(attr.value)}"`);
      }
    }
  }

  // Data stays text: no script from the data ran, no unsafe links, no handlers.
  if (window.__pwned || document.title === 'XSS') add('fail', 'gate #6', 'a script from the data ran');
  for (const a of document.querySelectorAll('a[href], area[href]')) {
    let protocol;
    try {
      protocol = new URL(a.getAttribute('href'), location.href).protocol;
    } catch {
      protocol = 'invalid';
    }
    if (!['http:', 'https:', 'mailto:'].includes(protocol)) {
      add('fail', 'gate #6', `unsafe link href="${short(a.getAttribute('href'))}"`);
    }
  }
  for (const el of root.querySelectorAll('script, iframe, object, embed')) add('fail', 'gate #6', `${describe(el)} inside the page`);
  for (const el of root.querySelectorAll('*')) {
    for (const attr of el.attributes) {
      if (/^on/i.test(attr.name)) add('fail', 'gate #6', `${describe(el)} has ${attr.name}`);
    }
  }

  // No horizontal page scroll.
  if (doc.scrollWidth > doc.clientWidth) {
    add('fail', 'gate #7', `page scrolls sideways: ${doc.scrollWidth}px wide in ${doc.clientWidth}px`);
  }

  // Text geometry: every line of text as a rectangle.
  const styles = new Map();
  const style = (el) => {
    if (!styles.has(el)) styles.set(el, getComputedStyle(el));
    return styles.get(el);
  };
  const boxes = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!node.data.trim() || !el || el.closest('[aria-hidden="true"], script, style, noscript, template')) continue;
    const s = style(el);
    if (s.visibility !== 'visible' || Number(s.opacity) === 0) continue;
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) {
      if (rect.width >= 1 && rect.height >= 1) boxes.push({ el, rect });
    }
  }

  // Text cut off: outside the screen, or outside an ancestor that hides overflow.
  const reported = new Set();
  // A clamped line is fine on home when the card links to the page with the full text.
  const cut = (el, why, canBeClamp) => {
    if (reported.has(el)) return;
    reported.add(el);
    // A clamped text on a home card with its "Read all" button under it can be read in full.
    if (canBeClamp && el.closest('.home-card__clamp')?.nextElementSibling?.matches('.home-card__more')) return;
    const readable =
      canBeClamp &&
      (el.closest('[title]') ||
        (mode === 'home' && (el.closest('a[href*="#/projects/"]') || el.closest('li, article')?.querySelector('a[href*="#/projects/"]'))));
    add(readable ? 'warn' : 'fail', 'text not cut off', `${describe(el)} "${short(el.textContent)}" ${why}`);
  };
  const vw = doc.clientWidth;
  const shown = []; // boxes a sighted visitor sees, for the overlap check
  for (const box of boxes) {
    const { el, rect } = box;
    let clipped = false;
    let scrollable = false;
    for (let a = el; a && a !== doc; a = a.parentElement) {
      const s = style(a);
      if (s.display === 'inline' || s.display === 'contents') continue; // overflow does not apply
      const frame = a.getBoundingClientRect();
      if (frame.width <= 1 || frame.height <= 1) {
        clipped = 'hidden'; // visually hidden on purpose (screen-reader text)
        break;
      }
      const slackY = Math.max(2, rect.height * 0.25);
      const hidesX = /hidden|clip/.test(s.overflowX);
      const hidesY = /hidden|clip/.test(s.overflowY);
      const outX = rect.left < frame.left - 1 || rect.right > frame.right + 1;
      const outY = rect.top < frame.top - slackY || rect.bottom > frame.bottom + slackY;
      if ((/auto|scroll/.test(s.overflowX) && outX) || (/auto|scroll/.test(s.overflowY) && outY)) {
        scrollable = true; // the visitor can scroll this box to read the rest
        break;
      }
      if ((hidesX && outX) || (hidesY && outY)) {
        clipped = true;
        break;
      }
    }
    if (clipped === 'hidden') continue;
    if (scrollable) continue; // part of it is scrolled out of view, so it cannot cover anything
    if (!clipped) shown.push(box);
    if (clipped) cut(el, 'is cut off by its box', true);
    else if (rect.right > vw + 1 || rect.left < -1) cut(el, 'goes past the edge of the screen');
  }

  // Overlapping text from different elements.
  shown.sort((a, b) => a.rect.top - b.rect.top);
  const overlaps = new Set();
  for (let i = 0; i < shown.length; i++) {
    const a = shown[i];
    for (let j = i + 1; j < shown.length && shown[j].rect.top < a.rect.bottom; j++) {
      const b = shown[j];
      if (a.el === b.el) continue;
      const ix = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
      const iy = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
      if (ix > 2 && iy > 0.3 * Math.min(a.rect.height, b.rect.height)) {
        const key = `${describe(a.el)}|${describe(b.el)}`;
        if (overlaps.has(key)) continue;
        overlaps.add(key);
        add('fail', 'no overlap', `"${short(a.el.textContent)}" overlaps "${short(b.el.textContent)}"`);
      }
    }
  }

  // Empty boxes: something visible with nothing in it, or a heading with nothing under it.
  const MEDIA = 'img, svg, video, canvas, picture, iframe, input, select, textarea, object';
  const CONTENT = /^(p|li|h[1-6]|dd|dt|figcaption|blockquote|pre|code|a|button|label|td|th|caption|summary|ul|ol|dl|section|article|aside|nav|figure|header|footer)$/;
  const hasPseudo = (el) =>
    ['::before', '::after'].some((p) => !['none', 'normal', '""'].includes(getComputedStyle(el, p).content));
  for (const el of root.querySelectorAll('*')) {
    if (el.matches(`${MEDIA}, br, hr, wbr, script, style, noscript, template, option, source`)) continue;
    if (el.closest('[aria-hidden="true"], svg')) continue;
    if (el.textContent.trim() || el.querySelector(MEDIA)) continue;
    if (el.getAttribute('aria-label') || ['img', 'separator', 'presentation'].includes(el.getAttribute('role'))) continue;
    const rect = el.getBoundingClientRect();
    const s = style(el);
    if (rect.width < 1 || rect.height < 1 || s.visibility !== 'visible' || hasPseudo(el)) continue;
    const painted =
      s.backgroundColor !== 'rgba(0, 0, 0, 0)' ||
      s.backgroundImage !== 'none' ||
      s.boxShadow !== 'none' ||
      ['Top', 'Right', 'Bottom', 'Left'].some((side) => parseFloat(s[`border${side}Width`]) > 0 && s[`border${side}Style`] !== 'none');
    if (painted || CONTENT.test(el.localName)) add('fail', 'no empty boxes', `${describe(el)} is empty`);
  }
  for (const block of root.querySelectorAll('section, article, aside, figure, dl, ul, ol, nav')) {
    const headings = [...block.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((h) => h.innerText).join(' ');
    if (headings && norm(block.innerText) === norm(headings) && !block.querySelector(MEDIA)) {
      add('fail', 'no empty boxes', `${describe(block)} has only a heading "${short(headings)}"`);
    }
  }

  return { fails, warns };
}
