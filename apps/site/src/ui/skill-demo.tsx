import "@sulur/stemblocks-react/styles.css";
import "../styles/live.css";
import { StemPlayer, StemRoot, StemStage, useStem } from "@sulur/stemblocks-react";
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { use, useEffect, useMemo, useState } from "react";
import { needs } from "../needs.ts";
import { useLang, wordsIn } from "../i18n/pack.ts";
import { translate } from "../../../../packages/core/src/translate.ts";
import { AFTER_DOC, BEFORE_DOC } from "./skill-docs.ts";
import { useSay } from "@sulur/stemblocks-studio/ui/words";

function AutoPlay() {
  const stem = useStem();
  useEffect(() => {
    stem.seek(0.25);
    if (!stem.calm) stem.play();
  }, [stem]);
  return null;
}

export function SkillDemo() {
  const say = useSay();
  const lang = useLang();
  use(needs([BEFORE_DOC, AFTER_DOC]));
  const [after, setAfter] = useState(true);
  const doc = useMemo(() => translate(after ? AFTER_DOC : BEFORE_DOC, wordsIn(lang) ?? {}), [after, lang]);
  return (
    <div className="skill-demo">
      <div className="skill-demo-bar">
        <span className="skill-demo-note">{say("Example")}</span>
        <SegmentedControl className="skill-toggle" aria-label={say("Before and after the skill")} value={after ? "after" : "before"} onValueChange={(v) => v && setAfter(v === "after")}>
          <SegmentedControlIndicator />
          <SegmentedControlItem value="before">{say("Without the skill")}</SegmentedControlItem>
          <SegmentedControlItem value="after">{say("After correction")}</SegmentedControlItem>
        </SegmentedControl>
      </div>
      <StemRoot doc={doc}>
        <AutoPlay />
        <figure data-slot="stem">
          <StemStage />
          <StemPlayer />
        </figure>
      </StemRoot>
      <p className="skill-demo-caption">
        {after
          ? say("After correction: the spring joins wall to block, the block sits on the table, the force pulls towards the centre, and energy conservation is checked.")
          : say("Without the skill: the spring stops short of the block, the block sinks into the table, the force arrow points the wrong way, and nothing is checked.")}
      </p>
    </div>
  );
}
