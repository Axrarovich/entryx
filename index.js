const http = require("http");
const fs = require("fs");
const path = require("path");
const { handleApi } = require("./lib/backend/api");

const root = path.join(__dirname, "lib", "web");
const port = Number(process.env.PORT || 3000);

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
};

function resolveRequestPath(requestUrl) {
  const url = new URL(requestUrl, `http://localhost:${port}`);
  const safePath = path.normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(root, safePath === "\\" || safePath === "/" ? "index.html" : safePath);
  return filePath.startsWith(root) ? filePath : path.join(root, "index.html");
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || "/", `http://localhost:${port}`);

  // /api/* bildirishnomalarini backend router'ga uzatamiz
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
    const apiPath = url.pathname.slice(4) || "/"; // "/api" dan keyingi qism
    handleApi(req, res, apiPath).catch((error) => {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: error.message || "Server error" }));
    });
    return;
  }

  const requestedPath = resolveRequestPath(req.url || "/");
  const filePath = fs.existsSync(requestedPath) && fs.statSync(requestedPath).isFile()
    ? requestedPath
    : path.join(root, "index.html");

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("EntryX server error");
      return;
    }

    res.writeHead(200, {
      "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(content);
  });
});

server.listen(port, "0.0.0.0", () => {
  console.log(`EntryX web is running at http://localhost:${port}`);
  console.log("LAN API target is http://172.20.10.2:3000/api");
});
