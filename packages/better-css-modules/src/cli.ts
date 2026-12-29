#!/usr/bin/env node
import cac from "cac";
import pkg from "../package.json" with { type: "json" };
import { check } from "./check.js";
import { ConfigError, loadConfig } from "./config.js";
import { formatDiagnostic, formatGitHubAnnotation } from "./diagnostic.js";
import { exportTokens } from "./dtcg.js";

const cli = cac("better-css-modules");

const CONFIG_OPTION = "Config file to use instead of better-css-modules.config.* in the cwd";

cli
  .command(
    "check",
    "Report unused classes, impure modules and values that bypass the design tokens",
  )
  .option("--format <format>", "Output format: text or github", { default: "text" })
  .option("--config <path>", CONFIG_OPTION)
  .action(async (options: { format: string; config?: string }) => {
    if (options.format !== "text" && options.format !== "github") {
      console.error(`[better-css-modules] unknown format "${options.format}"; use text or github`);
      process.exitCode = 2;
      return;
    }
    const config = await loadConfig({ config: options.config });
    const { diagnostics, modules, tokens } = await check(config);

    if (diagnostics.length === 0) {
      if (!config.silent) {
        const categories = tokens.length > 0 ? tokens.join(", ") : "none declared";
        console.log(
          `[better-css-modules] no problems found (${modules} modules; tokens: ${categories})`,
        );
      }
      return;
    }
    for (const diagnostic of diagnostics) {
      console.log(
        options.format === "github"
          ? formatGitHubAnnotation(diagnostic)
          : formatDiagnostic(diagnostic, process.cwd()),
      );
    }
    console.log(`[better-css-modules] ${diagnostics.length} problem(s)`);
    process.exitCode = 1;
  });

cli
  .command("tokens", "Print the tokens of the global CSS as a DTCG resolver document")
  .option("--config <path>", CONFIG_OPTION)
  .action(async (options: { config?: string }) => {
    const config = await loadConfig({ config: options.config });
    console.log(JSON.stringify(await exportTokens(config), null, 2));
  });

cli.help();
cli.version(pkg.version);

try {
  cli.parse(process.argv, { run: false });
  if (cli.matchedCommand) {
    await cli.runMatchedCommand();
  } else if (!cli.options.help && !cli.options.version) {
    const [command] = cli.args;
    if (command !== undefined) console.error(`[better-css-modules] unknown command "${command}"`);
    // cac prints help through console.info only.
    console.info = console.error;
    cli.outputHelp();
    process.exitCode = 2;
  }
} catch (error) {
  process.exitCode = 2;
  // cac does not export CACError, the class of its usage errors.
  if (error instanceof ConfigError || (error instanceof Error && error.name === "CACError")) {
    console.error(
      cli.options.format === "github"
        ? `::error title=better-css-modules::${error.message}`
        : `[better-css-modules] ${error.message}`,
    );
  } else {
    console.error(error);
  }
}
