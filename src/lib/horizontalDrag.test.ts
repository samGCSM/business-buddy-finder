import { describe, expect, test } from 'bun:test';
import { canStartDrag, dragIntent, dragScrollLeft, attachHorizontalDrag } from './horizontalDrag';

describe('wide list drag rules', () => {
  test('only primary mouse dragging on overflowing ordinary cells starts', () => {
    expect(canStartDrag('mouse', 0, false, true, false)).toBe(true);
    for (const args of [ ['touch', 0, false, true, false], ['mouse', 2, false, true, false], ['mouse', 0, true, true, false], ['mouse', 0, false, false, false], ['mouse', 0, false, true, true] ] as const) {
      expect(canStartDrag(...args)).toBe(false);
    }
  });
  test('small clicks stay pending and vertical gestures do not drag', () => {
    expect(dragIntent(5, 1)).toBe('pending');
    expect(dragIntent(-6, 1)).toBe('horizontal');
    expect(dragIntent(2, 8)).toBe('vertical');
  });
  test('dragging left reveals right columns and never exceeds either edge', () => {
    expect(dragScrollLeft(100, -50, 500)).toBe(150);
    expect(dragScrollLeft(100, 50, 500)).toBe(50);
    expect(dragScrollLeft(100, 200, 500)).toBe(0);
    expect(dragScrollLeft(100, -800, 500)).toBe(500);
  });
});


test('cancel, blur and unmount clear dragging and release listeners', () => {
  const originalResize = globalThis.ResizeObserver;
  const originalMutation = globalThis.MutationObserver;
  class Observer { observe() {} disconnect() {} }
  globalThis.ResizeObserver = Observer as any;
  globalThis.MutationObserver = Observer as any;
  try {
    const win = new EventTarget();
    const element = Object.assign(new EventTarget(), {
      dataset: {} as Record<string, string>, scrollWidth: 1000, clientWidth: 400,
      clientHeight: 200, scrollLeft: 0, firstElementChild: null,
      ownerDocument: { defaultView: win, getSelection: () => ({ removeAllRanges() {} }) },
      getBoundingClientRect: () => ({ top: 0, left: 0 }),
    });
    const send = (target: EventTarget, type: string, x: number) => {
      const event = new Event(type, { cancelable: true });
      Object.defineProperties(event, {
        target: { value: { closest: () => null } }, pointerId: { value: 1 },
        pointerType: { value: 'mouse' }, button: { value: 0 }, buttons: { value: 1 },
        shiftKey: { value: false }, clientX: { value: x }, clientY: { value: 30 },
      });
      target.dispatchEvent(event);
    };
    const cleanup = attachHorizontalDrag(element as any);
    for (const finish of ['pointercancel', 'blur']) {
      send(element, 'pointerdown', 100);
      send(win, 'pointermove', 50);
      expect(element.dataset.dragging).toBe('true');
      send(win, finish, 50);
      expect(element.dataset.dragging).toBeUndefined();
    }
    send(element, 'pointerdown', 100);
    send(win, 'pointermove', 50);
    cleanup();
    expect(element.dataset.dragging).toBeUndefined();
    expect(element.dataset.dragScrollable).toBeUndefined();
    const lastScroll = element.scrollLeft;
    send(element, 'pointerdown', 100);
    send(win, 'pointermove', 10);
    expect(element.scrollLeft).toBe(lastScroll);
  } finally {
    globalThis.ResizeObserver = originalResize;
    globalThis.MutationObserver = originalMutation;
  }
});
