import fs from "node:fs";
import path from "node:path";
import { ResolverFactory } from "oxc-resolver";
import type { Node } from "postcss";
import type * as Ast from "typescript/ast";
import type * as Sync from "typescript/sync";
import { ConfigError, type ResolvedConfig } from "./config.js";
import type { ClassOccurrence, CssModuleAnalysis, SourcePosition } from "./css.js";
import type { Diagnostic } from "./diagnostic.js";

const MAPPER = { package: "@better-css-modules/core", extensions: [".module.css"] };

interface Pattern {
  head: string;
  tail: string;
}

interface Opaque extends SourcePosition {
  file: string;
  message: string;
}

interface ModuleUsage {
  used: Set<string>;
  patterns: Pattern[];
  opaque: Opaque[];
  importers: Set<string>;
}

/** A usage problem and the CSS Modules file it is about, whose disable comments apply to it. */
export interface UsageProblem {
  module: string;
  /** The node a next-line disable comment must precede, or null when only a file-wide one applies. */
  node: Node | null;
  diagnostic: Diagnostic;
}

type TypeScript = Awaited<ReturnType<typeof loadTypeScript>>;

async function loadTypeScript() {
  try {
    const [{ API, TypeFlags }, { SyntaxKind }] = await Promise.all([
      import("typescript/sync"),
      import("typescript/ast"),
    ]);
    return { API, TypeFlags, SyntaxKind };
  } catch (cause) {
    throw new ConfigError(
      "check reads the usage of the classes with TypeScript 7.1 or later; install it next to better-css-modules",
      { cause },
    );
  }
}

export async function analyzeUsage(
  modules: CssModuleAnalysis[],
  config: ResolvedConfig,
): Promise<UsageProblem[]> {
  const ts = await loadTypeScript();
  const byPath = new Map(modules.map((analysis) => [analysis.file, analysis]));
  const usage = new Map<string, ModuleUsage>(
    modules.map((analysis) => [
      analysis.file,
      { used: new Set(), patterns: [], opaque: [], importers: new Set() },
    ]),
  );
  // Relative to the cwd like the locations of diagnostics, since --config can root the project elsewhere.
  const rel = (file: string) => relative(process.cwd(), file);

  const root = fs.realpathSync(config.root);
  const tsconfig = path.join(root, path.relative(config.root, config.tsconfig));
  const api = new ts.API({ cwd: root, runExternalCode: true });
  try {
    const read = new Set<string>();
    for (const project of openProjects(api, tsconfig, rel)) {
      const reader = new UsageReader(ts, project, usage, rel);
      for (const fileName of project.program.getSourceFileNames()) {
        if (read.has(fileName) || fileName.includes("/node_modules/")) continue;
        if (MAPPER.extensions.some((extension) => fileName.endsWith(extension))) continue;
        read.add(fileName);
        const file = project.program.getSourceFile(fileName);
        if (file && !file.isDeclarationFile) reader.read(file);
      }
    }
  } finally {
    api.close();
  }

  linkCssReferences(modules, byPath, usage);
  return problemsOf(modules, usage, rel);
}

function openProjects(
  api: InstanceType<TypeScript["API"]>,
  tsconfig: string,
  rel: (file: string) => string,
): Sync.Project[] {
  if (!fs.existsSync(tsconfig)) {
    throw new ConfigError(
      `${rel(tsconfig)} does not exist: set tsconfig in the config to the tsconfig of the sources`,
    );
  }
  const files: string[] = [];
  const pending = [tsconfig];
  for (let file = pending.shift(); file !== undefined; file = pending.shift()) {
    if (files.includes(file)) continue;
    files.push(file);
    for (const reference of api.parseConfigFile(file).projectReferences ?? []) {
      pending.push(
        reference.path.endsWith(".json")
          ? reference.path
          : path.join(reference.path, "tsconfig.json"),
      );
    }
  }
  const snapshot = api.createSnapshot({ openProjects: files });
  const projects = files.map((file) => {
    const project = snapshot.getConfiguredProject(file);
    // TypeScript skips an extends it cannot find and reads the rest; only a tsconfig
    // that does not parse, whose settings are all lost, has syntax errors below 2000.
    const error = project
      ? project.parsedCommandLine.errors.find(({ code }) => code < 2000)?.text
      : "it cannot be opened";
    if (error !== undefined) throw new ConfigError(`${rel(file)} cannot be read: ${error}`);
    return project!;
  });
  const mapped = projects.some((project) => {
    const raw = project.parsedCommandLine.raw as { contentMappers?: { package?: unknown }[] };
    return raw?.contentMappers?.some((mapper) => mapper.package === MAPPER.package);
  });
  if (!mapped) {
    throw new ConfigError(
      `${rel(tsconfig)} does not give TypeScript the CSS Modules: add ${JSON.stringify(MAPPER)} to its contentMappers`,
    );
  }
  return projects;
}

