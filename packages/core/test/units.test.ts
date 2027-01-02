import assert from "node:assert/strict";
import { test } from "node:test";
import { parse } from "../src/expr.ts";
import { convert, infer, ONE, parseUnit, sameDim, UnitError, type Known } from "../src/units.ts";

test("currency units and month time units parse and convert cleanly", () => {
  for (const sym of ["$", "USD", "€", "EUR", "£", "GBP", "Rp", "IDR"]) {
    const u = parseUnit(sym);
    assert.ok(u, sym);
    assert.ok(sameDim(u.d, ONE.d), sym);
    assert.equal(u.f, 1, sym);
  }
  for (const rate of ["$/mo", "$/month", "$/yr", "USD/mo", "€/yr", "£/mo", "Rp/mo", "$/kg"]) {
    const u = parseUnit(rate);
    assert.ok(u, rate);
  }
  assert.ok(Math.abs(convert(1, "yr", "mo") - 12) < 1e-9);
  assert.ok(Math.abs(convert(1, "mo", "month") - 1) < 1e-9);
  assert.ok(Math.abs(convert(150, "$/mo", "$/yr") - 1800) < 1e-9);
  assert.ok(Math.abs(convert(1800, "$/yr", "$/month") - 150) < 1e-9);
  // Plain currency and month units do not take arbitrary SI prefixes
  assert.equal(parseUnit("mmo"), null);
  assert.equal(parseUnit("nUSD"), null);
});

test("currency rates and amounts pass unit inference and catch mismatches", () => {
  const units: Record<string, string> = { mA: "$/mo", months: "mo", bal: "$", r: "%", dist: "m" };
  const of = (src: string) => infer(parse(src), (n) => parseUnit(units[n] ?? "") as Known, () => undefined);
  assert.ok(sameDim(of("mA * months")!.d, parseUnit("$")!.d));
  assert.ok(sameDim(of("bal * (1 + r/1200)")!.d, parseUnit("$")!.d));
  assert.throws(() => of("mA + bal"), UnitError);
  assert.throws(() => of("bal + dist"), UnitError);
});
