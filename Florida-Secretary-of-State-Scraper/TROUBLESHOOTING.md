# Troubleshooting Guide

Solutions for common issues with the Florida Secretary of State Scraper.

## Installation Issues

### npm install fails

**Error**: `npm ERR! code ERESOLVE`

**Solution**:
```bash
# Use legacy peer deps
npm install --legacy-peer-deps

# Or upgrade npm
npm install -g npm@latest
```

### Playwright installation fails

**Error**: `Failed to download Chromium` or `ENOSPC: no space left on device`

**Solution**:
```bash
# Clear Playwright cache
rm -rf ~/.cache/ms-playwright/

# For Windows:
rmdir /s %USERPROFILE%\.cache\ms-playwright\

# Re-install with verbose output
npm install -- --verbose

# If disk space is issue:
npx playwright install-deps  # Install system dependencies only
```

### Supabase key not found

**Error**: `TypeError: Cannot read property 'create_client' of undefined`

**Solution**:
```bash
# Check if @supabase/supabase-js is installed
npm list @supabase/supabase-js

# Reinstall if needed
npm install @supabase/supabase-js
```

## Server Issues

### Port already in use

**Error**: `EADDRINUSE: address already in use :::8000`

**Solution**:
```bash
# On Windows (PowerShell):
Get-Process -Id (Get-NetTCPConnection -LocalPort 8000).OwningProcess
Stop-Process -Id <PID> -Force

# On macOS/Linux:
lsof -i :8000
kill -9 <PID>

# Or change port:
PORT=3000 npm start
```

### Server won't start

**Error**: `undefined is not a function` or `Cannot find module`

**Solution**:
```bash
# Clear node_modules and reinstall
rm -rf node_modules package-lock.json
npm install

# Check Node version
node --version  # Should be 18+

# Run with debug logging
DEBUG=* npm start
```

### CORS errors

**Error**: `Access to XMLHttpRequest at 'http://localhost:8000/crawl/' from origin blocked by CORS policy`

**Solution**:
1. Ensure CORS is enabled (it is by default in app.js)
2. Check if frontend is on different port
3. For testing, use curl or Postman (bypasses CORS)

## Scraping Issues

### No results found

**Problem**: Search returns empty array

**Causes**:
1. Business name doesn't exist
2. Website structure changed
3. Website blocked the request

**Solution**:
```javascript
// Try different business names
const names = ['Google', 'Google Inc', 'GOOGLE INCORPORATED'];

// Add delays to avoid rate limiting
await page.waitForTimeout(2000);

// Check selectors manually
// Go to https://search.sunbiz.org/Inquiry/CorporationSearch/ByName/
// Right-click elements to find correct selectors
```

### Selectors not working

**Error**: `Timeout waiting for locator to resolve selector`

**Solution**:
1. Website selectors may have changed
2. Verify selector manually in browser console:
   ```javascript
   document.querySelector(".corporationName p:nth-child(2)")
   ```
3. Update selectors in `config.js` if changed
4. Try using more stable selectors (IDs instead of classes)

### Playwright browser hangs

**Error**: Process runs indefinitely, doesn't complete

**Solution**:
```javascript
// Add timeout to browser launch
const browser = await chromium.launch({
  timeout: 30000,  // 30 seconds
  headless: true
});

// Add timeout to page operations
await page.goto(url, { timeout: 30000 });
```

### Memory usage too high

**Error**: `JavaScript heap out of memory`

**Solution**:
```javascript
// Close pages explicitly
await page.close();

// Don't store large responses in memory
// Process and discard data in chunks

// Increase Node.js memory
node --max-old-space-size=4096 app.js
```

## Supabase Issues

### Connection timeout

**Error**: `Failed to connect to Supabase` or `ECONNREFUSED`

**Solution**:
```bash
# Verify credentials
# 1. Check SUPABASE_URL format (should have .supabase.co)
# 2. Check SUPABASE_KEY is not expired
# 3. Test connection with curl:
curl -H "Authorization: Bearer YOUR_KEY" \
  https://YOUR-PROJECT.supabase.co/rest/v1/

# 4. Restart server
npm start
```

### Table doesn't exist

**Error**: `Error executing query: relation "businesses" does not exist`

**Solution**:
```sql
-- Create table in Supabase SQL Editor:
CREATE TABLE businesses (
  id BIGSERIAL PRIMARY KEY,
  corporate_name TEXT,
  document_number TEXT,
  fein_number TEXT,
  date_filed TEXT,
  state TEXT,
  status TEXT,
  principal_address TEXT,
  mailing_address TEXT,
  registered_agent TEXT,
  officer_director_detail TEXT,
  document_images JSONB DEFAULT '[]'::jsonb,
  annual_reports JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMP DEFAULT NOW()
);
```

### Insert fails with type error

**Error**: `invalid input syntax for type jsonb`

**Solution**:
```javascript
// Ensure arrays are properly formatted
const data = {
  document_images: Array.isArray(business.document_images) 
    ? business.document_images 
    : [],
  annual_reports: Array.isArray(business.annual_reports)
    ? business.annual_reports
    : []
};
```

### Permission denied

**Error**: `Error: new row violates row level security (RLS) policy`

**Solution**:
```sql
-- In Supabase, disable RLS for testing:
-- Go to SQL Editor
-- Run: ALTER TABLE businesses DISABLE ROW LEVEL SECURITY;

-- For production, configure proper RLS policies
-- See Supabase docs for row-level security
```

### Rate limiting

**Error**: `Too many requests` or `429 Conflict`

