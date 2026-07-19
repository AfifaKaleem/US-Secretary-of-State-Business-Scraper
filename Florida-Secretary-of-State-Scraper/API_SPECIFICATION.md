# API Specification

Complete API documentation for the Florida Secretary of State Scraper.

## Base URL

```
http://localhost:8000
```

## Authentication

Currently, no authentication is required. Add authentication middleware for production.

## Endpoints

### POST /crawl/

Search for businesses on the Florida Secretary of State database and store results.

#### Request

```http
POST /crawl/ HTTP/1.1
Host: localhost:8000
Content-Type: application/json

{
  "business_name": "Google Inc"
}
```

#### Request Body

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `business_name` | string | Yes | Name of the business to search for |

#### Response (200 OK)

```json
{
  "message": "Successfully crawled and stored business data",
  "results_found": 5,
  "inserted": {
    "success": 5,
    "failed": 0
  },
  "results": [
    {
      "corporate_name": "GOOGLE INC",
      "document_number": "N88888",
      "fein_number": "65-0123456",
      "date_filed": "06/29/1998",
      "state": "CALIFORNIA",
      "status": "ACTIVE",
      "principal_address": "<html>123 Main St...",
      "mailing_address": "<html>123 Main St...",
      "registered_agent": "<html>John Doe...</html>",
      "officer_director_detail": "<html>Board Members...</html>",
      "annual_reports": [
        "https://search.sunbiz.org/..."
      ],
      "document_images": [
        "https://search.sunbiz.org/..."
      ]
    }
  ]
}
```

#### Response Fields

| Field | Type | Description |
|-------|------|-------------|
| `message` | string | Status message |
| `results_found` | number | Total businesses found |
| `inserted.success` | number | Successfully inserted to database |
| `inserted.failed` | number | Failed insertions |
| `results` | array | Array of business objects |

#### Business Object Fields

| Field | Type | Description |
|-------|------|-------------|
| `corporate_name` | string\|null | Official business name |
| `document_number` | string\|null | State document ID |
| `fein_number` | string\|null | Federal EIN number |
| `date_filed` | string\|null | Date business was filed |
| `state` | string\|null | State of incorporation |
| `status` | string\|null | Business status (ACTIVE, INACTIVE, etc) |
| `principal_address` | string\|null | Principal office address (HTML) |
| `mailing_address` | string\|null | Mailing address (HTML) |
| `registered_agent` | string\|null | Registered agent info (HTML) |
| `officer_director_detail` | string\|null | Officers/directors (HTML) |
| `annual_reports` | array | URLs to annual reports |
| `document_images` | array | URLs to document images |

#### Error Responses

**400 Bad Request** - Missing or invalid parameters

```json
{
  "error": "Missing required field: business_name"
}
```

**500 Internal Server Error** - Server error

```json
{
  "error": "Internal server error",
  "message": "Details about what went wrong"
}
```

#### Example Requests

**cURL**
```bash
curl -X POST http://localhost:8000/crawl/ \
  -H "Content-Type: application/json" \
  -d '{"business_name":"Amazon Inc"}'
```

**JavaScript/Node.js**
```javascript
const response = await fetch('http://localhost:8000/crawl/', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    business_name: 'Amazon Inc'
  })
});
const data = await response.json();
console.log(data);
```

**Python**
```python
import requests

response = requests.post(
    'http://localhost:8000/crawl/',
    json={'business_name': 'Amazon Inc'}
)
print(response.json())
```

**PowerShell**
```powershell
$body = @{
    business_name = "Amazon Inc"
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:8000/crawl/" `
  -Method POST `
  -Headers @{"Content-Type"="application/json"} `
  -Body $body
