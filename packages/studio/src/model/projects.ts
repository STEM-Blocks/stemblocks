/**
 * What belongs together: blocks with their versions, the conversations about them, and the list of blocks still to be made. The browser keeps one small entry for
 * each project. The blocks themselves stay in `Drafts`, and what was said in `Chats`.
 */
import type { Proposal } from "../ai/plan.ts";
import type { Draft, Drafts, Store } from "./drafts.ts";

/** A version of the block. `id` is the name of its draft */
export type Version = { id: string; name: string; /** The block it belongs to. A project from before there were several has none */ part?: string; /** The title of the block, for the list */ title?: string };
/** A block that an assistant has proposed. `from` is the answer that has it, in the conversation `chat` */
export type Planned = Proposal & { id: string; from: string; chat: string; state: "new" | "yes" | "no" | "making" | "made" | "failed"; /** The block that came of it */ part?: string; /** Why it failed */ why?: string; tokens?: number };
/** A block of a project, with its versions */
export type Part = { id: string; title?: string; versions: Version[] };
/** `block` is the version that the conversation works on */
export type ChatRow = { id: string; title: string; at: number; block: string; /** The person chose the title, or an AI model did. Otherwise it is what was asked first */ named?: "person" | "ai"; /** It holds a list of blocks, so it belongs to the whole project */ plan?: true };
export type Project = {
  id: string;
  title: string;
  /** The person chose the title. Otherwise it follows the title of the block */
  named: boolean;
  /** An AI model made the title from the conversations */
  called?: boolean;
  at: number;
  versions: Version[];
  chats: ChatRow[];
  /** What was open last */
  block: string;
  chat: string | null;
  plan?: Planned[];
};
/** The blocks of a project, in the order in which they came */
export function partsOf(p: Pick<Project, "versions">): Part[] {
  const all = new Map<string, Part>();
  for (const v of p.versions) {
    const id = v.part ?? "";
    const part = all.get(id) ?? { id, versions: [] };
    part.versions.push(v);
    part.title = v.title ?? part.title;
    all.set(id, part);
  }
  return [...all.values()];
}
export const partOf = (p: Pick<Project, "versions">, version: string | null): Part | undefined => partsOf(p).find((x) => x.versions.some((v) => v.id === version));
const STATES = ["new", "yes", "no", "making", "made", "failed"];
const planned = (v: unknown): v is Planned => {
  const x = v as Planned | null;
  return !!x && str(x.id) && str(x.from) && str(x.chat) && str(x.title) && str(x.learn) && STATES.includes(x.state) && Array.isArray(x.sketch) && x.sketch.every(str) && [x.file, x.pages, x.part, x.why].every((s) => s === undefined || str(s));
};
const KEY = "stemblocks-studio:project:";
type Way = (p: Project) => Partial<Project>;
const str = (v: unknown): v is string => typeof v === "string";
export const newId = (): string => crypto.randomUUID().slice(0, 8);

function clean(id: string, v: unknown): Project | null {
  const p = v as Partial<Project> | null;
  if (!p || typeof p !== "object" || !Array.isArray(p.versions)) return null;
  const versions = p.versions.filter((x) => x && str(x.id)).map((x, i) => ({ id: x.id, name: str(x.name) ? x.name : `Version ${i + 1}`, ...(str(x.part) && { part: x.part }), ...(str(x.title) && { title: x.title }) }));
  const plan = (Array.isArray(p.plan) ? p.plan : []).filter(planned);
  if (!versions.length) return null;
  const has = (b: unknown): b is string => versions.some((x) => x.id === b);
  const chats = (Array.isArray(p.chats) ? p.chats : []).filter((c) => c && str(c.id)).map((c) => ({ id: c.id, title: str(c.title) ? c.title : "Conversation", at: Number(c.at) || 0, block: has(c.block) ? c.block : versions[0].id, ...((c.named === "person" || c.named === "ai") && { named: c.named }), ...(c.plan === true && { plan: true as const }) }));
  return { id, title: str(p.title) ? p.title : "Untitled", named: p.named === true, ...(p.called === true && { called: true }), at: Number(p.at) || 0, versions, chats, block: has(p.block) ? p.block : versions[0].id, chat: chats.some((c) => c.id === p.chat) ? p.chat! : null, ...(plan.length && { plan }) };
}

const parse = (id: string, raw: string | null): Project | null => {
  try {
    return clean(id, JSON.parse(raw ?? "null"));
  } catch {
    return null;
  }
};

