import { defineConfig } from "vite";

const HEADER = `// ==UserScript==
// @name         Airbus and Boeing flight director for GeoFS
// @namespace    flight-director
// @version      0.4.0
// @description  Adds flight director bars to the cockpit display of the GeoFS Boeings and the Airbus A380, A350 and A320neo.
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
      name: "flightDirector",
      fileName: () => "flight-director.user.js",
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
