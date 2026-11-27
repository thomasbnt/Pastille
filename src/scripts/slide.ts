// "Slide to confirm": a simple tap is not enough for a heavy action. With a keyboard or a screen
// reader the handle is a real button: Enter or Space confirms.

import { el } from './dom.ts';

export type SlideTone = 'danger' | 'primary';

/** Part of the track to cover before releasing, to confirm. */
const CONFIRM_AT = 0.9;
/** A primary slider turns green from this point. */
const READY_AT = 0.75;

function chevrons(): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'm6 17 5-5-5-5m7 10 5-5-5-5');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.append(path);
  return svg;
}

export function createSlide(label: string, tone: SlideTone, onConfirm: () => void): HTMLDivElement {
  const handle = el('button', { type: 'button', class: 'slide__handle', 'aria-label': label });
  handle.append(chevrons());
  const track = el(
    'div',
    { class: `slide slide--${tone}` },
    el('span', { class: 'slide__label', 'aria-hidden': 'true' }, label),
    handle,
  );

  let offset = 0;
  let max = 0;
  let startX = 0;
  let dragging = false;
  let confirmed = false;

  const move = (value: number) => {
    offset = value;
    handle.style.transform = `translateX(${value}px)`;
    track.classList.toggle('slide--ready', tone === 'primary' && max > 0 && value / max >= READY_AT);
  };
  const confirm = () => {
    if (confirmed) return;
    confirmed = true;
    onConfirm();
  };
  const release = (commit: boolean) => {
    if (!dragging) return;
    dragging = false;
    track.classList.remove('slide--drag');
    if (commit && max > 0 && offset >= max * CONFIRM_AT) {
      move(max);
      confirm();
    } else {
      move(0);
    }
  };

  handle.addEventListener('pointerdown', (event) => {
    if (confirmed || !event.isPrimary || event.button !== 0) return;
    dragging = true;
    track.classList.add('slide--drag');
    startX = event.clientX - offset;
    max = track.clientWidth - handle.offsetWidth - 8;
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove', (event) => {
    if (dragging) move(Math.min(max, Math.max(0, event.clientX - startX)));
  });
  handle.addEventListener('pointerup', () => release(true));
  // An interrupted gesture never confirms.
  handle.addEventListener('pointercancel', () => release(false));
  // A click without a pointer (detail = 0) comes from the keyboard or assistive technology.
  handle.addEventListener('click', (event) => {
    if (event.detail === 0) confirm();
  });

  return track;
}
