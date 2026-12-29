import { defineConfig } from "vite";

const HEADER = `// ==UserScript==
// @name         A350-900 flight director for GeoFS
// @namespace    flight-director
// @version      0.2.0
// @description  Adds flight director bars to the cockpit display of the GeoFS Airbus A350.
// @match        https://www.geo-fs.com/geofs.php*
// @match        https://geo-fs.com/geofs.php*
// @grant        none
// @run-at       document-idle
// ==/UserScript==
`;

export default defineConfig({
  build: {
    outDir: "dist-geofs",
    minify: false,
    lib: {
      entry: "src/geofs/main.ts",
      formats: ["iife"],
      name: "a350FlightDirector",
      fileName: () => "a350-900-flight-director.user.js",
    },
  },
  plugins: [{
    name: "userscript-header",
    enforce: "post",
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) if (file.type === "chunk") file.code = HEADER + file.code;
    },
  }],
});
