import { tokenCategories, type TokenCategory } from "./tokens.js";

/**
 * How a disable comment can name a rule: in either form, only in the
 * next-line one, only in the file-wide one, or never, for the reason given.
 */
type Disabling = "either" | "next-line" | "file-wide" | { never: string };

/** Every rule but the token categories, with how it can be disabled. */
const RULES = {
  "usage/unused-class": "either",
  "usage/unused-module": "file-wide",
  "usage/unanalyzable": "file-wide",
  "pure/selector": "either",
  "pure/subject": "either",
  "pure/global": "either",
  "pure/id": "either",
  "pure/important": "either",
  "pure/at-rule": "either",
  "pure/value": "either",
  "pure/scope": "either",
  "tokens/unknown": "either",
  "tokens/internal": "either",
  "tokens/declaration": "either",
  "layer/nested": "either",
  baseline: "next-line",
  "layer/composes": { never: "the plugins stop the build at composes in a layer" },
  syntax: { never: "the bundlers cannot read the stylesheet either" },
  "invalid-composes": { never: "the bundlers reject composes there" },
  "invalid-disable": { never: "fix or remove the disable comment instead" },
} as const satisfies Record<string, Disabling>;

/** The identifier of a rule, which diagnostics carry and disable comments name. */
export type RuleId = keyof typeof RULES | `tokens/${TokenCategory}`;

type NeverDisabled = {
  [rule in keyof typeof RULES]: (typeof RULES)[rule] extends { never: string } ? rule : never;
}[keyof typeof RULES];

export type ConfigurableRuleId = Exclude<RuleId, NeverDisabled>;

export const OFF_BY_DEFAULT: readonly ConfigurableRuleId[] = ["baseline"];

function disablingOf(rule: string): Disabling | null {
  if (rule.startsWith("tokens/") && Object.hasOwn(tokenCategories, rule.slice("tokens/".length))) {
    return "either";
  }
  return Object.hasOwn(RULES, rule) ? RULES[rule as keyof typeof RULES] : null;
}

/**
 * What is wrong with naming a rule in a disable comment of the next-line or
 * the file-wide form, or null when nothing is.
 */
export function problemDisabling(rule: string, fileWide: boolean): string | null {
  const disabling = disablingOf(rule);
  if (disabling === null) return `unknown rule "${rule}"`;
  if (typeof disabling === "object") return `${rule} cannot be disabled: ${disabling.never}`;
  if (disabling === "file-wide" && !fileWide) {
    return `${rule} can only be disabled file-wide: write better-css-modules-disable at the top of the file`;
  }
  if (disabling === "next-line" && fileWide) {
    return `${rule} can only be disabled on the next line: write better-css-modules-disable-next-line above each one, with its own reason`;
  }
  return null;
}

export function isConfigurable(rule: string): rule is ConfigurableRuleId {
  const disabling = disablingOf(rule);
  return disabling !== null && typeof disabling !== "object";
}

export function whyNotConfigurable(rule: string): string {
  const disabling = disablingOf(rule);
  return typeof disabling === "object" && disabling !== null
    ? `${rule} is always on: ${disabling.never}`
    : `unknown rule "${rule}"`;
}
