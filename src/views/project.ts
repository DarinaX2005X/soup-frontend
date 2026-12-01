// Minimal project page on the data layer: every field that has a value. Replaced by the real design later.
import { formatDate, getChildren, getParent, type Project, type ProjectImage, type Site } from '../data';
import { dataLink, dataText, h, type View } from '../dom';
import { projectHref } from '../router';

export function renderProject(site: Site, p: Project): View {
  const parent = getParent(site, p);
  const children = getChildren(site, p);
  const updated = formatDate(p.updated);

  const details: [string, Node][] = [];
  if (p.category) details.push(['Category', dataText('span', p.category)]);
  if (p.license) details.push(['License', dataText('span', p.license)]);
  if (p.updated) {
    details.push(['Updated', h('time', updated.iso ? { datetime: updated.iso } : {}, updated.text)]);
  }
  if (parent) details.push(['Part of', projectLink(parent)]);
  if (children.length > 0) {
    details.push(['Includes', h('ul', {}, children.map((c) => h('li', {}, projectLink(c))))]);
  }
  if (p.tags.length > 0) {
    details.push(['Tags', h('ul', {}, p.tags.map((tag) => h('li', {}, dataText('span', tag))))]);
  }

  const content = h(
    'main',
    {},
    h('nav', {}, h('a', { href: '#/' }, 'All projects')),
    h(
      'article',
      {},
      h(
        'header',
        {},
        dataText('h1', p.name, { tabindex: '-1' }),
        h(
          'p',
          {},
          dataText('strong', p.status.label),
          p.featured && ' · Featured',
          p.statusNote && [' · ', dataText('span', p.statusNote)],
        ),
        p.tagline && dataText('p', p.tagline),
      ),
      p.image && projectImage(p.image),
      p.summary && dataText('p', p.summary),
      p.audience && h('p', {}, 'For: ', dataText('span', p.audience)),
      p.description.length > 0 &&
        section('About', p.description.map((paragraph) => dataText('p', paragraph))),
      p.highlights.length > 0 &&
        section(
          'In numbers',
          h(
            'ul',
            {},
            p.highlights.map((x) =>
              h('li', {}, x.value && dataText('strong', x.value), x.value && x.label && ' ', x.label && dataText('span', x.label)),
            ),
          ),
        ),
      p.features.length > 0 &&
        section(
          'What it does',
          h(
            'ul',
            {},
            p.features.map((f) => h('li', {}, f.title && dataText('h3', f.title), f.text && dataText('p', f.text))),
          ),
        ),
      p.install && section('Install', h('pre', {}, dataText('code', p.install, { dir: 'ltr' }))),
      p.links.length > 0 && section('Links', h('ul', {}, p.links.map((link) => h('li', {}, dataLink(link))))),
      details.length > 0 &&
        section('Details', h('dl', {}, details.map(([term, value]) => h('div', {}, h('dt', {}, term), h('dd', {}, value))))),
    ),
  );

  return { title: p.name, content };
}

function section(title: string, ...body: (Node | Node[])[]): HTMLElement {
  return h('section', {}, h('h2', {}, title), ...body);
}

function projectLink(p: Project): HTMLElement {
  return dataText('a', p.name, { href: projectHref(p.id) });
}

/** Local images load right away; an image on another host loads only when the visitor asks. */
function projectImage(image: ProjectImage): HTMLElement {
  if (image.kind === 'local') {
    const figure = h('figure', {});
    const img = h('img', { alt: '', decoding: 'async' });
    img.addEventListener('error', () => figure.remove());
    img.src = image.src;
    figure.append(img);
    return figure;
  }

  const button = h('button', { type: 'button' }, 'Show image');
  const figure = h(
    'figure',
    {},
    h('figcaption', {}, 'The image is hosted on ', dataText('span', image.host), '. ', button),
  );
  button.addEventListener('click', () => {
    const img = h('img', { alt: '' });
    img.addEventListener('error', () => figure.replaceChildren(h('figcaption', {}, 'The image could not be loaded.')));
    img.src = image.url;
    figure.replaceChildren(img);
  });
  return figure;
}
