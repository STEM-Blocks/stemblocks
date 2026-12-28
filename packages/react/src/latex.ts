/** Plain words as LaTeX, for a table that goes into a report. */
const TEX: Record<string, string> = { "\\": "\\textbackslash{}", "~": "\\textasciitilde{}", "^": "\\textasciicircum{}" };
/** In one go, so that the braces of a replacement are not replaced again */
export const latexEscape = (s: string): string => s.replace(/[\\~^&%$#_{}]/g, (c) => TEX[c] ?? `\\${c}`);