export class Projects {
  private readonly store: Store | null;
  private readonly drafts: Drafts;
  /** What the browser had no room for. It lives as long as the page. `on` is what the browser had then, and `ways` are the changes since, to make them again when another tab has written */
  private readonly held = new Map<string, { p: Project; on: string | null; ways: Way[] }>();
  /** Something is gone when the page closes, because there was no room for it */
  get full(): boolean {
    return this.held.size > 0;
  }
  private readonly heard = new Set<() => void>();
  private list: Project[] | null = null;
  constructor(store: Store | null, drafts: Drafts) {
    this.store = store;
    this.drafts = drafts;
  }
  get(id: string): Project | null {
    const raw = this.raw(id);
    const h = this.held.get(id);
    if (!h) return parse(id, raw);
    if (raw === null && h.on !== null) {
      // Another tab has deleted it, with its blocks
      this.held.delete(id);
      return null;
    }
    if (raw !== h.on) {
      const theirs = parse(id, raw);
      if (theirs) h.p = h.ways.reduce((p, f) => ({ ...p, ...f(p) }), theirs);
      h.on = raw;
    }
    return h.p;
  }
  private raw(id: string): string | null {
    try {
      return this.store?.getItem(KEY + id) ?? null;
    } catch {
      return null;
    }
  }
  /** The newest one first. The same list until something changes. */
  all = (): Project[] => (this.list ??= this.read());
  private read(): Project[] {
    const ids = new Set(this.held.keys());
    try {
      for (let i = 0; i < (this.store?.length ?? 0); i++) {
        const k = this.store!.key(i);
        if (k?.startsWith(KEY)) ids.add(k.slice(KEY.length));
      }
    } catch {
      // Without storage only the projects of this page are left
    }
    return [...ids].flatMap((id) => this.get(id) ?? []).sort((a, b) => b.at - a.at);
  }
  /** The project of a version. */
  of(block: string): Project | null {
    return this.all().find((p) => p.versions.some((v) => v.id === block)) ?? null;
  }
  /** Blocks from before there were projects, and those that another tab has just made, get one of their own. */
  adopt(): void {
    const known = new Set(this.all().flatMap((p) => p.versions.map((v) => v.id)));
    for (const d of this.drafts.all()) if (!known.has(d.id)) this.create(d);
  }
  create(d: Pick<Draft, "id" | "title" | "at">): Project {
    const p: Project = { id: newId(), title: d.title, named: false, at: d.at, versions: [{ id: d.id, name: "Version 1" }], chats: [], block: d.id, chat: null };
    this.save(p);
    return p;
  }
  /** Reads, changes and writes in one go, so that two tabs do not undo each other. Without room `f` runs again later, so it must not ask what is on the screen. */
  update(id: string, f: Way): Project | null {
    const p = this.get(id);
    if (!p) return null;
    const next = { ...p, ...f(p) };
    this.save(next, f);
    return next;
  }
  save(p: Project, way: Way = () => p): void {
    const h = this.held.get(p.id);
    if (this.write(p)) this.held.delete(p.id);
    else this.held.set(p.id, { p, on: this.raw(p.id), ways: this.store ? [...(h?.ways ?? []), way] : [] });
    // There may be room now for one that waits
    for (const id of [...this.held.keys()]) {
      const x = id === p.id ? null : this.get(id);
      if (x && this.write(x)) this.held.delete(id);
    }
    this.tell();
  }
  private write({ id, ...rest }: Project): boolean {
    try {
      this.store?.setItem(KEY + id, JSON.stringify(rest));
      return !!this.store;
    } catch {
      return false;
    }
  }
  /** Forgets the project and its versions. The conversations are for `Chats`. */
  remove(id: string): void {
    this.get(id)?.versions.forEach((v) => this.drafts.remove(v.id));
    this.held.delete(id);
    try {
      this.store?.removeItem(KEY + id);
    } catch {
      // Nothing to remove
    }
    this.tell();
  }
  /** "Version 3", or the next number that is free. */
  nextName(p: Pick<Project, "versions">): string {
    let n = p.versions.length + 1;
    while (p.versions.some((v) => v.name === `Version ${n}`)) n++;
    return `Version ${n}`;
  }
  /** Runs after each change, also when another tab made it. */
  subscribe = (f: () => void): (() => void) => {
    const other = (e: StorageEvent) => {
      if (e.key !== null && !e.key.startsWith(KEY)) return;
      this.list = null;
      f();
    };
    this.heard.add(f);
    if (typeof window !== "undefined") window.addEventListener("storage", other);
    return () => {
      this.heard.delete(f);
      if (typeof window !== "undefined") window.removeEventListener("storage", other);
    };
  };
  private tell(): void {
    this.list = null;
    for (const f of [...this.heard]) f();
  }
}
