import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";

const root = new URL("../public/", import.meta.url);
const types = {
  ".html": "text/html; charset=utf-8", ".css": "text/css",
  ".js": "text/javascript", ".mjs": "text/javascript",
  ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2"
};

createServer(async (req, res) => {
  const path = req.url.split("?")[0].slice(1) || "index.html";
  const type = types[extname(path)];
  if (!type || !/^[\w.-]+(?:\/[\w.-]+)*$/.test(path) || path.includes("..")) {
    return res.writeHead(404).end();
  }
  try {
    const data = await readFile(new URL(path, root));
    res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" });
    res.end(data);
  } catch {
    res.writeHead(404).end();
  }
}).listen(3000, "127.0.0.1", () => console.log("AtlasPlay · http://127.0.0.1:3000"));
