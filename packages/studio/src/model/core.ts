/**
 * The one place where the Studio reaches into the core beyond its public entry points. When the
 * core exports its format table and its formula parser, only this file changes.
 */
export { BINDERS, BUILTINS, CONSTANTS, compile, ExprError, nearest, parse, Scope, type Ast } from "../../../core/src/expr.ts";
export { READS } from "../../../core/src/field.ts";
export { applyPatch, partOf, print, tooLarge, type Patch } from "../../../core/src/patch.ts";
export { choices, COMMON, DOC, inputKind, KINDS, MAPS, MATERIALS, NODES, ownType, TAKEN, TONES, typeIn, type Field, type Fields } from "../../../core/src/spec.ts";
export { styleFields } from "../../../core/src/style.ts";
export { ownerOf } from "../../../core/src/parts.ts";
export { inside, localsOf, plus, renameIn, slotOf, visit, type Visit } from "../../../core/src/walk.ts";
export type { Issue, SceneNode, StemDoc } from "../../../core/src/types.ts";
export { formatOf, noFormat, SECTIONS } from "../../../core/src/format.ts";
export { compileBlock, compiled } from "../../../core/src/block.ts";
export { proofInWords, prove, type Proof } from "../../../core/src/proof.ts";
export { conversion } from "../../../core/src/units.ts";
export { moreErrors } from "../../../core/src/repair.ts";
export type { Report } from "../../../core/src/check.ts";
export { liveIn, MATHS } from "../../../core/src/text.ts";
export { VOCABS } from "../../../core/src/vocabularies.ts";
