const assert = require("assert");
const http = require("http");
const { createServer, executeCalculation } = require("../server");

function request(server, method, path, body) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: addr.port,
        path,
        method,
        headers: data
          ? {
              "Content-Type": "application/json",
              "Content-Length": Buffer.byteLength(data),
            }
          : {},
      },
      (res) => {
        let raw = "";
        res.on("data", (chunk) => {
          raw += chunk;
        });
        res.on("end", () => {
          resolve({ status: res.statusCode, headers: res.headers, body: raw });
        });
      }
    );
    req.on("error", reject);
    if (data) req.write(data);
    req.end();
  });
}

async function run() {
  assert.deepStrictEqual(executeCalculation({ operation: "add", a: 2, b: 3 }), {
    status: 200,
    body: { result: 5 },
  });
  assert.deepStrictEqual(executeCalculation({ operation: "divide", a: 10, b: 0 }), {
    status: 400,
    body: { error: "Division by zero is undefined." },
  });
  assert.strictEqual(executeCalculation({ operation: "mod", a: 5, b: 2 }).status, 400);
  assert.strictEqual(executeCalculation({ operation: "add", a: "", b: 2 }).status, 400);

  const server = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

  try {
    const htmlRes = await request(server, "GET", "/");
    assert.strictEqual(htmlRes.status, 200);
    assert.ok(htmlRes.body.includes("<title>Calculator Service</title>"));

    const calcRes = await request(server, "POST", "/api/calculate", {
      operation: "power",
      a: 2,
      b: 5,
    });
    assert.strictEqual(calcRes.status, 200);
    assert.deepStrictEqual(JSON.parse(calcRes.body), { result: 32 });

    const divZeroRes = await request(server, "POST", "/api/calculate", {
      operation: "divide",
      a: 8,
      b: 0,
    });
    assert.strictEqual(divZeroRes.status, 400);
    assert.deepStrictEqual(JSON.parse(divZeroRes.body), {
      error: "Division by zero is undefined.",
    });

    const traversalRes = await request(server, "GET", "/../package.json");
    assert.strictEqual(traversalRes.status, 403);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  console.log("All server tests passed successfully!");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
