// Small builders shared by the parts of the project page.
import type { Project } from '../../data';
import { dataText, h } from '../../dom';
import { createProjectMark, createStatusChip, pixelIcon, type IconName } from '../../kit';
import { projectHref } from '../../router';

/** A kit icon as an element. The kit returns fixed SVG markup with no data in it. */
export function icon(name: IconName): Element {
  const template = document.createElement('template');
  template.innerHTML = pixelIcon(name);
  return template.content.firstElementChild!;
}

/** The project's pixel mark; archived projects keep theirs, drained of colour. */
export function mark(p: Project, size: '' | 's' | 'm' | 'xl'): SVGSVGElement {
  const classes = [size && `mark--${size}`, p.status.kind === 'archived' && 'mark--muted'].filter(Boolean).join(' ');
  return createProjectMark(p.id, p.name, { className: classes });
}

/** A section of the page: heading and body, built only when there is a body. */
export function block(id: string, title: string, headingClass: string, ...body: Node[]): HTMLElement {
  return h(
    'section',
    { class: `pp-block pp-block--${id}`, 'aria-labelledby': `pp-${id}` },
    h('h2', { class: headingClass, id: `pp-${id}` }, title),
    ...body,
  );
}

/** Another project as a row: its mark, name and status. The whole row is the link. */
export function projectRow(p: Project, caption?: string): HTMLElement {
  return h(
    'a',
    { class: 'pp-row px mark-host', href: projectHref(p.id) },
    mark(p, 's'),
    h(
      'span',
      { class: 'pp-row__text' },
      caption && h('span', { class: 'pp-row__caption t-label t-quiet' }, caption),
      dataText('span', p.name, { class: 'pp-row__name t-body t-strong' }),
      createStatusChip(p.status),
    ),
  );
}
