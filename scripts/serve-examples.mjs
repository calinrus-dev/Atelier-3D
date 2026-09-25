import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
const root = path.resolve("examples");
const server = http.createServer(async (req, res) => {
  try {
    const rel = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname,
    );
    const file = path.resolve(
      root,
      "." + (rel.endsWith("/") ? rel + "index.html" : rel),
    );
    if (!file.startsWith(root + path.sep)) throw Error("Traversal");
    await stat(file);
    const bytes = await readFile(file);
    const mime =
      {
        ".html": "text/html",
        ".js": "text/javascript",
        ".css": "text/css",
        ".json": "application/json",
        ".glb": "model/gltf-binary",
        ".png": "image/png",
        ".mp4": "video/mp4",
      }[path.extname(file)] ?? "application/octet-stream";
    res.writeHead(200, {
      "Content-Type": mime,
      "Content-Length": bytes.length,
    });
    res.end(bytes);
  } catch {
    res.writeHead(404);
    res.end("No encontrado");
  }
});
server.listen(4178, "127.0.0.1", () =>
  console.log("Ejemplos: http://127.0.0.1:4178/publicacion/"),
);