class UsageReader {
  private readonly kind: TypeScript["SyntaxKind"];
  private readonly followed = new Set<string>();

  constructor(
    private readonly ts: TypeScript,
    private readonly project: Sync.Project,
    private readonly usage: Map<string, ModuleUsage>,
    private readonly rel: (file: string) => string,
  ) {
    this.kind = ts.SyntaxKind;
  }

  read(file: Ast.SourceFile): void {
    for (const specifier of file.imports as readonly Ast.StringLiteralLikeNode[]) {
      if (!specifier.text.includes(".css")) continue;
      const resolved = this.project.program.getResolvedModuleFromModuleSpecifier(
        specifier,
        file.fileName,
      );
      const css = resolved && realpath(resolved.resolvedFileName);
      if (css && this.usage.has(css)) this.readImport(file, specifier, css);
    }
  }

  private readImport(file: Ast.SourceFile, specifier: Ast.Node, css: string): void {
    const kind = this.kind;
    const target = this.usage.get(css)!;
    const parent = specifier.parent as Ast.Node;
    if (parent.kind === kind.ImportDeclaration) {
      const clause = (parent as Ast.ImportDeclaration).importClause;
      if (!clause) {
        target.importers.add(file.fileName);
        return;
      }
      // `import type styles from` never loads the stylesheet.
      if (clause.phaseModifier === kind.TypeKeyword) return;
      const bindings = clause.namedBindings;
      const named =
        bindings?.kind === kind.NamedImports
          ? bindings.elements.filter((element) => !element.isTypeOnly)
          : [];
      const namespace = bindings?.kind === kind.NamespaceImport ? bindings.name : undefined;
      if (!clause.name && !namespace && named.length === 0) return;
      target.importers.add(file.fileName);
      if (clause.name) this.followLocal(file, clause.name, css, false);
      if (namespace) this.followLocal(file, namespace, css, true);
      for (const element of named) {
        const imported = (element.propertyName ?? element.name).text;
        if (imported === "default") this.followLocal(file, element.name, css, false);
        else target.used.add(imported);
      }
      return;
    }
    if (parent.kind === kind.ExportDeclaration) {
      const declaration = parent as Ast.ExportDeclaration;
      if (declaration.isTypeOnly) return;
      target.importers.add(file.fileName);
      const clause = declaration.exportClause;
      if (!clause) {
        this.markOpaque(
          css,
          file,
          declaration,
          `the module is re-exported wholesale here, so usage of ${this.rel(css)} cannot be determined`,
        );
      } else if (clause.kind === kind.NamespaceExport) {
        this.followExported(file, clause.name, css, true);
      } else {
        for (const element of clause.elements) {
          if (element.isTypeOnly) continue;
          const imported = (element.propertyName ?? element.name).text;
          if (imported === "default") this.followExported(file, element.name, css, false);
          else target.used.add(imported);
        }
      }
      return;
    }
    if (parent.kind === kind.CallExpression) {
      target.importers.add(file.fileName);
      this.classify(file, parent, css, true);
      return;
    }
    if (parent.kind === kind.ExternalModuleReference) {
      target.importers.add(file.fileName);
      const declaration = parent.parent as Ast.ImportEqualsDeclaration;
      this.followLocal(file, declaration.name, css, true);
    }
  }

