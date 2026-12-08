import { useEffect, useState } from 'react';
import { attachHorizontalDrag } from '@/lib/horizontalDrag';

// A callback ref handles containers appearing after loading or filtering.
export function useHorizontalDragScroll() {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  useEffect(() => element ? attachHorizontalDrag(element) : undefined, [element]);
  return setElement;
}
