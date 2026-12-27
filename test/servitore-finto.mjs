// Serve `ui/` su una porta libera, come la pagina starà sul server del gruppo, con la stessa CSP dell'app.
// Con `ponteFinto` la pagina riceve test/ponte-finto.js al posto di js/ponte.js.
// Risponde anche a /foto/<id>/<taglia> con le foto del mockup, al posto del gestore dell'app.
import { createServer } from "node:http";
import { readdirSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const RADICE = fileURLToPath(new URL("../ui/", import.meta.url));
const PONTE_FINTO = fileURLToPath(new URL("./ponte-finto.js", import.meta.url));
const CSP = readFileSync(new URL("../app/csp.txt", import.meta.url), "utf8").trim();
const FOTO = fileURLToPath(new URL("../docs/mockup/foto/", import.meta.url));
const NOMI_FOTO = readdirSync(FOTO).filter((n) => n.endsWith(".jpg"));
const TIPI = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml" };

export function avviaServitore(porta = 0, { ponteFinto = false } = {}) {
  const server = createServer(async (req, res) => {
    if (req.url === "/favicon.ico") return void res.writeHead(204).end(); // il browser la chiede da sé
    try {
      const url = new URL(req.url, "http://localhost");
      const foto = /^\/foto\/(\d+)\/(miniatura|piccola|grande|intera)$/.exec(url.pathname);
      if (foto) {
        const corpo = await readFile(join(FOTO, NOMI_FOTO[foto[1] % NOMI_FOTO.length]));
        res.writeHead(200, { "content-type": "image/jpeg" });
        return void res.end(corpo);
      }
      const nome = normalize(decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname));
      const file = join(RADICE, nome);
      if (!file.startsWith(RADICE.endsWith(sep) ? RADICE : RADICE + sep)) throw new Error("fuori da ui/");
      const corpo = await readFile(ponteFinto && nome === normalize("/js/ponte.js") ? PONTE_FINTO : file);
      res.writeHead(200, { "content-type": TIPI[extname(file)] ?? "application/octet-stream", "content-security-policy": CSP });
      res.end(corpo);
    } catch {
      res.writeHead(404).end("non trovato");
    }
  });
  return new Promise((ok) =>
    server.listen(porta, "127.0.0.1", () =>
      ok({ url: `http://127.0.0.1:${server.address().port}/`, chiudi: () => new Promise((f) => server.close(f)) }),
    ),
  );
}

// `node test/servitore-finto.mjs` per guardare la pagina a mano in un browser.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { url } = await avviaServitore(Number(process.argv[2] ?? 8080), { ponteFinto: true });
  console.log(`Parete (con il ponte finto): ${url}`);
}