**Solution**:
```javascript
// Add exponential backoff
async function insertWithRetry(data, maxRetries = 3) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await supabase.from('businesses').insert([data]);
    } catch (error) {
      if (error.message.includes('429') && i < maxRetries - 1) {
        const delay = Math.pow(2, i) * 1000;
        await new Promise(r => setTimeout(r, delay));
        continue;
      }
      throw error;
    }
  }
}
```

## API Issues

### /crawl/ endpoint returns 400

**Error**: `{"error":"Missing required field: business_name"}`

**Solution**:
```bash
# Ensure request has correct format:
curl -X POST http://localhost:8000/crawl/ \
  -H "Content-Type: application/json" \
  -d '{"business_name":"Google"}'

# Not valid:
curl -X POST http://localhost:8000/crawl/ \
  -d '{"name":"Google"}'  # Wrong field name

curl -X POST http://localhost:8000/crawl/ \
  -d '"Google"'  # Not JSON object
```

### /health endpoint fails

**Error**: `Cannot GET /health`

**Solution**:
```bash
# Check if server is running
npm start

# Verify endpoint is defined in app.js
# Should have: app.get("/health", ...)

# Check port
http://localhost:8000/health
```

## Browser/Playwright Issues

### Chromium won't launch

**Error**: `Browser launch failed` or `spawn … ENOENT`

**Solution**:
```bash
# Install Playwright browsers
npx playwright install

# Install system dependencies
npx playwright install-deps

# Check installed browsers
npx playwright install --with-deps

# Verify installation
node -e "const pw = require('playwright'); console.log(pw.chromium)"
```

### Headless mode issues

**Error**: Chrome crashes immediately

**Solution**:
```javascript
// Use more stable args
const browser = await chromium.launch({
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--single-process'  // Try if multi-process fails
  ]
});
```

### Navigation timeout

**Error**: `Timeout 30000ms exceeded`

**Solution**:
```javascript
// Increase timeout
await page.goto(url, { timeout: 60000 });

// Use shorter wait state
await page.goto(url);
await page.waitForLoadState('domcontentloaded');  // Instead of networkidle

// Check network
// Website might be slow or blocked
```

## Environment Issues

### .env file not loading

**Error**: `undefined is not defined` for SUPABASE_URL

**Solution**:
```bash
# Verify .env file exists in project root
ls -la .env

# Check file format (no extra spaces or quotes)
# Correct: SUPABASE_URL=https://...
# Wrong:  SUPABASE_URL = https://...
# Wrong:  SUPABASE_URL="https://..."

# Restart server (dotenv loads on startup)
npm start
```

### Wrong environment loading

**Error**: Pointing to staging/production by mistake

**Solution**:
```bash
# List all env variables
env | grep SUPABASE

# Check which .env file is loaded
node -e "require('dotenv').config(); console.log(process.env)"

# For specific environment:
NODE_ENV=production npm start
```

## General Debugging

### Enable verbose logging

```javascript
// In app.js, set verbose scraper
const scraper = new FloridaSunBizScraper({
  verbose: true  // Shows detailed logs
});
```

### Check Node.js version

```bash
node --version  # Should be 18 or higher

# Update if needed
# Download from nodejs.org or use version manager:
nvm install 18
nvm use 18
```

### Test with simpler requests

```bash
# Test health first
curl http://localhost:8000/health

# Then test with simple business name
curl -X POST http://localhost:8000/crawl/ \
  -H "Content-Type: application/json" \
  -d '{"business_name":"Apple"}'
```

### Check system resources

```bash
# Check available memory
# On macOS/Linux:
free -h

# On Windows:
Get-ComputerInfo | Select-Object CsTotalPhysicalMemory

# Check disk space
df -h  # macOS/Linux
Get-Volume  # Windows

# Process info
ps aux | grep node  # macOS/Linux
Get-Process node  # Windows
```

## Performance Issues

### Slow scraping

**Solution**:
```javascript
// Add concurrent page processing
const concurrency = 3;
for (let i = 0; i < rows.length; i += concurrency) {
  const batch = rows.slice(i, i + concurrency);
  await Promise.all(batch.map(row => processRow(row)));
}

// Or use worker threads for CPU-bound tasks
```

### Database inserts are slow

**Solution**:
```javascript
// Batch inserts instead of individual
const Batch_SIZE = 50;
for (let i = 0; i < businesses.length; i += BATCH_SIZE) {
  const batch = businesses.slice(i, i + BATCH_SIZE);
  await supabase.from('businesses').insert(batch);
}
```

## Getting Help

### If you're stuck

1. **Check logs**: 
   ```bash
   npm start  # Look at console output
   ```

2. **Enable debug mode**:
   ```bash
   DEBUG=* npm start
   ```

3. **Test components individually**:
   ```bash
   npm test
   ```

4. **Check GitHub Issues**: Look for similar problems

5. **Review error message deeply**:
   - Read full stack trace
   - Note exact line number
   - Check what operation failed

### Common Error Messages

| Error | Means | Fix |
|-------|-------|-----|
| `ECONNREFUSED` | Can't connect | Check server running, URL correct |
| `ENOTFOUND` | DNS lookup failed | Check internet, domain name |
| `ETIMEDOUT` | Response took too long | Increase timeout, check network |
| `ERR_INVALID_ARG_TYPE` | Wrong data type | Check parameter types |
| `ENOMEM` | Out of memory | Increase memory, close tabs |

## Still Need Help?

1. Include full error message
2. Share `npm list` output
3. Describe what you were doing
4. Include relevant code snippets
5. Share environment info (Node version, OS)
