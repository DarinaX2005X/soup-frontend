// Small helpers the shell shares between its parts.

/** Turns markup made by the kit (icons, marks) into an element. Never used for data. */
export function kitElement(markup: string): Element {
  const template = document.createElement('template');
  template.innerHTML = markup;
  return template.content.firstElementChild!;
}

const reduce = matchMedia('(prefers-reduced-motion: reduce)');

/** True when the visitor asked the system for less motion. Read at the moment of use. */
export function reducedMotion(): boolean {
  return reduce.matches;
}
