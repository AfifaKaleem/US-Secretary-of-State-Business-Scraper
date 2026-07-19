/**
 * Example: Using the Florida SunBiz Scraper directly
 * This shows how to use the scraper module without the Express API
 */

import FloridaSunBizScraper from "./scraper.js";
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import { formatBusinessData } from "./utils.js";

dotenv.config();

// Initialize scraper
const scraper = new FloridaSunBizScraper({
  verbose: true, // Show detailed logs
  browserOptions: {
    headless: true,
  },
});

// Initialize Supabase
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

/**
 * Example 1: Scrape a single business
 */
async function example1_singleBusiness() {
  console.log("\n=== Example 1: Single Business Scrape ===\n");

  const businesses = await scraper.scrapeBusinesses("Google");
  console.log(`\nFound ${businesses.length} businesses:`);
  console.log(JSON.stringify(businesses, null, 2));

  return businesses;
}

/**
 * Example 2: Scrape multiple businesses
 */
async function example2_multipleBusinesses() {
  console.log("\n=== Example 2: Multiple Businesses Scrape ===\n");

  const businessNames = ["Amazon", "Apple", "Microsoft"];
  const results = await scraper.scrapeMultiple(businessNames);

  console.log(`\nResults:`);
  console.log(`Total: ${results.total}`);
  console.log(`Successful: ${results.successful}`);
  console.log(`Failed: ${results.failed}`);
  console.log(`Businesses Found: ${results.businessesFound}`);

  if (results.errors.length > 0) {
    console.log("\nErrors:");
    results.errors.forEach((err) => {
      console.log(`  - ${err.businessName}: ${err.error}`);
    });
  }

  return results;
}

/**
 * Example 3: Scrape and save to Supabase
 */
async function example3_scrapeAndSave() {
  console.log("\n=== Example 3: Scrape and Save to Supabase ===\n");

  try {
    const businesses = await scraper.scrapeBusinesses("Google");

    if (businesses.length === 0) {
      console.log("No businesses found");
      return;
    }

    console.log(`\nInserting ${businesses.length} businesses into Supabase...`);

    for (const business of businesses) {
      const formattedData = formatBusinessData(business);

      const { data, error } = await supabase
        .from("businesses")
        .insert([formattedData]);

      if (error) {
        console.error(
          `Failed to insert ${business.corporate_name}:`,
          error
        );
      } else {
        console.log(`✓ Inserted: ${business.corporate_name}`);
      }
    }

    console.log("\nDone!");
  } catch (error) {
    console.error("Error:", error);
  }
}

/**
 * Example 4: Read from CSV and scrape
 */
async function example4_csvBatchScrape() {
  console.log("\n=== Example 4: Batch Scrape from CSV ===\n");

  // Example: You would read from a CSV file
  const businessNames = [
    "Google Inc",
    "Apple Inc",
    "Microsoft Corporation",
  ];

  const results = await scraper.scrapeMultiple(businessNames);

  console.log(`\n=== Summary ===`);
  console.log(`Searched: ${results.total}`);
  console.log(`Found: ${results.businessesFound}`);
  console.log(`Successful: ${results.successful}`);
  console.log(`Failed: ${results.failed}`);

  return results;
}

/**
 * Example 5: Error handling and retry logic
 */
async function example5_withRetry() {
  console.log("\n=== Example 5: Scrape with Retry Logic ===\n");

  const maxRetries = 3;
  const businessName = "Google";

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`Attempt ${attempt}/${maxRetries}...`);
      const businesses = await scraper.scrapeBusinesses(businessName);
      console.log(`Success! Found ${businesses.length} businesses`);
      return businesses;
    } catch (error) {
      console.error(`Attempt ${attempt} failed: ${error.message}`);

      if (attempt < maxRetries) {
        const delay = Math.pow(2, attempt) * 1000; // Exponential backoff
        console.log(`Waiting ${delay}ms before retry...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  console.error(`Failed after ${maxRetries} attempts`);
}

/**
 * Example 6: Scrape with custom headers and user agent
 */
async function example6_customBrowser() {
  console.log("\n=== Example 6: Custom Browser Options ===\n");

  const customScraper = new FloridaSunBizScraper({
    verbose: true,
    browserOptions: {
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage", // Reduce memory usage
      ],
    },
  });

  const businesses = await customScraper.scrapeBusinesses("Google");
  console.log(`Found ${businesses.length} businesses`);

  return businesses;
}

/**
 * Main menu
 */
async function main() {
  console.log("===========================================");
  console.log("Florida Secretary of State Scraper Examples");
  console.log("===========================================");
  console.log("\nRun individual examples by uncommenting them below:");
  console.log("  - example1_singleBusiness()");
  console.log("  - example2_multipleBusinesses()");
  console.log("  - example3_scrapeAndSave()");
  console.log("  - example4_csvBatchScrape()");
  console.log("  - example5_withRetry()");
  console.log("  - example6_customBrowser()");

  // Uncomment the example you want to run:
  // await example1_singleBusiness();
  // await example2_multipleBusinesses();
  // await example3_scrapeAndSave();
  // await example4_csvBatchScrape();
  // await example5_withRetry();
  // await example6_customBrowser();

  console.log("\nTo run an example, edit this file and uncomment the desired function.");
}

main().catch(console.error);
