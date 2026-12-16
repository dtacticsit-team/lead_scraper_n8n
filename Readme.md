
# Self-Hosted Local Business Lead Scraper (n8n + Playwright)

A self-hosted, zero-API-key Google Maps lead scraping stack powered by **n8n** and a headless **Playwright (Chromium)** microservice.

It provides a browser-based form where anyone can enter a **city**, **business category** (e.g., `clinic`, `saloon`, `restaurant`), optional **localities**, and a **target lead count**, automatically filtering for businesses **without a website** and exporting a dynamically named, timestamped CSV file.

---

## Features

- **Zero External Scraping APIs:** Uses headless Chromium via Playwright—no Google Places API billing or third-party credit limits.
- **Browser Form Interface:** Trigger scrapes from any device via an n8n Form URL (`city`, `category`, `localities`, `target_leads`, and `only_without_website`).
- **Smart Deduplication & Target Cap:** Deduplicates listings across multiple localities and stops once the requested target lead count is reached.
- **Dynamic CSV Filenames:** Automatically names exported files using the query parameters and IST timestamp (e.g., `clinic_coimbatore_50leads_2026-12-15_15-30-00.csv`).
- **One-Command VPS Deployment:** Includes Docker Compose and a bootstrap script (`deploy.sh`) that installs Docker, builds the containers, and imports the workflow automatically.

---

## Architecture

```text
┌─────────────────────┐      HTTP POST /scrape      ┌──────────────────────────┐
│                     │ ──────────────────────────► │                          │
│   n8n Workflow      │                             │   Playwright Scraper     │
│  (Form → CSV)       │ ◄────────────────────────── │   (Express + Chromium)   │
│   Port: 5678        │      JSON Leads Array       │   Internal Port: 3333    │
└─────────────────────┘                             └──────────────────────────┘
```

1. **Lead Scraper Form (n8n Form Trigger):** Collects user search parameters in the browser.
2. **Playwright Scraper Service (`server.js` + `gmaps-scraper.js`):** Launches headless Chromium, searches Google Maps per locality, scrolls the feed, extracts business details (`business_name`, `category`, `phone`, `email`, `address`, `rating`, `reviews_count`, `website`, `google_maps_url`), and filters out businesses that already have a website. When `only_without_website` is disabled and a website is present, it also checks the website for a contact email.
3. **Unpack & Export (`Code` + `Convert to File`):** Converts the JSON response into a downloadable `.csv` file.

---

## Project Structure

```text
lead-scraper-stack/
├── README.md                 # Project documentation
├── .gitignore                # Git ignore rules (.env, node_modules, logs)
├── deploy.sh                 # Single-command VPS setup & workflow import script
├── docker-compose.yml        # Orchestrates n8n, PostgreSQL, and playwright-scraper containers
├── .env                      # Environment variables (VPS IP, encryption key, timezone, DB)
├── scraper/
│   ├── Dockerfile            # Builds Node + Playwright Chromium container
│   ├── package.json          # Express, Prisma & Playwright dependencies
│   ├── prisma/
│   │   └── schema.prisma     # PostgreSQL Lead model schema
│   ├── gmaps-scraper.js      # Core Playwright Google Maps scraping logic (CLI + module)
│   └── server.js             # Express HTTP wrapper exposing POST /scrape & Prisma upsert
└── workflows/
    └── workflow.json         # Exported n8n workflow ready for auto-import
```

---

## Prerequisites

### For VPS Production Deployment (Recommended)

- **Server:** Linux VPS running **Ubuntu 22.04 or 24.04 LTS**
- **Specs:** Minimum **2 vCPUs, 4 GB RAM, 40 GB SSD** (required to run headless Chromium alongside n8n)
- **Open Ports:** `22` (SSH) and `5678` (n8n Web UI & Form Trigger)

### For Local Windows Development

- **Node.js:** v20+ (tested on Node.js v24)
- **Storage:** ~1.5 GB free space for n8n data and Playwright Chromium binaries

---

## Quick Start: Deploy to a Linux VPS (Single Command)

### 1. Configure `.env`

Edit the `.env` file in the root folder before uploading:

```env
VPS_HOST=YOUR_VPS_PUBLIC_IP
N8N_ENCRYPTION_KEY=replace_with_a_random_32_character_secret
GENERIC_TIMEZONE=Asia/Kolkata
TZ=Asia/Kolkata

POSTGRES_USER=postgres
POSTGRES_PASSWORD=replace_with_a_strong_password
POSTGRES_DB=n8n
```

To generate a random 32-character `N8N_ENCRYPTION_KEY`:

- **PowerShell:** `-join ((48..57 + 65..90 + 97..122) | Get-Random -Count 32 | ForEach-Object {[char]$_})`
- **Linux/macOS:** `openssl rand -hex 24`

> **Important:** Back up your `N8N_ENCRYPTION_KEY`. n8n uses it to encrypt saved credentials in its database.

### 2. Verify Workflow Endpoint URL

Ensure the HTTP Request node inside `workflows/workflow.json` points to the Docker service hostname:

```text
http://playwright-scraper:3333/scrape
```

### 3. Upload & Launch in One Command

From your local machine inside the parent directory of `lead-scraper-stack`, run:

```bash
scp -r ./lead-scraper-stack root@YOUR_VPS_PUBLIC_IP:/opt/lead-scraper-stack && ssh root@YOUR_VPS_PUBLIC_IP "cd /opt/lead-scraper-stack && chmod +x deploy.sh && ./deploy.sh"
```

