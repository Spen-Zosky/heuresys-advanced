const path = require("node:path");

/** @type {import('next').NextConfig} */
const isStaticExport = process.env.STATIC_EXPORT === "1";

// GitHub Pages serves at https://<user>.github.io/<repo>/, so basePath must
// match the repo name for assets + links to resolve correctly. When building
// for local dev (`pnpm dev` on :3010) we drop the basePath so URLs are flat.
const BASE_PATH = isStaticExport ? "/heuresys-advanced" : "";

module.exports = {
  reactStrictMode: true,
  transpilePackages: ["@heuresys/ui"],
  basePath: BASE_PATH,
  // `@aws-sdk/client-s3` è un require opzionale di unzipper >= 0.12 (exceljs, via @heuresys/ui),
  // usato solo da `Open.s3_v3`, che lo showcase non chiama: senza questo alias `next build` (Turbopack)
  // e webpack falliscono l'export statico con «Module not found». È lo stesso rimedio del web (PR #787,
  // alert Dependabot 298), che qui era rimasto fuori: da allora la build statica dello showcase era rotta.
  // Le due voci vanno tenute insieme: con un `webpack` senza `turbopack`, `next build` si rifiuta di partire.
  turbopack: {
    resolveAlias: {
      "@aws-sdk/client-s3": "./stubs/aws-sdk-client-s3.js",
    },
  },
  webpack(config) {
    config.resolve.alias = {
      ...config.resolve.alias,
      "@aws-sdk/client-s3": path.join(__dirname, "stubs", "aws-sdk-client-s3.js"),
    };
    return config;
  },
  // Expose to the runtime so consumer code can build links with the right prefix.
  // NEXT_PUBLIC_ENABLE_SHOWCASE is hardcoded to "1" here: apps/showcase exists
  // EXCLUSIVELY for the brand showcase deploy, so the `notFound()` guard in
  // apps/web/src/app/showcase/layout.tsx must never trigger here.
  env: {
    NEXT_PUBLIC_BASE_PATH: BASE_PATH,
    NEXT_PUBLIC_ENABLE_SHOWCASE: "1",
  },
  ...(isStaticExport && {
    output: "export",
    trailingSlash: true,
    images: { unoptimized: true },
  }),
};
