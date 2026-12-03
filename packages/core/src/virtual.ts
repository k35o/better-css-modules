import type { CssModuleAnalysis, SourceRange } from "./css.js";

const VERBATIM = 0;
const ALIAS = 2;

export type SpanMapping = [
  virtualStart: number,
  virtualLength: number,
  originalStart: number,
  originalLength: number,
  kind: number,
];

export interface VirtualModule {
  text: string;
  mappings: SpanMapping[];
}

type Analysis = Pick<CssModuleAnalysis, "exportNames" | "classes" | "identifiers">;

interface Span {
  start: number;
  end: number;
}

export function virtualModule(
  analysis: Analysis,
  source: string,
  { namedExports }: { namedExports: boolean },
): VirtualModule {
  const first = firstOccurrences(analysis, source);
  let text = "";
  const mappings: SpanMapping[] = [];
  const key = (name: string) => {
    const literal = /^[a-zA-Z_$][\w$]*$/.test(name) ? name : JSON.stringify(name);
    const at = first.get(name);
    if (at) {
      const original = source.slice(at.start, at.end);
      const quote = literal === name ? 0 : 1;
      // TypeScript writes a rename back only through a span whose text is the stylesheet's.
      if (literal.slice(quote, literal.length - quote) === original) {
        mappings.push([text.length + quote, original.length, at.start, original.length, VERBATIM]);
      } else {
        mappings.push([text.length, literal.length, at.start, original.length, ALIAS]);
      }
    }
    text += literal;
  };

  if (namedExports) {
    // A class named `default` would become the default export, and `__esModule` is the marker below.
    const names = analysis.exportNames.filter(
      (name) => name !== "default" && name !== "__esModule",
    );
    names.forEach((name, i) => {
      text += `declare const _${i}: string;\nexport { _${i} as `;
      key(name);
      text += " };\n";
    });
    // Without it, TypeScript takes a module that has no default export for
    // CommonJS and accepts `import styles from`, which is undefined at runtime
    // under webpack and Rspack.
    text += "export declare const __esModule: true;\n";
  } else {
    text += "declare const styles: {\n";
    for (const name of analysis.exportNames) {
      text += "  readonly ";
      key(name);
      text += ": string;\n";
    }
    text += "};\nexport default styles;\n";
  }
  return { text, mappings };
}

function firstOccurrences({ classes, identifiers }: Analysis, source: string): Map<string, Span> {
  const lineStarts = [0];
  for (let i = source.indexOf("\n"); i !== -1; i = source.indexOf("\n", i + 1)) {
    lineStarts.push(i + 1);
  }
  const offset = ({ line, column }: SourceRange["start"]) => lineStarts[line - 1]! + column - 1;
  const earliest = (occurrences: { name: string; range: SourceRange }[], within: boolean) => {
    const first = new Map<string, Span>();
    for (const { name, range } of occurrences) {
      let start = offset(range.start);
      let end = offset(range.end);
      if (within) {
        start = source.indexOf(name, start);
        end = start + name.length;
      } else if (source[start] === "." || source[start] === "#") {
        start += 1;
      }
      const seen = first.get(name);
      if (!seen || start < seen.start) first.set(name, { start, end });
    }
    return first;
  };
  const declarations = earliest(
    [...classes, ...identifiers.filter(({ kind }) => kind !== "animation")],
    false,
  );
  // An animation's range is its whole declaration, which names the keyframes somewhere inside.
  const references = earliest(
    identifiers.filter(({ kind }) => kind === "animation"),
    true,
  );
  return new Map([...references, ...declarations]);
}
