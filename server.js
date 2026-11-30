const http = require("http");
const fs = require("fs");
const path = require("path");
const calculator = require("./src/calculator");

const PUBLIC_DIR = path.resolve(__dirname, "public");

const OPERATIONS = {
  add: calculator.add,
  subtract: calculator.subtract,
  multiply: calculator.multiply,
  divide: calculator.divide,
  power: calculator.power,
};

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

/**
 * Validates operands and executes the requested calculator operation.
 */
function executeCalculation(payload) {
  if (!payload || typeof payload !== "object") {
    return { status: 400, body: { error: "Invalid request payload." } };
  }

  const { operation, a, b } = payload;
  const fn = OPERATIONS[operation];
  if (!fn) {
    return { status: 400, body: { error: "Unsupported operation." } };
  }

  const numA = Number(a);
  const numB = Number(b);
  if (a === "" || a === null || a === undefined || b === "" || b === null || b === undefined || !Number.isFinite(numA) || !Number.isFinite(numB)) {
    return { status: 400, body: { error: "Operands must be finite numbers." } };
  }

  try {
    const result = fn(numA, numB);
    if (!Number.isFinite(result)) {
      return { status: 400, body: { error: "Result is out of finite range." } };
    }
    return { status: 200, body: { result } };
  } catch (err) {
    return { status: 400, body: { error: err.message || "Calculation error." } };
  }
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 16 * 1024) {
        reject(new Error("Payload too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("Malformed JSON"));
      }
    });
    req.on("error", reject);
  });
}

function serveStatic(reqPath, res) {
  const cleanPath = reqPath === "/" ? "/index.html" : reqPath.split("?")[0];
  const filePath = path.resolve(PUBLIC_DIR, "." + cleanPath);

  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(err.code === "ENOENT" ? 404 : 500, {
        "Content-Type": "text/plain; charset=utf-8",
      });
      res.end(err.code === "ENOENT" ? "Not Found" : "Internal Server Error");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    });
    res.end(content);
  });
}

function createServer() {
  return http.createServer(async (req, res) => {
    if (req.method === "POST" && req.url === "/api/calculate") {
      try {
        const body = await readJsonBody(req);
        const outcome = executeCalculation(body);
        sendJson(res, outcome.status, outcome.body);
      } catch (err) {
        sendJson(res, 400, { error: err.message || "Invalid request." });
      }
      return;
    }

    if (req.method === "GET") {
      serveStatic(req.url || "/", res);
      return;
    }

    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Method Not Allowed");
  });
}

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 3000;
  const server = createServer();
  server.listen(PORT, () => {
    console.log(`Calculator app running at http://localhost:${PORT}`);
  });
}

module.exports = { createServer, executeCalculation };
