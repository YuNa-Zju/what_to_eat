import { useEffect, useState } from 'react';

const key = 'what-to-eat:wishlist:v1';
function readList(): Set<string> {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    if (Array.isArray(ids)) return new Set(ids.filter((id) => typeof id === 'string'));
  } catch {
    /* The list can also be used in memory. */
  }
  return new Set();
}
export function useWishlist(notify: (message: string, error?: boolean) => void) {
  const [ids, setIds] = useState(readList);
  useEffect(() => {
    const refresh = (e: StorageEvent) => {
      if (e.key === key || e.key === null) setIds(readList());
    };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);
  function toggle(id: string) {
    const next = new Set(ids);
    if (!next.delete(id)) next.add(id);
    setIds(next);
    try {
      localStorage.setItem(key, JSON.stringify([...next]));
    } catch {
      notify('浏览器无法保存，想吃清单仅在当前页面可用', true);
    }
  }
  return { ids, toggle };
}
export type Wishlist = ReturnType<typeof useWishlist>;
