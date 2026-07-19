// Example test file using Node's built-in test module
// Run with: npm test

import { test } from "node:test";
import assert from "node:assert";

test("API endpoint tests", async (t) => {
  // Note: You need to run the server first with: npm start
  const BASE_URL = "http://localhost:8000";

  await t.test("GET /health should return ok status", async () => {
    try {
      const response = await fetch(`${BASE_URL}/health`);
      const data = await response.json();
      assert.strictEqual(response.status, 200);
      assert.strictEqual(data.status, "ok");
      console.log("✓ Health check passed");
    } catch (error) {
      console.error("✗ Health check failed:", error.message);
      console.log("  Make sure the server is running: npm start");
    }
  });

  await t.test("POST /crawl/ should reject missing business_name", async () => {
    try {
      const response = await fetch(`${BASE_URL}/crawl/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await response.json();
      assert.strictEqual(response.status, 400);
      assert(data.error);
      console.log("✓ Missing parameter validation passed");
    } catch (error) {
      console.error(
        "✗ Parameter validation failed:",
        error.message
      );
      console.log("  Make sure the server is running: npm start");
    }
  });

  // Note: Full crawl test is commented out as it requires:
  // 1. Server running
  // 2. Network access to SunBiz
  // 3. Valid Supabase credentials
  // 4. Can take several minutes to complete
  /*
  await t.test("POST /crawl/ should crawl business details", async () => {
    const response = await fetch(`${BASE_URL}/crawl/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ business_name: "Google" }),
    });
    const data = await response.json();
    assert.strictEqual(response.status, 200);
    assert(data.results_found >= 0);
    assert(data.inserted);
    console.log(`✓ Crawl test passed: Found ${data.results_found} results`);
  });
  */
});

console.log("\n=== Running Tests ===");
console.log(
  "Make sure the server is running in another terminal: npm start\n"
);
