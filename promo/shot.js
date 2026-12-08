const p = require("puppeteer-core"), path = require("path"), { pathToFileURL } = require("url");
(async () => {
  const [f, out, w, h] = process.argv.slice(2);
  const b = await p.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"] });
  const g = await b.newPage(); await g.setViewport({ width: +w, height: +h });
  await g.goto(pathToFileURL(path.resolve(f.split("?")[0])).href + (f.includes("?") ? "?" + f.split("?")[1] : "")); await new Promise(r => setTimeout(r, 1000));
  await g.screenshot({ path: out }); await b.close();
})();
