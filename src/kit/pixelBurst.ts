// A small burst of pixels from a control, for a done action (a command copied).
// Decorative, outside the control, never in the way of the pointer; nothing under reduced motion.

export interface BurstOptions {
  /** Pixel colour. Defaults to the element's --released (the "done" green). */
  color?: string;
  /** Number of pixels. */
  count?: number;
}

export function pixelBurst(anchor: Element, options: BurstOptions = {}): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !anchor.isConnected) return;
  const rect = anchor.getBoundingClientRect();
  const cs = getComputedStyle(anchor);
  const color = options.color ?? (cs.getPropertyValue('--released').trim() || cs.color);
  const count = options.count ?? 10;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  for (let i = 0; i < count; i++) {
    const bit = document.createElement('span');
    bit.setAttribute('aria-hidden', 'true');
    const size = i % 3 === 0 ? 6 : 4;
    Object.assign(bit.style, {
      position: 'fixed',
      left: `${Math.round(cx - size / 2)}px`,
      top: `${Math.round(cy - size / 2)}px`,
      width: `${size}px`,
      height: `${size}px`,
      background: color,
      pointerEvents: 'none',
      zIndex: '40',
    });
    document.body.append(bit);
    const angle = (i / count) * Math.PI * 2 + (i % 2 ? 0.25 : -0.1);
    const reach = rect.width / 2 + 14 + (i % 3) * 8;
    const dx = Math.round(Math.cos(angle) * reach);
    const dy = Math.round(Math.sin(angle) * (rect.height / 2 + 14 + (i % 3) * 6));
    const animation = bit.animate(
      [
        { transform: 'translate(0, 0)', opacity: 1 },
        { transform: `translate(${Math.round(dx * 0.7)}px, ${Math.round(dy * 0.7)}px)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${dx}px, ${dy}px)`, opacity: 0 },
      ],
      { duration: 460, easing: 'steps(6, end)' },
    );
    animation.onfinish = () => bit.remove();
  }
}
