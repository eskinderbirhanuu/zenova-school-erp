// Local stand-in for nginx (production topology) for the axe + Lighthouse runs:
//   127.0.0.1:3100  →  /api/* to the real backend (127.0.0.1:8010), everything else to the
//   standalone Next server (127.0.0.1:3101).
// For Lighthouse only: a URL with ?__lh_theme=dark|light gets a tiny inline script injected
// right after <head>, because Lighthouse clears localStorage on every run and the app stores
// the user's theme in localStorage ("zenova-theme").
import http from "node:http";

const LISTEN = { host: "127.0.0.1", port: Number(process.env.PROXY_PORT || 3100) };
const FRONT = { host: "127.0.0.1", port: Number(process.env.PROXY_FRONT_PORT || 3101) };
const BACK = { host: "127.0.0.1", port: Number(process.env.PROXY_BACK_PORT || 8010) };
const LH_COOKIE = process.env.LH_COOKIE || ""; // Lighthouse-only: session cookie kept in memory (env), never written to disk

http
  .createServer((req, res) => {
    const isApi = req.url.startsWith("/api/");
    const target = isApi ? BACK : FRONT;
    const m = req.url.match(/[?&]__lh_theme=(dark|light)/);
    const injectTheme = !isApi && m ? m[1] : null;
    const headers = { ...req.headers };
    if (LH_COOKIE) headers.cookie = LH_COOKIE;
    if (injectTheme) headers["accept-encoding"] = "identity"; // plain HTML so the injection stays valid
    if (isApi) {
      headers.host = `${target.host}:${target.port}`;
      headers["x-forwarded-for"] = "127.0.0.1";
      headers["x-forwarded-proto"] = "http";
    }
    const p = http.request(
      { host: target.host, port: target.port, path: req.url, method: req.method, headers },
      (pr) => {
        const ctype = String(pr.headers["content-type"] || "");
        if (injectTheme && ctype.includes("text/html")) {
          const chunks = [];
          pr.on("data", (c) => chunks.push(c));
          pr.on("end", () => {
            let body = Buffer.concat(chunks).toString("utf8");
            const script = `<script>try{localStorage.setItem("zenova-theme","${injectTheme}");localStorage.setItem("erp_surface","flat");}catch(e){}</script>`;
            body = /<head[^>]*>/i.test(body) ? body.replace(/<head[^>]*>/i, (h) => h + script) : script + body;
            const out = Buffer.from(body, "utf8");
            const h2 = { ...pr.headers };
            delete h2["content-length"];
            h2["content-length"] = String(out.length);
            res.writeHead(pr.statusCode || 502, h2);
            res.end(out);
          });
          return;
        }
        res.writeHead(pr.statusCode || 502, pr.headers);
        pr.pipe(res);
      },
    );
    p.on("error", (e) => {
      res.writeHead(502, { "content-type": "text/plain" });
      res.end("bad gateway: " + e.message);
    });
    req.pipe(p);
  })
  .listen(LISTEN.port, LISTEN.host, () => console.log(`proxy on 127.0.0.1:${LISTEN.port} -> front :${FRONT.port}, /api -> :${BACK.port} (theme injection ready)`));
