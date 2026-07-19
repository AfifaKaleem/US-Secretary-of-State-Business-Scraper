# Deployment Guide

Deploy the Florida Secretary of State Scraper to cloud platforms.

## Local Development

### Prerequisite Setup

1. Install Node.js 18+ from [nodejs.org](https://nodejs.org)
2. Clone the project and install dependencies:
   ```bash
   npm install
   ```
3. Create `.env` file with Supabase credentials
4. Run locally:
   ```bash
   npm run dev
   ```

## Deployment Platforms

### 1. Heroku

#### Step 1: Prepare for Deployment

```bash
# Create Procfile
echo "web: node app.js" > Procfile

# Create runtime.txt for specific Node version
echo "node-18.17.1" > runtime.txt
```

#### Step 2: Deploy

```bash
# Install Heroku CLI
# Then login and create app
heroku login
heroku create your-app-name

# Add environment variables
heroku config:set SUPABASE_URL=https://...
heroku config:set SUPABASE_KEY=your-key

# Deploy
git push heroku main
```

#### Step 3: Monitor

```bash
heroku logs --tail
heroku ps
```

### 2. Render

#### Step 1: Connect GitHub

1. Go to [render.com](https://render.com)
2. Click "New +" → "Web Service"
3. Connect your GitHub repository

#### Step 2: Configure

```
Name: florida-scraper
Environment: Node
Build Command: npm install
Start Command: npm start
Region: Choose closest to your location
```

#### Step 3: Environment Variables

Add in Render dashboard:
```
SUPABASE_URL: your-url
SUPABASE_KEY: your-key
```

### 3. Railway

#### Step 1: Setup

```bash
# Install Railway CLI
npm install -g railway

# Login to Railway
railway login

# Create project
railway init
```

#### Step 2: Deploy

```bash
# Set environment variables
railway variables set SUPABASE_URL=your-url
railway variables set SUPABASE_KEY=your-key

# Deploy
railway up
```

### 4. DigitalOcean App Platform

#### Step 1: Create App

1. Go to [DigitalOcean](https://www.digitalocean.com)
2. Apps → Create App
3. Connect GitHub repository

#### Step 2: Configure

```yaml
name: florida-scraper
services:
- name: api
  http_port: 8000
  github:
    branch: main
    repo: your-username/repo-name
  envs:
  - key: SUPABASE_URL
    scope: RUN_AND_BUILD_TIME
    value: ${DB_URL}
  - key: SUPABASE_KEY
    scope: RUN_AND_BUILD_TIME
    value: ${DB_KEY}
```

### 5. AWS Lambda (Serverless)

**Note**: Playwright is large and may exceed Lambda limits. Consider alternatives.

```javascript
// lambda.js - AWS Lambda handler
import app from './app.js';
import serverless from 'serverless-http';

export const handler = serverless(app);
```

Deploy using Serverless Framework:
```bash
npm install -g serverless
serverless deploy
```

### 6. Docker Deployment

#### Create Dockerfile

```dockerfile
FROM node:18-slim

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Install Playwright dependencies
RUN apt-get update && apt-get install -y \
  libnss3 libnspr4 libdbus-1-3 libatk1.0-0 \
  libxkbcommon0 libx11-6 libxcursor1 libxrandr2

# Copy app
COPY . .

# Expose port
EXPOSE 8000

# Start app
CMD ["node", "app.js"]
```

#### Build and Push

```bash
# Build
docker build -t florida-scraper:latest .

# Run locally
docker run -p 8000:8000 \
  -e SUPABASE_URL=your-url \
  -e SUPABASE_KEY=your-key \
  florida-scraper:latest

# Push to Docker Hub
docker tag florida-scraper:latest username/florida-scraper:latest
docker push username/florida-scraper:latest
```

#### Deploy to Services

**Docker Compose**:
```yaml
version: '3.8'
services:
  scraper:
    image: florida-scraper:latest
    ports:
      - "8000:8000"
    environment:
      SUPABASE_URL: ${SUPABASE_URL}
      SUPABASE_KEY: ${SUPABASE_KEY}
```

**Kubernetes**:
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: florida-scraper
spec:
  replicas: 2
  selector:
    matchLabels:
      app: florida-scraper
  template:
    metadata:
      labels:
        app: florida-scraper
    spec:
      containers:
      - name: scraper
        image: florida-scraper:latest
        ports:
        - containerPort: 8000
        env:
        - name: SUPABASE_URL
          valueFrom:
            secretKeyRef:
              name: supabase
              key: url
        - name: SUPABASE_KEY
          valueFrom:
            secretKeyRef:
              name: supabase
              key: key
```

### 7. Azure App Service

#### Step 1: Prepare

```bash
# Create web.config for IIS
cat > web.config << 'EOF'
<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <system.webServer>
    <webSocket enabled="false" />
    <handlers>
      <add name="iisnode" path="app.js" verb="*" modules="iisnode" />
    </handlers>
    <iisnode node_env="production" />
  </system.webServer>
</configuration>
EOF
```

#### Step 2: Deploy with Azure CLI

```bash
# Create resource group
az group create --name rg-florida-scraper --location eastus

# Create app service plan
az appservice plan create \
  --name plan-florida-scraper \
  --resource-group rg-florida-scraper \
  --sku B2 --is-linux

# Create app
az webapp create \
  --name florida-scraper \
  --resource-group rg-florida-scraper \
  --plan plan-florida-scraper \
  --runtime "NODE:18-lts"

# Set environment variables
az webapp config appsettings set \
  --name florida-scraper \
  --resource-group rg-florida-scraper \
  --settings \
    SUPABASE_URL="your-url" \
    SUPABASE_KEY="your-key" \
    NODE_ENV="production"

# Deploy from Git
az webapp deployment source config-zip \
  --resource-group rg-florida-scraper \
  --name florida-scraper \
  --src-path app.zip
```

### 8. Google Cloud Run

#### Step 1: Create Container

```bash
# Build container
gcloud builds submit --tag gcr.io/PROJECT-ID/florida-scraper

# Or use Cloud Build
gcloud builds submit --tag gcr.io/PROJECT-ID/florida-scraper .
```

#### Step 2: Deploy

```bash
gcloud run deploy florida-scraper \
  --image gcr.io/PROJECT-ID/florida-scraper \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars SUPABASE_URL=your-url,SUPABASE_KEY=your-key
```

## Environment-Specific Configuration

### Development

```env
NODE_ENV=development
PORT=8000
SUPABASE_URL=https://dev.supabase.co
SUPABASE_KEY=dev-key
```

### Staging

```env
NODE_ENV=production
PORT=8000
SUPABASE_URL=https://staging.supabase.co
SUPABASE_KEY=staging-key
LOG_LEVEL=info
```

### Production

```env
NODE_ENV=production
PORT=${PORT}  # Auto-assigned by platform
SUPABASE_URL=https://prod.supabase.co
SUPABASE_KEY=prod-key
LOG_LEVEL=warn
```

## Performance Optimization

### Memory

Playwright is memory-intensive. Allocate sufficient memory:

- Development: 512 MB
- Production: 1-2 GB

### CPU

Use multi-core systems:

- Development: 1-2 cores
- Production: 2-4 cores

### Environment Variables for Optimization

```javascript
// app.js
const memoryLimitMb = 512;
process.on('uncaughtException', (error) => {
  console.error('Uncaught exception:', error);
  process.exit(1);
});
```

### Connection Pooling

```javascript
// Use connection pooling for Supabase
const supabase = createClient(url, key, {
  auth: {
    persistSession: false
  },
  // Connection reuse settings
  realtime: {
    params: {
      eventsPerSecond: 10
    }
  }
});
```

## Monitoring & Logging

### Log Aggregation

**Option 1: Papertrail**
```bash
npm install winston-papertrail
```

**Option 2: LogRocket**
```bash
npm install logrocket
```

**Option 3: Datadog**
```bash
npm install bunyan-datadog-logger
```

### Health Checks

Platforms will regularly ping `/health`:
```bash
curl http://your-app/health
```

Configure health check settings:
- Path: `/health`
- Interval: 30 seconds
- Timeout: 10 seconds

### Alerting

Set up alerts for:
- High error rate (>5%)
- Response time (>10s)
- API failures
- Database connection issues

## Scaling Considerations

### Horizontal Scaling

Multiple instances behind a load balancer:
- Stateless requests ✓
- No session storage needed ✓
- Supabase scales automatically ✓

### Vertical Scaling

For increased concurrency:
- Increase memory allocation
- Increase CPU cores
- Add connection pooling

## Cost Optimization

### Estimate Monthly Costs

| Platform | Free Tier | Pro | Notes |
|----------|-----------|-----|-------|
| Heroku | $0 (sleeping) | $7+/mo | Very cost-effective |
| Render | $7/mo | $12+/mo | Good value |
| Railway | $5/mo | $10+/mo | Cheap |
| DigitalOcean | $0 | $5+/mo | Very affordable |
| AWS Lambda | Free (1M requests) | $0.20 per 1M | Pay-per-use |
| Google Cloud Run | Free (2M requests) | $0.24 per 1M | Pay-per-use |

### Reduce Costs

1. **Use free tier** for development
2. **Implement caching** to reduce scrapes
3. **Schedule off-peak scrapes** to share resources
4. **Use serverless** for unpredictable workloads
5. **Monitor Supabase usage** and optimize queries

## Troubleshooting Deployments

### App won't start
```bash
# Check logs
logs command (platform-specific)

# Verify environment variables are set
# Check Node version compatibility
```

### Playwright fails
```bash
# Install system dependencies
apt-get install libnss3 libnspr4 libdbus-1-3 ...

# Use headless-only mode (already configured)
# Check memory allocation
```

### Supabase connection fails
```bash
# Verify credentials are correct
# Check network connectivity
# Ensure project is active
```

## Post-Deployment Checklist

- [ ] Environment variables configured
- [ ] Health check endpoint verified
- [ ] SSL/HTTPS enabled
- [ ] Monitoring and logging set up
- [ ] Backup strategy in place
- [ ] Auto-scaling configured (if applicable)
- [ ] Load balancer configured (if multiple instances)
- [ ] DNS configured
- [ ] Initial load test completed
- [ ] Error handling tested
