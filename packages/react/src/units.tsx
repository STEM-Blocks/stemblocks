"use client";
import { unitText } from "@sulur/stemblocks/internal";
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { useMemo, type ComponentProps } from "react";
import { useBlock, useSnap } from "./root.tsx";

/**
 * The units of the block in one place: what each is made of, and the others it can be shown in. A choice
 * holds for every value that has this unit, so no number needs a button of its own.
 */
export function StemUnits(props: ComponentProps<"div">) {
  const { stem, words } = useBlock();
  const version = useSnap(stem, (s) => s.version);
  const units = useSnap(stem, (s) => s.units);
  const rows = useMemo(() => stem.units(), [stem, version]);
  if (!rows.length) return null;
  const paired = rows.filter((r) => r.system);
  const active = (["si", "us"] as const).find((key) => paired.every((r) =>
    unitText(units[unitText(r.unit)] ?? r.unit) === unitText(r.system![key])));
  return (
    <div data-slot="stem-units" role="group" aria-label={words.units} {...props}>
      {paired.length > 0 && (
        <div data-slot="stem-unit">
          <SegmentedControl aria-label={words.unitSystem} value={active ?? null} onValueChange={(v) => { if (v === "si" || v === "us") stem.showSystem(v); }}>
            <SegmentedControlIndicator />
            <SegmentedControlItem value="si" aria-label={words.siUnits}>SI</SegmentedControlItem>
            <SegmentedControlItem value="us" aria-label={words.usUnits}>{words.us}</SegmentedControlItem>
          </SegmentedControl>
        </div>
      )}
      {rows.map((r) => {
        const own = unitText(r.unit);
        const single = r.choices.length > 0 && !(paired.length === 1 && r.system && r.choices.length === 1);
        if (!single && !r.made) return null;
        return (
          <div key={own} data-slot="stem-unit">
            {single && (
              <SegmentedControl aria-label={words.unitOf.replace("{unit}", own)} value={unitText(units[own] ?? r.unit)} onValueChange={(v) => { if (v !== null) stem.showUnit(r.unit, v); }}>
                <SegmentedControlIndicator />
                {/* A lone ° is hard to see and to press */}
                {[r.unit, ...r.choices].map((u) => <SegmentedControlItem key={u} value={unitText(u)}>{unitText(u) === "°" ? "deg" : unitText(u)}</SegmentedControlItem>)}
              </SegmentedControl>
            )}
            {r.made && <span data-slot="stem-unit-made">{r.made}</span>}
          </div>
        );
      })}
    </div>
  );
}
