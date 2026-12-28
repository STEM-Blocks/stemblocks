/** What the phone remembers: the favourites, and the blocks that were opened last. Only ids, and only on this phone. */
export type Kept = { favourites: string[]; recent: string[] };
const KEY = "stemblocks-kept";
export const LAST = 6;

const ids = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string"))] : []);
export function read(s: string | null): Kept {
  try {
    const v = JSON.parse(s ?? "{}") as Partial<Record<keyof Kept, unknown>> | null;
    return { favourites: ids(v?.favourites), recent: ids(v?.recent).slice(0, LAST) };
  } catch {
    return { favourites: [], recent: [] };
  }
}
export const opened = (k: Kept, id: string): Kept => ({ ...k, recent: [id, ...k.recent.filter((x) => x !== id)].slice(0, LAST) });
export const turned = (k: Kept, id: string): Kept => ({ ...k, favourites: k.favourites.includes(id) ? k.favourites.filter((x) => x !== id) : [id, ...k.favourites] });

let now: Kept | undefined;
const heard = new Set<() => void>();
export function kept(): Kept {
  if (now) return now;
  let s: string | null = null;
  try {
    s = localStorage.getItem(KEY);
  } catch {
    // Without storage they last as long as the app is open
  }
  return (now = read(s));
}
export function keep(f: (k: Kept) => Kept) {
  now = f(kept());
  try {
    localStorage.setItem(KEY, JSON.stringify(now));
  } catch {
    // The same
  }
  heard.forEach((h) => h());
}
export const watch = (f: () => void) => (heard.add(f), () => void heard.delete(f));
