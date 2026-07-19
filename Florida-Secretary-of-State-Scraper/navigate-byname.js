import fs from "fs";
import path from "path";
import { chromium } from "playwright";
import { fileURLToPath } from "url";
import { DEFAULT_TIMEOUT, BROWSER_OPTIONS, URLs } from "./config.js";

function getArgValue(flag) {
  const idx = process.argv.findIndex((a) => a === flag);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
}

function parseHeadless() {
  // Supported:
  // - HEADLESS=true/false env var
  // - --headless=false / --headless=true CLI arg
  const env = process.env.HEADLESS;
  if (env === "true") return true;
  if (env === "false") return false;

  const cli = getArgValue("--headless");
  if (cli === "true") return true;
  if (cli === "false") return false;

  return BROWSER_OPTIONS.headless;
}

async function main() {
  const headless = parseHeadless();
  // Default: do not take screenshots (requested).
  // Enable with: --screenshot
  const takeScreenshot = process.argv.includes("--screenshot");
  const timeoutArg = getArgValue("--timeout");
  const timeout = timeoutArg ? Number(timeoutArg) : DEFAULT_TIMEOUT;

  const browser = await chromium.launch({
    ...BROWSER_OPTIONS,
    headless: false,
    args: [...(BROWSER_OPTIONS.args || [])],
  });

  let page;
  try {
    page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
    });

    console.log(`Navigating to Sunbiz ByName page...`);
    await page.goto(URLs.searchPage, {
      waitUntil: "domcontentloaded",
      timeout,
    });

    console.log(`Page loaded successfully: ${URLs.searchPage}`);
    console.log(`Title: ${await page.title()}`);

    const waitForSearchInput = process.argv.includes(
      "--wait-for-search-input"
    );
    if (waitForSearchInput) {
      // Some pages render elements but keep them hidden briefly; "attached"
      // ensures the input exists in the DOM before we proceed.
      await page.waitForSelector("input[name='SearchTerm']", {
        timeout,
        state: "attached",
      });
      console.log("Search input detected.");
    } else {
      const exists = await page
        .locator("input[name='SearchTerm']")
        .count()
        .then((n) => n > 0)
        .catch(() => false);
      if (exists) console.log("Search input is present in the DOM.");
      else console.warn("Search input not detected (continuing).");
    }

    if (takeScreenshot) {
      const __filename = fileURLToPath(import.meta.url);
      const __dirname = path.dirname(__filename);
      const outDir = path.join(__dirname, "screenshots");
      fs.mkdirSync(outDir, { recursive: true });

      const filePath = path.join(
        outDir,
        `sunbiz-byname-${Date.now()}.png`
      );
      await page.screenshot({ path: filePath, fullPage: true });
      console.log(`Saved screenshot: ${filePath}`);
    }
  } catch (err) {
    console.error("Navigation script failed:", err);

    if (takeScreenshot && page) {
      try {
        const __filename = fileURLToPath(import.meta.url);
        const __dirname = path.dirname(__filename);
        const outDir = path.join(__dirname, "screenshots");
        fs.mkdirSync(outDir, { recursive: true });

        const filePath = path.join(
          outDir,
          `sunbiz-byname-error-${Date.now()}.png`
        );

        const title = await page.title().catch(() => "");
        console.error(`Page title at failure: ${title}`);

        const inputNames = await page
          .locator("input")
          .evaluateAll((els) => els.slice(0, 20).map((e) => e.name));
        console.error(`First input names: ${JSON.stringify(inputNames)}`);

        await page.screenshot({ path: filePath, fullPage: true });
        console.error(`Saved error screenshot: ${filePath}`);
      } catch (screenshotErr) {
        console.error("Additionally failed to capture debug screenshot:", screenshotErr);
      }
    }

    throw err;
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("Navigation script failed:", err);
  process.exitCode = 1;
});

