import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

export function usePageNavigation<T extends string>(readPage: () => T, order: readonly T[]) {
  const [page, setPage] = useState(readPage);
  const [visited, setVisited] = useState(() => new Set([page]));
  const positions = useRef(new Map<T, number>());
  function fromTop(destination: T) {
    positions.current.delete(destination);
    if (page === destination) document.getElementById('menu-pages')?.scrollTo(0, 0);
  }
  useEffect(() => {
    let current = readPage();
    const scrolls = positions.current;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let turn: ViewTransition | undefined;
    let entry: Animation | undefined;
    function cancel() {
      turn?.skipTransition();
      turn = undefined;
      entry?.cancel();
      document.getElementById('menu-pages')?.removeAttribute('aria-busy');
    }
    function navigate() {
      cancel();
      const next = readPage();
      if (next === current) return;
      const container = document.getElementById('menu-pages');
      const forward = order.indexOf(next) > order.indexOf(current);
      const swap = () => {
        scrolls.set(current, container?.scrollTop || 0);
        current = next;
        flushSync(() => {
          setPage(next);
          setVisited((prev) => (prev.has(next) ? prev : new Set(prev).add(next)));
        });
        container?.scrollTo(0, scrolls.get(next) || 0);
        document.getElementById('main')?.focus({ preventScroll: true });
      };
      if (!container || reduced.matches || document.hidden) return swap();
      if (!document.startViewTransition) {
        swap();
        entry = container.animate(
          [
            {
              opacity: 0.45,
              transformOrigin: 'left',
              transform: 'perspective(2000px) rotateY(' + (forward ? -14 : 14) + 'deg)',
            },
            { opacity: 1, transformOrigin: 'left', transform: 'none' },
          ],
          { duration: 390, easing: 'ease-out' },
        );
        return;
      }
      document.documentElement.dataset.pageDirection = forward ? 'forward' : 'backward';
      container.setAttribute('aria-busy', 'true');
      const pending = document.startViewTransition(() => {
        // Skipped transitions can still receive their callback after a second navigation.
        if (turn === pending) swap();
      });
      turn = pending;
      void pending.finished.finally(() => {
        if (turn === pending) {
          turn = undefined;
          container.removeAttribute('aria-busy');
        }
      });
    }
    window.addEventListener('hashchange', navigate);
    return () => {
      cancel();
      window.removeEventListener('hashchange', navigate);
    };
  }, [readPage, order]);
  return { page, visited, fromTop };
}
