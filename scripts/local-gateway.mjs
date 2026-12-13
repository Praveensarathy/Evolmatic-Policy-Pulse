// Local development only. The Supabase client expects  <url>/auth/v1/...  while GoTrue
// serves at its root. This tiny proxy maps one to the other. Production does not use it.
import http from "node:http";

const LISTEN = Number(process.env.PP_GATEWAY_PORT ?? 54321);
const AUTH = Number(process.env.PP_AUTH_PORT ?? 9999);

http
  .createServer((req, res) => {
    const path = (req.url ?? "/").replace(/^\/auth\/v1/, "") || "/";
    const up = http.request(
      { host: "127.0.0.1", port: AUTH, path, method: req.method, headers: req.headers },
      (r) => {
        res.writeHead(r.statusCode ?? 502, r.headers);
        r.pipe(res);
      },
    );
    up.on("error", () => {
      res.writeHead(502);
      res.end("auth server not reachable");
    });
    req.pipe(up);
  })
  .listen(LISTEN, "127.0.0.1", () => console.log(`gateway on ${LISTEN} -> auth ${AUTH}`));