  private followLocal(
    file: Ast.SourceFile,
    name: Ast.Identifier,
    css: string,
    namespace: boolean,
  ): void {
    const { checker } = this.project;
    const symbol = checker.getSymbolAtLocation(name);
    if (!symbol) return;
    for (const handle of checker.getReferencesToSymbolInFile(file.fileName, symbol)) {
      const node = handle.resolve(this.project) as Ast.Node;
      if (node.pos === name.pos && node.end === name.end) continue;
      const parent = node.parent as Ast.Node;
      if (parent.kind === this.kind.ExportSpecifier || parent.kind === this.kind.ExportAssignment) {
        this.followExported(file, node, css, namespace);
      } else {
        this.classify(file, node, css, namespace);
      }
    }
  }

  private followExported(
    file: Ast.SourceFile,
    name: Ast.Node,
    css: string,
    namespace: boolean,
  ): void {
    const key = `${file.fileName}:${name.pos}`;
    if (this.followed.has(key)) return;
    this.followed.add(key);
    const entries = this.project.languageService.getReferencedSymbolsForNode(
      name,
      name.getStart(file),
    );
    for (const entry of entries) {
      for (const handle of entry.references) {
        const node = handle.resolve(this.project) as Ast.Node;
        const source = node.getSourceFile() as Ast.SourceFile;
        if (MAPPER.extensions.some((extension) => source.fileName.endsWith(extension))) continue;
        const parent = node.parent as Ast.Node;
        // An alias names what is exported; its uses are among the references.
        if (
          parent.kind === this.kind.ImportClause ||
          parent.kind === this.kind.ImportSpecifier ||
          parent.kind === this.kind.NamespaceImport ||
          parent.kind === this.kind.NamespaceExport ||
          parent.kind === this.kind.ExportSpecifier ||
          parent.kind === this.kind.ExportAssignment
        ) {
          continue;
        }
        this.classify(source, node, css, namespace);
      }
    }
  }

  private classify(file: Ast.SourceFile, node: Ast.Node, css: string, namespace: boolean): void {
    const kind = this.kind;
    const target = this.usage.get(css)!;
    let parent = node.parent as Ast.Node;
    if (parent.kind === kind.TypeQuery || parent.kind === kind.QualifiedName) return;
    // `ui.styles` reaches the re-export `styles` through a namespace import of the barrel.
    if (
      parent.kind === kind.PropertyAccessExpression &&
      (parent as Ast.PropertyAccessExpression).name === node
    ) {
      node = parent;
    }
    node = this.outermost(node);
    parent = node.parent as Ast.Node;

    if (namespace) {
      const key = this.staticKey(parent, node);
      if (key === "default") {
        node = this.outermost(parent);
        parent = node.parent as Ast.Node;
      } else {
        if (key !== null) {
          target.used.add(key);
        } else if (
          parent.kind === kind.VariableDeclaration &&
          (parent as Ast.VariableDeclaration).initializer === node &&
          (parent as Ast.VariableDeclaration).name.kind === kind.Identifier
        ) {
          const name = (parent as Ast.VariableDeclaration).name as Ast.Identifier;
          this.followLocal(file, name, css, true);
        } else if (!this.destructured(file, parent, node, css, true)) {
          this.markOpaque(
            css,
            file,
            node,
            node.kind === kind.CallExpression
              ? `the module is imported dynamically here, so usage of ${this.rel(css)} cannot be determined`
              : `${node.getText(file)} escapes as a value here, so usage of ${this.rel(css)} cannot be determined`,
          );
        }
        return;
      }
    }

    const key = this.staticKey(parent, node);
    if (key !== null) {
      target.used.add(key);
    } else if (
      parent.kind === kind.ElementAccessExpression &&
      (parent as Ast.ElementAccessExpression).expression === node
    ) {
      this.indexed(file, parent as Ast.ElementAccessExpression, css);
    } else if (!this.destructured(file, parent, node, css, false)) {
      this.markOpaque(
        css,
        file,
        node,
        `${node.getText(file)} escapes as a value here, so usage of ${this.rel(css)} cannot be determined`,
      );
    }
  }

