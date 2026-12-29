// Checked by the typecheck task, not run.
import { defineConfig } from "../src/index.js";

defineConfig({
  rules: {
    "usage/unanalyzable": "off",
    "pure/id": "off",
    "tokens/color": "off",
    "tokens/breakpoint": "error",
    baseline: "error",
  },
});

// @ts-expect-error syntax is always on.
defineConfig({ rules: { syntax: "off" } });
// @ts-expect-error invalid-composes is always on.
defineConfig({ rules: { "invalid-composes": "error" } });
// @ts-expect-error invalid-disable is always on.
defineConfig({ rules: { "invalid-disable": "off" } });
// @ts-expect-error layer/composes is always on.
defineConfig({ rules: { "layer/composes": "off" } });
// @ts-expect-error An unknown rule.
defineConfig({ rules: { "pure/selecter": "off" } });
// @ts-expect-error A token category that does not exist.
defineConfig({ rules: { "tokens/colour": "off" } });
// @ts-expect-error No wildcard.
defineConfig({ rules: { "tokens/*": "off" } });
// @ts-expect-error No warn.
defineConfig({ rules: { "pure/id": "warn" } });
// @ts-expect-error baseline is a rule, not a key.
defineConfig({ baseline: true });
