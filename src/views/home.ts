// Minimal home screen on the data layer. Replaced by the real design later.
import { groupByStatus, statusSummary, type Project, type Site } from '../data';
import { dataLink, dataText, h, type View } from '../dom';
import { projectHref } from '../router';

export function renderHome(site: Site): View {
  const { company, projects } = site;
  const summary = statusSummary(projects);

  const content = h(
    'main',
    {},
    h(
      'header',
      {},
      dataText('h1', company.name, { tabindex: '-1' }),
      company.tagline && dataText('p', company.tagline),
      company.about.map((paragraph) => dataText('p', paragraph)),
      summary.length > 0 &&
        h(
          'ul',
          { 'aria-label': 'Projects by status' },
          summary.map((s) => h('li', {}, `${s.count} `, dataText('span', s.label))),
        ),
    ),
    groupByStatus(projects).map((group, index) =>
      h(
        'section',
        { 'aria-labelledby': `group-${index}` },
        dataText('h2', group.label, { id: `group-${index}` }),
        h('ul', {}, group.projects.map((p) => h('li', {}, projectCard(p)))),
      ),
    ),
    (company.email || company.links.length > 0) &&
      h(
        'footer',
        {},
        company.email &&
          (company.emailHref
            ? dataText('a', company.email, { href: company.emailHref })
            : dataText('span', company.email)),
        company.links.length > 0 &&
          h('ul', {}, company.links.map((link) => h('li', {}, dataLink(link)))),
      ),
  );

  return { title: company.name || 'Projects', content };
}

function projectCard(p: Project): HTMLElement {
  return h(
    'article',
    {},
    h('h3', {}, dataText('a', p.name, { href: projectHref(p.id) })),
    h(
      'p',
      {},
      dataText('strong', p.status.label),
      p.featured && ' · Featured',
      p.statusNote && [' · ', dataText('span', p.statusNote)],
    ),
    p.tagline && dataText('p', p.tagline),
    p.summary && dataText('p', p.summary),
    p.audience && h('p', {}, 'For: ', dataText('span', p.audience)),
  );
}