  private staticKey(parent: Ast.Node, node: Ast.Node): string | null {
    const kind = this.kind;
    if (
      parent.kind === kind.PropertyAccessExpression &&
      (parent as Ast.PropertyAccessExpression).expression === node
    ) {
      return (parent as Ast.PropertyAccessExpression).name.text;
    }
    if (
      parent.kind === kind.ElementAccessExpression &&
      (parent as Ast.ElementAccessExpression).expression === node
    ) {
      const argument = (parent as Ast.ElementAccessExpression).argumentExpression;
      if (
        argument.kind === kind.StringLiteral ||
        argument.kind === kind.NoSubstitutionTemplateLiteral
      ) {
        return (argument as Ast.StringLiteral).text;
      }
    }
    return null;
  }

  private indexed(file: Ast.SourceFile, access: Ast.ElementAccessExpression, css: string): void {
    const { TypeFlags } = this.ts;
    const target = this.usage.get(css)!;
    const argument = access.argumentExpression;
    const type = this.project.checker.getTypeAtLocation(argument);
    const literals = type.flags & TypeFlags.Union ? (type as Sync.UnionType).getTypes() : [type];
    if (literals.every((literal) => literal.flags & TypeFlags.StringLiteral)) {
      for (const literal of literals) target.used.add((literal as Sync.StringLiteralType).value);
      return;
    }
    if (argument.kind === this.kind.TemplateExpression) {
      const template = argument as Ast.TemplateExpression;
      const head = template.head.text;
      const tail = template.templateSpans.at(-1)?.literal.text ?? "";
      if (head !== "" || tail !== "") {
        target.patterns.push({ head, tail });
        return;
      }
    }
    this.markOpaque(
      css,
      file,
      access,
      `a class is accessed dynamically here, so usage of ${this.rel(css)} cannot be determined`,
    );
  }

  private destructured(
    file: Ast.SourceFile,
    parent: Ast.Node,
    node: Ast.Node,
    css: string,
    namespace: boolean,
  ): boolean {
    const kind = this.kind;
    if (parent.kind !== kind.VariableDeclaration) return false;
    const declaration = parent as Ast.VariableDeclaration;
    if (declaration.initializer !== node || declaration.name.kind !== kind.ObjectBindingPattern) {
      return false;
    }
    for (const element of (declaration.name as Ast.ObjectBindingPattern).elements) {
      const property = element.propertyName ?? element.name;
      const key =
        !element.dotDotDotToken &&
        (property?.kind === kind.Identifier || property?.kind === kind.StringLiteral)
          ? (property as Ast.Identifier).text
          : null;
      if (key === null) {
        this.markOpaque(
          css,
          file,
          element,
          `the module is destructured here without naming each class, so usage of ${this.rel(css)} cannot be determined`,
        );
        return true;
      }
      if (namespace && key === "default" && element.name?.kind === kind.Identifier) {
        this.followLocal(file, element.name as Ast.Identifier, css, false);
      } else {
        this.usage.get(css)!.used.add(key);
      }
    }
    return true;
  }

  private outermost(node: Ast.Node): Ast.Node {
    const kind = this.kind;
    const wrappers = [
      kind.ParenthesizedExpression,
      kind.AsExpression,
      kind.NonNullExpression,
      kind.SatisfiesExpression,
      kind.TypeAssertionExpression,
      kind.AwaitExpression,
    ];
    while (wrappers.includes((node.parent as Ast.Node).kind)) node = node.parent as Ast.Node;
    return node;
  }

  private markOpaque(css: string, file: Ast.SourceFile, node: Ast.Node, message: string): void {
    let offset = node.getStart(file);
    let text = file.text;
    if (file.spanMap) {
      offset = file.spanMap.virtualToOriginalPosition(offset).position;
      text = file.originalText;
    }
    const opaque = {
      file: realpath(file.fileName) ?? file.fileName,
      ...positionAt(text, offset),
      message,
    };
    const target = this.usage.get(css)!;
    if (
      !target.opaque.some(
        (o) => o.file === opaque.file && o.line === opaque.line && o.column === opaque.column,
      )
    ) {
      target.opaque.push(opaque);
    }
  }
}

