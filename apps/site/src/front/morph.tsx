import { Component, createRef, type ReactNode } from "react";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
type Was = { stays: DOMRect[]; title: DOMRect | null; copy: HTMLElement | null };
const staysIn = (box: HTMLElement) => [".front-stage", ".who strong"].flatMap((s) => [...box.querySelectorAll<HTMLElement>(s)]);

/** What is new comes up from a little below, one after the other. */
export function arrive(els: (Element | null)[], wait = 0) {
  if (calm()) return;
  els.forEach((el, i) => el?.animate([{ opacity: 0, translate: "0 14px" }, { opacity: 1, translate: "0 0" }], { duration: 420, delay: wait + i * 55, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }));
}
/**
 * The question and the front pages are one page. When an answer is given, what stays moves to its new place in one go: the machine,
 * and the three answers, which become the switch in the header. A class, because only a class can look at the old places after React
 * has the new page ready and before it is there.
 */
export class Morph extends Component<{ who: string; /** The browser goes back or forward: it finds its own place on the page */ back: boolean; children: ReactNode }> {
  box = createRef<HTMLElement>();
  getSnapshotBeforeUpdate(before: { who: string }): Was | null {
    const box = this.box.current;
    if (!box || before.who === this.props.who || this.props.back || calm()) return null;
    const stays = staysIn(box).map((el) => el.getBoundingClientRect());
    const h1 = before.who ? null : box.querySelector<HTMLElement>("h1");
    const copy = h1 && (h1.cloneNode(true) as HTMLElement);
    if (copy) copy.style.fontSize = getComputedStyle(h1!).fontSize;
    return { stays, title: h1?.getBoundingClientRect() ?? null, copy };
  }
  componentDidUpdate(before: { who: string }, _: unknown, was: Was | null) {
    const { who, back } = this.props;
    if (before.who === who) return;
    if (!back) scrollTo(0, 0);
    // The answers have a new place in the page, so the pressed one may have lost the focus
    if (document.activeElement === document.body) this.box.current?.focus({ preventScroll: true });
    if (!was) return;
    const box = this.box.current!, asked = !before.who;
    staysIn(box).forEach((el, i) => {
      el.getAnimations().forEach((a) => a.cancel());
      const now = el.getBoundingClientRect(), old = was.stays[i];
      // One that was scrolled away has no way to go
      if (!old?.height || !now.height || old.bottom < 0) return;
      const long = el.className ? 860 : 620;
      el.animate([{ transform: `translate(${old.x - now.x}px, ${old.y - now.y}px) scale(${old.height / now.height})` }, { transform: "none" }], { duration: asked || !who ? long : 420, easing: "cubic-bezier(.6,0,.2,1)" });
    });
    if (was.copy && was.title) {
      const c = was.copy, t = was.title;
      c.setAttribute("aria-hidden", "true");
      Object.assign(c.style, { position: "fixed", zIndex: "4", left: `${t.x}px`, top: `${t.y}px`, width: `${t.width}px`, margin: "0", pointerEvents: "none" });
      document.body.append(c);
      const gone = () => c.remove();
      c.animate([{ opacity: 1, translate: "0 0" }, { opacity: 0, translate: "0 -36px" }], { duration: 240, easing: "ease-in", fill: "forwards" }).finished.then(gone, gone);
      // The ground of the switch comes when the answers have nearly arrived, or it waits there empty
      for (const el of box.querySelectorAll(".who, .who [aria-current]")) el.animate([{ backgroundColor: "transparent" }, { backgroundColor: "transparent", offset: 0.7 }, {}], { duration: 700 });
    }
    arrive([box.querySelector("h1"), ...box.querySelectorAll(".uses > li"), box.querySelector(".front-panel")], asked ? 420 : 0);
  }
  render() {
    return <main id="main" className="front" data-who={this.props.who || undefined} tabIndex={-1} ref={this.box}>{this.props.children}</main>;
  }
}
