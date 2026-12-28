import { readFileSync, writeFileSync } from "node:fs";
const read = (path) => readFileSync("dist" + path);
const data = (path, type) =>
  "data:" + type + ";base64," + read(path).toString("base64");
let html = read("/index.html")
  .toString()
  .replace("<html ", "<html data-standalone ");
const jsPath = html.match(/src="(\/assets\/index-[^"]+.js)"/)[1];
const cssPath = html.match(/href="(\/assets\/index-[^"]+.css)"/)[1];
const css = read(cssPath)
  .toString()
  .replace(/\/assets\/[\w-]+\.woff2/g, (p) => data(p, "font/woff2"));
const js = read(jsPath)
  .toString()
  .replace(
    /new URL\(`(\/assets\/worker-[\w-]+\.js)`,[^)]*\)/,
    (_, p) =>
      'globalThis.reyWorkerURL ??= URL.createObjectURL(new Blob([Uint8Array.from(atob("' +
      read(p).toString("base64") +
      '"),c=>c.charCodeAt(0))],{type:"text/javascript"}))',
  );
if (js.includes("/assets/worker-") || css.includes("/assets/"))
  throw Error("Unbundled assets");
html = html
  .replace(/<link rel="(manifest|apple-touch-icon)"[^>]+>/g, "")
  .replace(/<link rel="stylesheet"[^>]+>/, () => "<style>" + css + "</style>")
  .replace(
    /<script type="module"[^>]*><\/script>/,
    () =>
      '<script type="module">' +
      js.replace(/<\/script/gi, "<\\/script") +
      "</script>",
  )
  .replaceAll("/mark.svg", data("/mark.svg", "image/svg+xml"));
writeFileSync("Rey-Code.html", html);
