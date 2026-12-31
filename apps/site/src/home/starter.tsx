import { compileBlock, type StemDoc } from "@sulur/stemblocks";
import { compiled } from "@sulur/stemblocks/internal";
import { StemControls, StemPlayer, StemRoot, StemStage } from "@sulur/stemblocks-react";
import { use, useEffect, useMemo, useRef, useState } from "react";
import { useLang, wordsIn } from "../i18n/pack.ts";
import { Link, useNavigate } from "../ui/link.tsx";
import { translate } from "../../../../packages/core/src/translate.ts";
import { STARTER_DOC } from "./starter-doc.ts";
import { useSay } from "@sulur/stemblocks-studio/ui/words";
import { needs } from "../needs.ts";
import { ON_NPM } from "../site.ts";
import { Copy } from "@sulur/stemblocks-studio/ui/copy";


const toBase64Url = (b: Uint8Array) => {
  let s = "";
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
};

async function packForStudio(doc: StemDoc): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(doc));
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const parts: Uint8Array[] = [];
  let size = 0;
  const r = stream.getReader();
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    size += value.length;
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return `1.${toBase64Url(out)}`;
}

/** A short complete JSON document beside its live block, editable right on the page for developers. */
export function Starter() {
  const say = useSay();
  const lang = useLang();
  const first = useMemo(() => translate(STARTER_DOC, wordsIn(lang) ?? {}), [lang]);
  const initial = useMemo(() => JSON.stringify(first, null, 2), [first]);
  use(needs(STARTER_DOC));
  const navigate = useNavigate();
  const [text, setText] = useState(initial);
  const [doc, setDoc] = useState<StemDoc>(first);
  const [error, setError] = useState("");
  const [opening, setOpening] = useState(false);
  const timer = useRef(0);

  useEffect(() => () => clearTimeout(timer.current), []);

  const update = (next: string) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      try {
        const parsed = JSON.parse(next) as StemDoc;
        await needs(parsed);
        const built = compileBlock(parsed);
        if (!compiled(built)) {
          const first = built.issues[0];
          setError(first ? first.message : say("Check the fields in spring.json."));
          return;
        }
        setError("");
        setDoc(parsed);
      } catch (e) {
        setError(`${say("Check the JSON in spring.json.")} ${(e as Error).message}`);
      }
    }, 240);
  };

  const reset = () => {
    clearTimeout(timer.current);
    setText(initial);
    setDoc(first);
    setError("");
  };

  const openStudio = async () => {
    setOpening(true);
    try {
      const hash = typeof CompressionStream !== "undefined" ? `#doc=${await packForStudio(doc)}` : "";
      void navigate(`/studio${hash}`);
    } catch {
      void navigate("/studio");
    } finally {
      setOpening(false);
    }
  };

  const edited = text !== initial;

  return (
    <section className="sec starter" aria-labelledby="starter">
      <div className="starter-head">
        <h2 id="starter">{say("This is the whole program")}</h2>
        <p>{say("Data and formulas, no code. Increase the mass in spring.json and press play: the block takes longer to move back and forth. The solver, the sliders and the picture follow the text.")}</p>
      </div>
      <div className="starter-grid">
        <div className="starter-code">
          <div className="starter-bar">
            <span className="file">spring.json</span>
            <div className="tools">
              {edited && <button type="button" className="button quiet starter-reset" onClick={reset}>{say("Reset")}</button>}
              <Copy text={text} label={say("Copy the starter JSON")} />
              <button type="button" className="button main starter-open" disabled={opening} onClick={() => void openStudio()}>{say("Open in Studio")}</button>
            </div>
          </div>
          <textarea className="starter-input" aria-label={say("Starter JSON document")} value={text} onChange={(e) => update(e.target.value)} spellCheck={false} rows={24} />
          <p className="starter-status" role={error ? "alert" : "status"} data-ok={!error || undefined}>
            {error || (edited ? say("Spring model updated.") : say("Set the value of m for mass or k for spring stiffness."))}
          </p>
        </div>
        <div className="starter-live">
          <StemRoot doc={doc}>
            <figure data-slot="stem">
              <StemStage />
              <StemPlayer />
              <StemControls />
            </figure>
          </StemRoot>
        </div>
      </div>
      <div className="starter-links">
        <Link to="/docs/first-block" viewTransition>{say("Write your first block")}</Link>
        <Link to="/skills" viewTransition>{say("Agent skill")}</Link>
        <Link to="/docs/agents/page-tools" viewTransition>{say("Tools for AI tutors")}</Link>
        {!ON_NPM && <span className="soon">{say("Version 0.1 is not on npm yet.")} <Link to="/docs/installation">{say("How to install it")}</Link></span>}
      </div>
    </section>
  );
}
