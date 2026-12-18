import { withBetterCssModules } from "@better-css-modules/turbopack";

export default withBetterCssModules({
  productionBrowserSourceMaps: true,
  // next build runs tsc without --runExternalCode, which the content mapper in
  // tsconfig.json needs; the typecheck script runs it instead.
  typescript: { ignoreBuildErrors: true },
});
