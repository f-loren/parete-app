// Misura di velocità della tela nel browser (Safari sul Mac: stesso motore dell'app), con varianti a confronto.
//   node test/velocita/servi.mjs   → apre la porta 8099; la pagina misura da sola e i risultati escono qui.
// Le foto sono 500 indirizzi diversi, in due taglie vere (400 e 100 px) fatte con `sips`.
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = fileURLToPath(new URL("../../", import.meta.url));
const QUI = fileURLToPath(new URL("./", import.meta.url));
const foto = join(REPO, "docs/mockup/foto");
const nomi = readdirSync(foto).filter((n) => n.endsWith(".jpg"));
const copie = mkdtempSync(join(tmpdir(), "parete-velocita-"));
const riduci = (lato, da, a) => (existsSync("/usr/bin/sips")
  ? execFileSync("/usr/bin/sips", ["-Z", String(lato), da, "--out", a], { stdio: "ignore" })
  : execFileSync("convert", [da, "-resize", `${lato}x${lato}`, a]));
for (const n of nomi) for (const [t, lato] of [["miniatura", 400], ["piccola", 100]]) riduci(lato, join(foto, n), join(copie, `${t}-${n}`));

const TIPI = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png" };
createServer((req, res) => {
  const { pathname } = new URL(req.url, "http://x");
  if (req.method === "POST") {
    let corpo = "";
    req.on("data", (d) => { corpo += d; });
    req.on("end", () => { console.log(corpo); res.end(); if (corpo === "FINE") setTimeout(() => process.exit(0), 200); });
    return;
  }
  try {
    const f = /^\/foto\/(\d+)\/(miniatura|piccola)$/.exec(pathname);
    if (f) {
      const corpo = readFileSync(join(copie, `${f[2]}-${nomi[f[1] % nomi.length]}`));
      return void res.writeHead(200, { "content-type": "image/jpeg" }).end(corpo);
    }
    const nome = normalize(pathname);
    const file = nome === "/" ? join(QUI, "index.html") : nome === "/misura.js" ? join(QUI, "misura.js")
      : nome === "/js/ponte.js" ? join(REPO, "test/ponte-finto.js") : join(REPO, "ui", nome);
    const corpo = readFileSync(file); // prima dell'intestazione: se manca, si risponde 404
    res.writeHead(200, { "content-type": TIPI[extname(file)] ?? "application/octet-stream" }).end(corpo);
  } catch { res.writeHead(404).end(); }
}).listen(8099, "127.0.0.1", () => console.log("http://127.0.0.1:8099/"));