function problemsOf(
  modules: CssModuleAnalysis[],
  usage: Map<string, ModuleUsage>,
  rel: (file: string) => string,
): UsageProblem[] {
  const found: UsageProblem[] = [];
  for (const analysis of modules) {
    const moduleUsage = usage.get(analysis.file)!;
    if (moduleUsage.importers.size === 0) {
      found.push({
        module: analysis.file,
        node: null,
        diagnostic: {
          file: analysis.file,
          line: 1,
          column: 1,
          rule: "usage/unused-module",
          message: `${rel(analysis.file)} is never imported`,
        },
      });
      continue;
    }
    if (moduleUsage.opaque.length > 0) {
      for (const { file, line, column, message } of moduleUsage.opaque) {
        found.push({
          module: analysis.file,
          node: null,
          diagnostic: { file, line, column, rule: "usage/unanalyzable", message },
        });
      }
      continue;
    }
    const firstOccurrences = new Map<string, ClassOccurrence>();
    for (const occurrence of analysis.classes) {
      if (!firstOccurrences.has(occurrence.name)) firstOccurrences.set(occurrence.name, occurrence);
    }
    for (const [name, first] of firstOccurrences) {
      if (isUsed(moduleUsage, name)) continue;
      found.push({
        module: analysis.file,
        node: first.node,
        diagnostic: {
          file: analysis.file,
          line: first.range.start.line,
          column: first.range.start.column,
          endLine: first.range.end.line,
          endColumn: first.range.end.column,
          rule: "usage/unused-class",
          message: `.${name} is never used`,
        },
      });
    }
  }
  return found;
}

function linkCssReferences(
  modules: CssModuleAnalysis[],
  byPath: Map<string, CssModuleAnalysis>,
  usage: Map<string, ModuleUsage>,
): void {
  const resolver = new ResolverFactory({
    extensions: [".css"],
    conditionNames: ["style", "import", "default"],
  });
  const resolve = (from: string, specifier: string) =>
    resolver.sync(path.dirname(from), specifier).path ?? null;
  const edges: { from: string; className: string; to: string; names: string[] }[] = [];
  for (const analysis of modules) {
    for (const specifier of analysis.valueImports) {
      const to = resolve(analysis.file, specifier);
      if (to && byPath.has(to) && to !== analysis.file) usage.get(to)!.importers.add(analysis.file);
    }
    for (const composes of analysis.composes) {
      const { className } = composes;
      if (className === null || composes.from.kind === "global") continue;
      const to =
        composes.from.kind === "local"
          ? analysis.file
          : resolve(analysis.file, composes.from.specifier);
      if (!to || !byPath.has(to)) continue;
      if (to !== analysis.file) usage.get(to)!.importers.add(analysis.file);
      edges.push({ from: analysis.file, className, to, names: composes.names });
    }
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const edge of edges) {
      if (!isUsed(usage.get(edge.from)!, edge.className)) continue;
      const target = usage.get(edge.to)!;
      for (const name of edge.names) {
        if (target.used.has(name)) continue;
        target.used.add(name);
        changed = true;
      }
    }
  }
}

function isUsed(moduleUsage: ModuleUsage, name: string): boolean {
  if (moduleUsage.opaque.length > 0 || moduleUsage.used.has(name)) return true;
  return moduleUsage.patterns.some(
    ({ head, tail }) =>
      name.length >= head.length + tail.length && name.startsWith(head) && name.endsWith(tail),
  );
}

function realpath(file: string): string | null {
  try {
    return fs.realpathSync(file);
  } catch {
    return null;
  }
}

function relative(cwd: string, file: string): string {
  return path.relative(cwd, file).split(path.sep).join("/");
}

function positionAt(source: string, offset: number): SourcePosition {
  let line = 1;
  let lineStart = 0;
  for (let i = 0; i < offset && i < source.length; i++) {
    if (source.charCodeAt(i) === 10) {
      line++;
      lineStart = i + 1;
    }
  }
  return { line, column: offset - lineStart + 1 };
}
