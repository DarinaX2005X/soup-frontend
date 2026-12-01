// Install command with a copy button. The command is data: it only ever goes in textContent.

import { pixelIcon } from './icons';
import { pixelBurst } from './pixelBurst';

const DONE_MS = 1600;

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the old way.
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.append(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}

function selectContents(node: Node): void {
  const range = document.createRange();
  range.selectNodeContents(node);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/** <div class="install"> with "$", the command and a Copy button that answers "Copied". */
export function createInstallBlock(command: string, label = 'Install command'): HTMLDivElement {
  const block = document.createElement('div');
  block.className = 'install';
  block.setAttribute('role', 'group');
  // The whole command is in the name and the tooltip too: on a narrow screen only its start is
  // in view until the line is scrolled.
  block.setAttribute('aria-label', `${label}: ${command}`);
  block.title = command;

  const prompt = document.createElement('span');
  prompt.className = 'install__prompt';
  prompt.setAttribute('aria-hidden', 'true');
  prompt.textContent = '$';

  const code = document.createElement('code');
  code.className = 'install__cmd';
  code.textContent = command;
  // A command stays on one line, as it is typed. A long one scrolls inside the block (the
  // keyboard can scroll it too) and fades at the edge that has more of it.
  code.tabIndex = 0;
  const edges = () => {
    const more = code.scrollWidth - code.clientWidth;
    code.classList.toggle('has-more-end', more > 1 && code.scrollLeft < more - 1);
    code.classList.toggle('has-more-start', more > 1 && code.scrollLeft > 1);
  };
  code.addEventListener('scroll', edges, { passive: true });
  if (typeof ResizeObserver === 'function') new ResizeObserver(edges).observe(code);

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn';
  const icon = document.createElement('span');
  icon.className = 'install__icon';
  icon.innerHTML = pixelIcon('copy');
  const text = document.createElement('span');
  text.className = 'install__label';
  text.textContent = 'Copy';
  button.append(icon, text);

  const live = document.createElement('span');
  live.className = 'visually-hidden';
  live.setAttribute('aria-live', 'polite');

  let timer = 0;
  button.addEventListener('click', async () => {
    const ok = await copyText(command);
    window.clearTimeout(timer);
    if (ok) {
      button.dataset.state = 'done';
      icon.innerHTML = pixelIcon('check');
      text.textContent = 'Copied';
      live.textContent = 'Command copied';
      pixelBurst(button);
    } else {
      selectContents(code);
      text.textContent = 'Press Ctrl+C';
      live.textContent = 'Command selected, press Ctrl+C to copy';
    }
    timer = window.setTimeout(() => {
      delete button.dataset.state;
      icon.innerHTML = pixelIcon('copy');
      text.textContent = 'Copy';
      live.textContent = '';
    }, DONE_MS);
  });

  block.append(prompt, code, button, live);
  return block;
}
