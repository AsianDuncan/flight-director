import { defineConfig } from "vite";

const VERSION = "0.5.0";

/** Picked with `--mode`. Each builds one Tampermonkey script. */
const SCRIPTS: Record<string, { entry: string; file: string; name: string; description: string }> = {
  "777": {
    entry: "src/geofs/boeing-777.ts",
    file: "777-300er-flight-director.user.js",
    name: "777-300ER flight director for GeoFS",
    description: "Adds flight director bars to the cockpit display of the GeoFS Boeing 777-300ER.",
  },
  airbus: {
    entry: "src/geofs/airbus.ts",
    file: "airbus-flight-director.user.js",
    name: "Airbus flight director for GeoFS",
    description: "Adds flight director bars to the cockpit display of the GeoFS A380, A350 and A320neo.",
  },
};

export default defineConfig(({ mode }) => {
  const script = SCRIPTS[mode];
  if (!script) throw new Error(`Build with --mode ${Object.keys(SCRIPTS).join(" or --mode ")}`);
  const header = `// ==UserScript==
// @name         ${script.name}
// @namespace    flight-director
// @version      ${VERSION}
// @description  ${script.description}
// @match        https://www.geo-fs.com/geofs.php*
// @match        https://geo-fs.com/geofs.php*
// @grant        none
// @run-at       document-idle
// ==/UserScript==
`;
  return {
    build: {
      outDir: "dist-geofs",
      emptyOutDir: false,
      minify: false,
      lib: { entry: script.entry, formats: ["iife"], name: "flightDirector", fileName: () => script.file },
    },
    plugins: [{
      name: "userscript-header",
      enforce: "post",
      generateBundle(_options, bundle) {
        for (const file of Object.values(bundle)) if (file.type === "chunk") file.code = header + file.code;
      },
    }],
  };
});
