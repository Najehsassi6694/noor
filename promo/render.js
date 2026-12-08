// Rendu image par image de ad.html -> MP4 (H.264 + AAC).
// node render.js <w> <h> <lang> <sortie.mp4> [fps] [dpr]     ou     node render.js stills <w> <h> <lang> t1,t2,...
const puppeteer = require("puppeteer-core"), path = require("path"), { spawn } = require("child_process"), { pathToFileURL } = require("url"), fs = require("fs");
const FF = require("ffmpeg-static");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const args = process.argv.slice(2), stills = args[0] === "stills"; if (stills) args.shift();
const [w, h, lang] = [+args[0], +args[1], args[2]];
(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: "new", protocolTimeout: 600000, args: ["--allow-file-access-from-files", "--hide-scrollbars", "--force-color-profile=srgb"] });
  const dpr = +(args[5] || 1);
  const p = await b.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: dpr });
  p.on("console", m => console.log("page:", m.text())); p.on("pageerror", e => console.log("ERR", e.message));
  await p.goto(pathToFileURL(path.join(__dirname, "ad.html")).href + `?w=${w}&h=${h}&lang=${lang}`);
  await p.evaluate(() => window.ready);
  if (stills) {
    const ts = args[3].split(",").map(Number), dir = path.join(__dirname, "stills"); fs.mkdirSync(dir, { recursive: true });
    for (const t of ts) { await p.evaluate(t => seek(t), t); await new Promise(r => setTimeout(r, 120)); await p.screenshot({ path: path.join(dir, `${lang}-${w}x${h}-${t}.jpg`), type: "jpeg", quality: 85 }) }
    await b.close(); return console.log("stills ok");
  }
  const out = args[3], fps = +(args[4] || 30), DUR = 60, N = DUR * fps;
  const ff = spawn(FF, ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-", "-i", path.join(__dirname, "audio/mix2.wav"),
    "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p", "-profile:v", "high", "-movflags", "+faststart",
    "-c:a", "aac", "-b:a", "256k", "-shortest", out], { stdio: ["pipe", "inherit", "inherit"] });
  const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    await p.evaluate(t => seek(t), i / fps);
    // laisse le temps aux images (<img>) de se décoder après un changement de src
    await p.evaluate(() => Promise.all([...document.images].map(im => im.decode().catch(() => { }))));
    let buf; for (let k = 0; ; k++) { try { buf = await p.screenshot({ type: "jpeg", quality: 95, optimizeForSpeed: true }); break } catch (e) { if (k > 3) throw e; console.log("retry", i, e.message); await new Promise(r => setTimeout(r, 2000)) } }
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once("drain", r));
    if (i % 150 === 0) console.log(`${out}: ${i}/${N} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  ff.stdin.end(); await new Promise(r => ff.on("close", r)); await b.close();
  console.log("done", out, ((Date.now() - t0) / 1000).toFixed(0) + "s");
})();