*(On Windows PowerShell, replace `./lead-scraper-stack` with `"D:\company\landing pages\lead-scraper-stack"`.)*

### 4. Open Firewall Port (If UFW is Active)

```bash
ssh root@YOUR_VPS_PUBLIC_IP "ufw allow 22/tcp && ufw allow 5678/tcp && ufw --force enable"
```

### 5. Activate the Workflow

1. Open `http://YOUR_VPS_PUBLIC_IP:5678` in your browser and create your n8n admin account.
2. Open the imported **100% Free Local Google Maps Lead Scraper** workflow.
3. Toggle **Active / Publish** in the top-right corner.
4. Click the **Lead Scraper Form** node to copy your **Production Form URL**.

---

## Running Locally on Windows (Without Docker)

If you want to run everything locally on Windows (storing all files on `D:\` instead of `C:\`):

### 1. Install Scraper Dependencies

```powershell
cd "D:\company\landing pages\lead-scraper-stack\scraper"
$env:PLAYWRIGHT_BROWSERS_PATH = "D:\company\landing pages\n8n-local\scraper\browsers"
npm install
npx playwright install chromium
```

### 2. Start the Local Scraper API (Terminal 1)

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = "D:\company\landing pages\n8n-local\scraper\browsers"
node "D:\company\landing pages\lead-scraper-stack\scraper\server.js"
```

Verify it is running at `http://localhost:3333/health`.

### 3. Start Local n8n (Terminal 2)

```powershell
$env:N8N_USER_FOLDER = "D:\company\landing pages\n8n-local"
npx n8n@2
```

Open `http://localhost:5678`, import `workflows/workflow.json`, set the HTTP Request URL to `http://localhost:3333/scrape`, and click **Execute**.

---

## How to Use the Scraper

1. Open your **Lead Scraper Form** URL in any browser.
2. Fill in the search fields:
   - **city:** Target city (e.g., `Coimbatore`, `Chennai`, `Bengaluru`)
   - **category:** Business type (e.g., `clinic`, `dental clinic`, `saloon`, `restaurant`)
   - **localities:** *(Optional)* Comma-separated neighborhoods for deeper coverage (e.g., `RS Puram, Peelamedu, Gandhipuram, Saravanampatti`). Leave blank for a general city-wide search.
   - **target_leads:** Number of leads to collect (e.g., `50`, `100`, `150`)
   - **only_without_website:** Select `Yes - No Website Only` to filter out businesses that already have a website, or `No - Include All Leads` to capture every listing.
3. Click **Submit** and wait for the workflow to complete (~2–3 seconds per lead).
4. In n8n, open the **Export Dynamic CSV** node (or download from the execution history) to save your `.csv` file.

### Exported CSV Columns

| Column              | Description                                                              |
| :------------------ | :----------------------------------------------------------------------- |
| `business_name`   | Name of the business on Google Maps                                      |
| `category`        | Primary business category                                                |
| `city`            | Searched city                                                            |
| `area`            | Matching locality or city                                                |
| `phone`           | Listed phone number                                                      |
| `email`           | Extracted email from Google Maps or business website (when available)    |
| `address`         | Full street address                                                      |
| `rating`          | Google Maps star rating                                                  |
| `reviews_count`   | Total number of customer reviews                                         |
| `website`         | `"NONE"` when filtered for no-website leads, otherwise the website URL |
| `google_maps_url` | Direct link to the Google Maps listing                                   |

---

## CLI Usage (Standalone Scraper Testing)

You can also test `gmaps-scraper.js` directly from the command line without n8n:

```bash
node scraper/gmaps-scraper.js "Coimbatore" "clinic" "RS Puram, Peelamedu" 10 true
```

Arguments in order:

1. `city` (default: `"Coimbatore"`)
2. `category` (default: `"clinic"`)
3. `localities` (comma-separated string, or `""`)
4. `target_leads` (default: `50`)
5. `only_without_website` (`"true"` or `"false"`, default: `"true"`)

---

## Useful Docker Management Commands

Run these inside `/opt/lead-scraper-stack` on your VPS:

```bash
# Check container status
docker compose ps

# View live scraper logs
docker compose logs -f playwright-scraper

# View live n8n logs
docker compose logs -f n8n

# Restart services after editing server.js or .env
docker compose up -d --build

# Stop all services
docker compose down
```

---

## Troubleshooting

- **HTTP Request Timeout in n8n:** Large scrapes (`100+` leads) typically take 3–5 minutes because Chromium visits each listing page individually. Ensure the HTTP Request node's **Timeout** option is set to at least `600000` ms (10 minutes).
- **Fewer Leads Returned Than Requested:** Google Maps usually displays up to ~60–120 results per single search feed. To reach `100–150+` no-website leads, enter 4–6 comma-separated neighborhoods in the **localities** field.
- **Chromium Crash in Docker:** Ensure `shm_size: "1gb"` is present under `playwright-scraper` in `docker-compose.yml` and `--no-sandbox` / `--disable-dev-shm-usage` flags remain enabled in `gmaps-scraper.js`.
- **Login Cookie Warning on HTTP:** If accessing n8n over plain `http://VPS_IP:5678`, keep `N8N_SECURE_COOKIE=false` in `docker-compose.yml`. Once HTTPS is configured with a domain name, set `N8N_SECURE_COOKIE=true`.
