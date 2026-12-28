import { say } from "./say.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { SelectField } from "./ui/select.tsx";
import { duplicate, name as rename, nameOf, ONE, remove, step } from "./actions.ts";
import { useDesk, useStudio } from "./context.tsx";
import { FormContext, Inside, Note, Row, shapeOf } from "./fields.tsx";
import { Icon } from "./icons.tsx";
import { COMMON, DOC, NODES, ownType, styleFields, typeIn, type Field, type Fields } from "./model/core.ts";
import { retype } from "./model/ops.ts";
import { ENTRIES, get, isObj, put as putAt, split, within, type Obj } from "./model/paths.ts";
import { Naming } from "./tree.tsx";

const TOP: Fields = Object.fromEntries(Object.entries(DOC).filter(([k]) => !(ENTRIES as readonly string[]).includes(k) && k !== "$schema" && k !== "stem"));

/** The form of what is selected, made from the format table. */
export function Inspector() {
  const { desk, goal, tell: announce } = useStudio();
  const v = useDesk();
  const [about, tell] = useState<{ name: string; doc: string } | null>(null);
  const [naming, setNaming] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const at = v.selected;
  const value = at === null ? undefined : at === "block" ? v.doc : get(v.doc, at);
  useEffect(() => (setNaming(false), tell(null)), [at]);
  // A jump from the list of problems ends in the field itself
  useEffect(() => {
    if (!goal) return;
    const t = setTimeout(() => {
      for (let p = goal.path; p; p = p.slice(0, Math.max(0, p.lastIndexOf(".")))) {
        const el = box.current?.querySelector<HTMLElement>(`[data-path="${CSS.escape(p)}"], [data-path^="${CSS.escape(p)}."]`);
        if (el) return el.focus();
      }
    }, 40);
    return () => clearTimeout(t);
  }, [goal]);
  const issues = useMemo(() => (at === null ? [] : v.issues.filter((i) => (at === "block" ? !(ENTRIES as readonly string[]).includes(split(i.path)[0]) : within(i.path, at)))), [v.issues, at]);
  const form = useMemo(() => ({
    issues, tell, off: !!v.slip,
    put: (path: string, x: unknown, label: string, key?: string) => {
      const [section, k] = split(at ?? "");
      desk.edit(putAt(desk.view.doc, path, x), at === "block" ? label : say("{a} of {b}", { a: label, b: /^\d+$/.test(k) ? `${say(ONE[section])} ${+k + 1}` : k }), { key });
    },
  }), [issues, v.slip, desk, at]);

  if (at === null || value === undefined) {
    return (
      <div className="st-panel st-quiet">
        <p>{say("No part is selected. Pick a part in the scene, in Parts or in Block to edit its fields.")}</p>
      </div>
    );
  }
  const [section, key] = split(at);
  const named = at !== "block" && !/^\d+$/.test(key);
  const title = nameOf(v.doc, at);
  const node = section === "nodes" && isObj(value) ? (value as Obj) : null;
  const type = node ? typeIn(v.doc, node.type) : undefined;
  const of: Field = section === "nodes" ? { t: "object", fields: { ...COMMON, ...type?.fields } } : at === "block" ? { t: "object", fields: TOP } : section === "styles" ? { t: "object", fields: styleFields(v.doc, key) } : DOC[section].of!;
  const shape = shapeOf(of, value);
  // Errors about the entry as a whole, or about something that has no row yet
  const loose = issues.filter((i) => i.path === (at === "block" ? "" : at) || (isObj(value) && at !== "block" && i.path !== at && !Object.hasOwn(value, split(i.path)[2]) && !shape.fields?.[split(i.path)[2]]?.req));
  return (
    <div className="st-panel st-form" ref={box}>
      <div className="st-title">
        {naming ? <Naming value={key} label={say("New name for {a}", { a: key })} save={(to) => rename(desk, at, to)} done={() => setNaming(false)} /> : <h2 data-mono={named || undefined}>{title}</h2>}
        {at !== "block" && !naming && (
          <span className="st-tools">
            {named && <button type="button" className="st-tool" aria-label={say("Rename {a}", { a: title })} title={say("Rename (F2)")} disabled={!!v.slip} onClick={() => setNaming(true)}><Icon name="pen" /></button>}
            {section !== "nodes" && <><button type="button" className="st-tool" aria-label={say("Move up")} title={say("Move up")} disabled={!!v.slip} onClick={() => step(desk, at, -1)}><Icon name="up" /></button><button type="button" className="st-tool" aria-label={say("Move down")} title={say("Move down")} disabled={!!v.slip} onClick={() => step(desk, at, 1)}><Icon name="down" /></button></>}
            <button type="button" className="st-tool" aria-label={say("Duplicate {a}", { a: title })} title={say("Duplicate")} disabled={!!v.slip} onClick={() => duplicate(desk, at)}><Icon name="copy" /></button>
            <button type="button" className="st-tool" aria-label={say("Delete {a}", { a: title })} title={say("Delete")} disabled={!!v.slip} onClick={() => announce(remove(desk, at) ?? "")}><Icon name="bin" /></button>
          </span>
        )}
      </div>
      {v.slip && <p className="st-note">{say("The JSON has a mistake in line {line}. The forms wait until it is repaired.", { line: v.slip.line })}</p>}
      {node && (
        <div className="st-kind">
          <SelectField
            aria-label={say("Type of part")}
            value={String(node.type)}
            disabled={!!v.slip}
            options={[...(!type ? [{ value: String(node.type), label: String(node.type) }] : []), ...Object.keys(v.doc.parts ?? {}).map((t) => ({ value: t, label: say("{a}, of this block", { a: t }) })), ...Object.keys(NODES).map((t) => ({ value: t, label: t }))]}
            onValueChange={(t) => desk.edit(retype(v.doc, key, t), say("Make {a} a {b}", { a: key, b: t }))}
          />
          <p><Note text={type?.doc} /></p>
          {ownType(v.doc, node.type) && <button type="button" className="st-swap" onClick={() => desk.select(`parts.${String(node.type)}`)}>{say("Edit what a {a} is made of", { a: String(node.type) })}</button>}
        </div>
      )}
      {at !== "block" && !node && <div className="st-kind"><p><Note text={DOC[section].doc} /></p></div>}
      {loose.length > 0 && <ul className="st-loose">{loose.map((i, k) => <li key={k} className={i.level === "error" ? "st-bad" : undefined}>{i.message}{i.hint ? `. ${i.hint}` : ""}</li>)}</ul>}
      <FormContext value={form}>
        {/* Another entry starts with its own fields, not with what was being typed */}
        <div className="st-body" key={at}>
          {isObj(value) && shape.t === "object" ? (
            <Inside path={at === "block" ? "" : at} fields={shape.fields!} value={value} skip={node ? ["type"] : at === "block" ? ["$schema", "stem", ...ENTRIES] : []}
              first={type && node ? [...(Object.keys(type.fields).length ? [{ fields: type.fields, title: say("Shape") }] : []), { fields: Object.fromEntries(Object.entries(COMMON).filter(([k]) => !Object.hasOwn(type.fields, k))), title: say("Place and behaviour") }] : undefined} />
          ) : <Row path={at} name={section === "readouts" ? "expr" : "formula"} field={of} value={value} />}
        </div>
      </FormContext>
      <p className="st-about" aria-live="off">{about?.doc ? <><b>{about.name}</b> <Note text={about.doc} /></> : say("Fields take a number or a formula. The arrow keys change a number.")}</p>
    </div>
  );
}
