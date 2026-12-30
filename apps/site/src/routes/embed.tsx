import "../styles/embed.css";
import type { Level, StemDoc } from "@sulur/stemblocks";
import { fromHash, unpack } from "@sulur/stemblocks-studio/share";
import { Component, Suspense, use, useEffect, useState, type ReactNode } from "react";
import { useSearchParams, type MetaArgs } from "react-router";
import { useHydrated } from "@sulur/stemblocks-studio/ui/hooks";
import { useSay, type Say } from "@sulur/stemblocks-studio/ui/words";
import { entryOf } from "../blocks.ts";
import { inLang } from "../i18n/langs.ts";
import { useLang } from "../i18n/pack.ts";
import { sayAt, url } from "../site.ts";
import { live } from "../ui/wake.tsx";

export function meta(at: MetaArgs) {
  const say = sayAt(at);
  return [
    { title: `${say("Embedded model")} | StemBlocks` },
    { name: "robots", content: "noindex" },
  ];
}

function EmbeddedLibrary({ id, level }: { id: string; level: Level }) {
  const { LiveBlock: Live } = use(live());
  return <Live key={`${id}-${level}`} id={id} level={level} heading={1} />;
}

function EmbeddedDoc({ doc }: { doc: StemDoc }) {
  const { LiveBlock: Live } = use(live());
  return <Live doc={doc} heading={1} />;
}

type PackedState =
  | { status: "loading" }
  | { status: "ready"; doc: StemDoc }
  | { status: "error"; message: string };

function PackedEmbed({ packed }: { packed: string }) {
  const say = useSay();
  const [state, setState] = useState<PackedState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    (async () => {
      const [{ needs }, { compileBlock }] = await Promise.all([
        import("../needs.ts"),
        import("@sulur/stemblocks"),
      ]);
      const raw = (await unpack(packed)) as StemDoc;
      await needs(raw);
      const compiled = compileBlock(raw);
      if (compiled.issues.some((i) => i.level === "error")) {
        if (active) setState({ status: "error", message: say("This embedded model has a mistake and cannot run.") });
        return;
      }
      if (active) setState({ status: "ready", doc: raw });
    })().catch(() => {
      if (!active) return;
      setState({ status: "error", message: say("This embedded model cannot be opened.") });
    });
    return () => {
      active = false;
    };
  }, [packed, say]);

  if (state.status === "loading") {
    return <div className="embed-state"><p>{say("Loading the model.")}</p></div>;
  }
  if (state.status === "error") {
    return (
      <div className="embed-state" role="alert">
        <h1>{say("Model could not be opened")}</h1>
        <p>{state.message}</p>
      </div>
    );
  }
  return (
    <Suspense fallback={<div className="embed-state"><p>{say("Loading the model.")}</p></div>}>
      <EmbeddedDoc doc={state.doc} />
    </Suspense>
  );
}

class EmbedErrorBoundary extends Component<{ children: ReactNode; say: Say }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError = (error: Error) => ({ error });
  override render() {
    const { error } = this.state;
    const { say } = this.props;
    if (!error) return this.props.children;
    return (
      <div className="embed-state" role="alert">
        <h1>{say("Model could not be opened")}</h1>
        <p>{say("This embedded model cannot be opened.")}</p>
      </div>
    );
  }
}

export default function EmbedPage() {
  const say = useSay();
  const lang = useLang();
  const hydrated = useHydrated();
  const [params] = useSearchParams();
  const [packed, setPacked] = useState<string | null>(null);

  const blockParam = hydrated ? params.get("block")?.trim() || null : null;
  const levelParam = hydrated ? params.get("level")?.trim() || null : null;
  const themeParam = hydrated ? params.get("theme")?.trim() || null : null;

  useEffect(() => {
    if (!hydrated) return;
    const readHash = () => {
      const h = fromHash(location.hash);
      setPacked(h && h.trim() ? h.trim() : null);
    };
    readHash();
    addEventListener("hashchange", readHash);
    return () => removeEventListener("hashchange", readHash);
  }, [hydrated]);

  useEffect(() => {
    if (themeParam !== "light" && themeParam !== "dark") return;
    const d = document.documentElement;
    const prevTheme = d.dataset.theme;
    const prevChoice = d.dataset.choice;
    d.dataset.theme = themeParam;
    d.dataset.choice = themeParam;
    return () => {
      if (prevTheme === undefined) delete d.dataset.theme;
      else d.dataset.theme = prevTheme;
      if (prevChoice === undefined) delete d.dataset.choice;
      else d.dataset.choice = prevChoice;
    };
  }, [themeParam]);

  const entry = blockParam ? entryOf(blockParam) : undefined;
  const badLevel = Boolean(entry && levelParam && !entry.levels.includes(levelParam as Level));
  const level = entry && !badLevel ? (levelParam ? (levelParam as Level) : entry.own) : undefined;
  const askedLevel = Boolean(levelParam && level && level !== entry?.own);

  let fullHref = url(inLang("/blocks", lang));
  if (packed) {
    fullHref = `${url(inLang("/studio", lang))}#doc=${packed}`;
  } else if (blockParam && entry) {
    fullHref = `${url(inLang(`/blocks/${blockParam}`, lang))}${askedLevel ? `?level=${level}` : ""}`;
  }

  return (
    <div className="embed-page">
      <main id="main" className="embed-main" tabIndex={-1}>
        {!hydrated ? (
          <div className="embed-state"><p>{say("Loading the model.")}</p></div>
        ) : (
          <EmbedErrorBoundary key={`${packed ?? ""}|${blockParam ?? ""}|${level ?? ""}`} say={say}>
            {packed ? (
              <PackedEmbed packed={packed} />
            ) : blockParam ? (
              !entry ? (
                <div className="embed-state" role="alert">
                  <h1>{say("No such block")}</h1>
                  <p>{say("There is no model at this address. Check the block name in the embed code.")}</p>
                </div>
              ) : badLevel || !level ? (
                <div className="embed-state" role="alert">
                  <h1>{say("Level not available")}</h1>
                  <p>{say("This model does not have the requested school level. Check the level in the embed code.")}</p>
                </div>
              ) : (
                <Suspense fallback={<div className="embed-state"><p>{say("Loading the model.")}</p></div>}>
                  <EmbeddedLibrary id={blockParam} level={level} />
                </Suspense>
              )
            ) : (
              <div className="embed-state">
                <h1>{say("No model chosen")}</h1>
                <p>{say("Add a block name in the address, or copy an embed snippet from any model page.")}</p>
              </div>
            )}
          </EmbedErrorBoundary>
        )}
      </main>
      <footer className="embed-bar">
        <strong>StemBlocks</strong>
        <span aria-hidden="true">·</span>
        <a href={fullHref} target="_blank" rel="noreferrer">{say("Open full model")}</a>
      </footer>
    </div>
  );
}
