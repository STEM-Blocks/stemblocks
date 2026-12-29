import type { FieldRow } from "../../build/content.ts";
import { Fold } from "@sulur/stemblocks-studio/ui/fold";
import { useSay, type Say } from "@sulur/stemblocks-studio/ui/words";

/** "list of numbers or formulas, or text": each piece has its own words */
const sayType = (type: string, say: Say) => type.split(", or ").map((t) => say(t)).join(say(", or "));
/** The fields of a part of the format, as spec.ts has them. */
export function FieldTable({ rows }: { rows: readonly FieldRow[] }) {
  const say = useSay();
  return (
    <dl className="fields">
      {rows.map((f) => (
        <div key={f.name}>
          <dt><code>{f.name}</code>{f.req && <span>{say("required")}</span>}</dt>
          <dd>
            <span className="type">{sayType(f.type, say)}</span>
            {f.doc && <p>{say(f.doc)}</p>}
            {f.values && <p className="values">{f.values.map((v) => <code key={v}>{v}</code>)}</p>}
            {f.fields && <Fold summary={f.fields.length === 1 ? say("1 field inside") : say("{n} fields inside", { n: f.fields.length })}><FieldTable rows={f.fields} /></Fold>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