```

### GET /health

Health check endpoint to verify the server is running.

#### Request

```http
GET /health HTTP/1.1
Host: localhost:8000
```

#### Response (200 OK)

```json
{
  "status": "ok",
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

#### Example

```bash
curl http://localhost:8000/health
```

## Data Models

### Business

Represents a business entity scraped from the Florida SunBiz database.

```javascript
{
  id?: bigint,                           // Database ID (auto-generated)
  corporate_name?: string,               // Official business name
  document_number?: string,              // State document number
  fein_number?: string,                  // Federal EIN
  date_filed?: string,                   // Filing date
  state?: string,                        // State of incorporation
  status?: string,                       // Current status
  principal_address?: string,            // Principal address (HTML)
  mailing_address?: string,              // Mailing address (HTML)
  registered_agent?: string,             // Registered agent (HTML)
  officer_director_detail?: string,      // Officers/directors (HTML)
  document_images?: string[],            // Document image URLs
  annual_reports?: string[],             // Annual report URLs
  created_at?: timestamp                 // Record creation time
}
```

### CrawlRequest

Request body for the `/crawl/` endpoint.

```javascript
{
  business_name: string  // Required: name to search for
}
```

### CrawlResponse

Response from the `/crawl/` endpoint.

```javascript
{
  message: string,       // Status message
  results_found: number, // Count of businesses found
  inserted: {
    success: number,     // Successfully stored records
    failed: number       // Failed inserts
  },
  results: Business[]    // Array of business objects
}
```

## Rate Limiting

Currently no rate limiting is implemented. In production environments, consider adding:

1. **IP-based rate limiting**: Using `express-rate-limit`
2. **User-based rate limiting**: Using API keys
3. **Request queuing**: Using Bull or RabbitMQ

Example:
```javascript
import rateLimit from 'express-rate-limit';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // 100 requests per window
});

app.post('/crawl/', limiter, async (req, res) => {
  // Handler
});
```

## Error Handling

The API uses standard HTTP status codes:

| Code | Meaning | Example |
|------|---------|---------|
| 200 | OK | Successful crawl |
| 400 | Bad Request | Missing parameter |
| 500 | Server Error | Unexpected error |

All error responses include an `error` field with a description.

## Best Practices

### Request Validation

Always validate input:
```javascript
if (!business_name || typeof business_name !== 'string') {
  return res.status(400).json({ error: 'Invalid business_name' });
}
```

### Error Handling

Wrap operations in try-catch:
```javascript
try {
  const results = await crawlBusinessDetails(businessName);
  // Process results
} catch (error) {
  console.error('Error:', error);
  return res.status(500).json({ error: error.message });
}
```

### Timeout Handling

Set appropriate timeouts for slow operations:
```javascript
const timeoutMs = 30000; // 30 seconds
Promise.race([
  crawlBusinessDetails(name),
  new Promise((_, reject) =>
    setTimeout(() => reject(new Error('Timeout')), timeoutMs)
  )
]);
```

## Versioning

Current API version: **1.0.0**

Consider adding versioning in future releases:
```
GET /api/v1/crawl/
GET /api/v2/crawl/
```

## Performance Metrics

Expected performance based on typical usage:

| Operation | Duration | Notes |
|-----------|----------|-------|
| Single search | 5-15s | Depends on result count |
| Database insert | 100-200ms per record | Supabase latency dependent |
| Full request | 6-20s | Varies by network conditions |

## Security Considerations

1. **HTTPS**: Use HTTPS in production
2. **CORS**: Configure CORS properly
3. **Rate Limiting**: Implement to prevent abuse
4. **Input Validation**: Validate all inputs
5. **SQL Injection**: Use parameterized queries (Supabase does this by default)
6. **API Keys**: Use API keys for production
7. **Logging**: Log all requests for audit trails

## Limits

No hard limits currently configured, but recommended:

- Max business name length: 255 characters
- Max results per search: 1000
- Max request timeout: 60 seconds
- Max concurrent crawls: 5

## Future Enhancements

Potential API improvements:

1. **Pagination**: Support offset/limit for large result sets
2. **Filtering**: Support filters (status, state, date range)
3. **Async Jobs**: Return job ID immediately, poll for results
4. **Webhooks**: Notify when crawl completes
5. **Caching**: Cache results to reduce duplicate requests
6. **Search**: Full-text search across scraped data
7. **Batch API**: Support multiple searches in one request
8. **CSV Export**: Export results as CSV

## Examples

See `examples.js` for complete working examples of different use cases.
