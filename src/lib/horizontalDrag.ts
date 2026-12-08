export const INTERACTIVE_TARGETS = 'a,button,input,textarea,select,label,[role="button"],[role="checkbox"],[role="combobox"],[role="switch"],[role="slider"],[role="link"],[contenteditable]:not([contenteditable="false"]),[data-no-drag]';

export function canStartDrag(pointerType: string, button: number, shiftKey: boolean, overflows: boolean, interactive: boolean) {
  return pointerType === 'mouse' && button === 0 && !shiftKey && overflows && !interactive;
}

export function dragIntent(dx: number, dy: number): 'pending' | 'horizontal' | 'vertical' {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return 'pending';
  return Math.abs(dx) > Math.abs(dy) ? 'horizontal' : 'vertical';
}

export function dragScrollLeft(start: number, dx: number, max: number) {
  return Math.max(0, Math.min(max, start - dx));
}

// Window listeners keep a drag reliable outside the container; cleanup is shared by
// release, cancellation, window blur and unmount. Touch remains native scrolling.
export function attachHorizontalDrag(element: HTMLDivElement) {
  let pending: { id: number; x: number; y: number; left: number } | null = null;
  let dragging = false;
  let suppressClick = false;
  let clickTimer: ReturnType<typeof setTimeout>;
  const win = element.ownerDocument.defaultView!;
  const updateOverflow = () => {
    element.dataset.dragScrollable = String(element.scrollWidth > element.clientWidth + 1);
  };
  const end = () => {
    pending = null;
    dragging = false;
    delete element.dataset.dragging;
    // The browser's click follows pointerup before this timer runs.
    clearTimeout(clickTimer);
    clickTimer = setTimeout(() => { suppressClick = false; }, 0);
  };
  const down = (event: PointerEvent) => {
    suppressClick = false;
    clearTimeout(clickTimer);
    updateOverflow();
    const target = event.target as Element;
    if (!canStartDrag(event.pointerType, event.button, event.shiftKey,
      element.dataset.dragScrollable === 'true', Boolean(target.closest(INTERACTIVE_TARGETS)))) return;
    // Leave the native scrollbar usable as well as the table cells.
    const rect = element.getBoundingClientRect();
    if (event.clientY >= rect.top + element.clientHeight || event.clientX >= rect.left + element.clientWidth) return;
    pending = { id: event.pointerId, x: event.clientX, y: event.clientY, left: element.scrollLeft };
  };
  const move = (event: PointerEvent) => {
    if (!pending || pending.id !== event.pointerId) return;
    if (event.buttons !== 1 || event.shiftKey) { end(); return; }
    const dx = event.clientX - pending.x;
    const dy = event.clientY - pending.y;
    if (!dragging) {
      const intent = dragIntent(dx, dy);
      if (intent === 'vertical') { end(); return; }
      if (intent !== 'horizontal') return;
      dragging = true;
      suppressClick = true;
      element.dataset.dragging = 'true';
      element.ownerDocument.getSelection()?.removeAllRanges();
    }
    event.preventDefault();
    element.scrollLeft = dragScrollLeft(pending.left, dx, element.scrollWidth - element.clientWidth);
  };
  const up = (event: PointerEvent) => { if (pending?.id === event.pointerId) end(); };
  const click = (event: MouseEvent) => {
    if (suppressClick) { event.preventDefault(); event.stopImmediatePropagation(); }
  };
  element.addEventListener('pointerdown', down);
  element.addEventListener('click', click, true);
  win.addEventListener('pointermove', move, { passive: false });
  win.addEventListener('pointerup', up);
  win.addEventListener('pointercancel', up);
  win.addEventListener('blur', end);
  const resize = new ResizeObserver(updateOverflow);
  resize.observe(element);
  if (element.firstElementChild) resize.observe(element.firstElementChild);
  const mutations = new MutationObserver(() => {
    if (element.firstElementChild) resize.observe(element.firstElementChild);
    updateOverflow();
  });
  mutations.observe(element, { childList: true, subtree: true, characterData: true });
  updateOverflow();
  return () => {
    end();
    clearTimeout(clickTimer);
    delete element.dataset.dragScrollable;
    element.removeEventListener('pointerdown', down);
    element.removeEventListener('click', click, true);
    win.removeEventListener('pointermove', move);
    win.removeEventListener('pointerup', up);
    win.removeEventListener('pointercancel', up);
    win.removeEventListener('blur', end);
    resize.disconnect();
    mutations.disconnect();
  };
}
