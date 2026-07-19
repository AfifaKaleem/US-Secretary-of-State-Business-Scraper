# Quick Start Guide

Get the Florida Secretary of State Scraper running in 5 minutes.

## Prerequisites

- Node.js 18+ installed
- Supabase account (free tier works fine)

## Step 1: Install Dependencies

```bash
npm install
```

This installs:
- `playwright` - Browser automation
- `express` - Web server
- `@supabase/supabase-js` - Database client
- `dotenv` - Environment variable management
- `cors` - Cross-origin support

## Step 2: Set Up Supabase

1. Go to [https://supabase.com](https://supabase.com) and create a free project
2. In your Supabase dashboard, go to **SQL Editor** and run this SQL:

```sql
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

3. Get your credentials:
   - Go to **Settings → API**
   - Copy **Project URL** (SUPABASE_URL)
   - Copy **anon public** key (SUPABASE_KEY)

## Step 3: Configure Environment

Create `.env` file (copy from `.env.example`):

```bash
cp .env.example .env
```

Edit `.env` and add your credentials:

```env
SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
SUPABASE_KEY=your-anon-key-here
PORT=8000
```

## Step 4: Start the Server

Development mode (with auto-reload):
```bash
npm run dev
```

Or production mode:
```bash
npm start
```

You should see:
```
Florida Secretary of State Scraper running on port 8000
POST /crawl/ - Crawl business details
GET /health - Health check
```

## Step 5: Test It!

In another terminal, test the health endpoint:

```bash
curl http://localhost:8000/health
```

Response:
```json
{"status":"ok","timestamp":"2024-01-15T10:30:00.000Z"}
```

Now test the scraper with a business name:

```bash
curl -X POST http://localhost:8000/crawl/ \
  -H "Content-Type: application/json" \
  -d '{"business_name":"Amazon"}'
```

The scraper will:
1. Search for "Amazon" on SunBiz
2. Fetch details for each result
3. Store everything in Supabase
4. Return the results

## Using from JavaScript/Node

```javascript
const response = await fetch('http://localhost:8000/crawl/', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ business_name: 'Google' })
});

const data = await response.json();
console.log(`Found ${data.results_found} businesses`);
console.log(`Inserted ${data.inserted.success} records`);
```

## Using from Python

```python
import requests

response = requests.post(
    'http://localhost:8000/crawl/',
    json={'business_name': 'Apple'}
)

data = response.json()
print(f"Found {data['results_found']} businesses")
print(f"Inserted {data['inserted']['success']} records")
```

## Troubleshooting

### Port Already in Use
```bash
npm start -- --port 3000
```
Or modify PORT in `.env`

### Browser Won't Open
- Make sure Playwright installed properly: `npx playwright install`
- Check if system is 64-bit and supported

### Connection Refused
- Verify SUPABASE_URL and SUPABASE_KEY are correct
- Check internet connectivity
- Ensure Supabase project is active

### No Results Found
- Try different business names
- Check if website structure has changed
- Look at console logs for selector errors

## Next Steps

1. **Add Rate Limiting**: Prevent hammering SunBiz with requests
2. **Batch Scraping**: Create a file with multiple business names
3. **Better Parsing**: Use proper HTML parser for addresses
4. **Caching**: Store results to avoid duplicate scrapes
5. **Scheduled Jobs**: Run scraper on a schedule with node-cron

See `README.md` for full documentation and API details.
