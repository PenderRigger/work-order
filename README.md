# Penders Sailing Solutions — Work Order & Job Management

Mobile-friendly work order app for Jake Pender’s marine rigging and sailmaking business.

This repository is source code only. Live customer records, the SQLite database, uploaded job photos and documents, and secrets stay out of git. Restore those from the private data backup.

## Features

- Customers, boats, photos, and job files
- Boatyards and marinas with contact, point-of-contact, and notes
- Estimates that match the work order printout, then convert to an open work order when approved
- Dated work orders with a color-coded status pipeline
- Job locations from saved yards and marinas, or a customer address that stays on the work order only
- A map of nearby yards and longer travel, and Apple Maps / Google Maps directions
- Multiple material lines, catalog lookup, labor hours, and a jobsite timer
- Distributor price-list import from `.xlsx`, `.xls`, and `.csv`
- Google / Apple calendar subscription feed and one-click calendar actions
- Excel export for offline data management
- Recordings and transcriptions with bot import, customer assignment, and archive

## Requirements

- Node.js 20 or newer
- npm

## Setup and run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

For local login, copy `.env.example` to `.env.local` and set `APP_PASSWORD` plus `SESSION_SECRET`. If `APP_PASSWORD` is unset, local development stays open and prints a console warning.

Production:

```bash
npm install
npm run build
npm start
```

Production requires `APP_PASSWORD` and `SESSION_SECRET`. If either is missing, the app fails closed: pages redirect to `/login`, which shows a setup notice, and `/api/*` returns `401`.

The production server listens on port 3000 by default. To choose a port:

```bash
npm start -- --port 3000
```

On first start with an empty `data` folder, the app creates `data/penders.db` and seeds sample jobs. That sample data is only for a fresh install. Restore the private backup before using the app for real shop work, or the live jobs will be missing.

## Where data lives

Persistent data is stored in `./data`:

- `data/penders.db` — customers, boats, work orders, parts, settings
- `data/uploads/` — job photos, documents, and uploaded price lists
- `data/uploads/recordings/` — imported call audio
- `data/tmp/` — temporary import files

You can point the app at another folder with the `DATA_DIR` environment variable. Do not commit `data/penders.db`, `data/uploads`, `.env` files, or Google client secrets.

## Restore the data backup

The private backup archive is `penders-sailing-wo-data-backup.tar.gz`. It contains:

- `penders.db` — a consistent SQLite snapshot of the live shop database
- `uploads/` — uploaded job files and price lists
- `tmp/` — leftover import files, if any
- `json/` — a readable JSON dump of every table
- `MANIFEST.txt` — record counts from the backup

Stop the app, then restore:

```bash
# from the app folder
mkdir -p /tmp/penders-restore
tar -xzf penders-sailing-wo-data-backup.tar.gz -C /tmp/penders-restore

# keep a copy of whatever is currently in data, then replace it
mkdir -p data
rm -f data/penders.db data/penders.db-wal data/penders.db-shm
cp /tmp/penders-restore/penders-sailing-wo-data/penders.db data/penders.db
rm -rf data/uploads data/tmp
cp -a /tmp/penders-restore/penders-sailing-wo-data/uploads data/uploads
cp -a /tmp/penders-restore/penders-sailing-wo-data/tmp data/tmp
```

Start the app again with `npm start`. Confirm Wendy Lea, Raper Jim, and McClellan Mike are on the Customers page, and that job files open from the work orders.

The JSON dump is for reading and checking the backup. The app itself restores from `penders.db` and the `uploads` folder.

## Login

The public site is protected by a single shop password.

- `APP_PASSWORD` — the password Jake types on `/login`
- `SESSION_SECRET` — a long random string used to sign the 30-day session cookie

Generate a secret with:

```bash
openssl rand -hex 32
```

Unauthenticated page requests redirect to `/login`. Unauthenticated `/api/*` requests return `401`. After sign-in, the app sets an `HttpOnly`, `SameSite=Lax` cookie (`Secure` on HTTPS / production). Use **Sign Out** in the sidebar, the mobile header, or Settings.

`/api/health` stays public and returns `{ "ok": true }` for host health checks. The calendar subscription feed stays on its own token and does not need the browser login cookie.

## Recordings and bot import

Jake can upload audio or paste a transcript from **Recordings**. A bot can import the same records without a browser login:

`POST /api/recordings/import`

Send `Authorization: Bearer TOKEN` or `X-Bot-Api-Key: TOKEN`. The token is generated on first run and shown in Settings and on the Recordings page. You can also set `BOT_IMPORT_TOKEN` in the environment. JSON and `multipart/form-data` uploads are both accepted. Include `transcript`, `summary`, and `actionItems` (or `action_items`) when the bot has them. Imports without a `customerId` stay **unassigned** until Jake links them to a customer or work order.

From the Assign Recording menu, Jake can pick an existing customer or choose **Add New Customer**. That opens the New Customer page with the recording attached, and saving the customer links the audio, transcript, summary, and action items.

Assigned recordings appear on the customer and work order pages. Handled recordings can be moved to Archive and restored later.

## Deploy

This app needs a Node server and a writable disk for `./data`. It is not a static site.

1. Copy the source onto the server. Do not copy `node_modules` or `.next`.
2. Run `npm install` and `npm run build`.
3. Restore the private data backup into `./data` as described above.
4. Set `APP_PASSWORD` and `SESSION_SECRET`.
5. Start with `npm start`, and keep that process running behind HTTPS.
6. Back up `data/penders.db` and `data/uploads` regularly. Those files are the shop records.

If the host sets `PORT`, `next start` uses it. Set `DATA_DIR` if the database should live outside the app folder.

### Railway or Render

1. Create a Node web service from this repository.
2. Build command: `npm install && npm run build`
3. Start command: `npm start`
4. Add environment variables:
   - `APP_PASSWORD` — shop password
   - `SESSION_SECRET` — output of `openssl rand -hex 32`
   - `NODE_ENV=production`
   - `DATA_DIR=/data` if the persistent volume is mounted at `/data`
5. Attach a persistent volume for shop data:
   - Railway: add a volume and mount it at `/data`, then set `DATA_DIR=/data`
   - Render: add a disk mounted at `/data`, then set `DATA_DIR=/data`
6. Restore the private backup onto that volume (`penders.db` and `uploads/`).
7. Set the health check path to `/api/health`.

Without the volume, deploys wipe `data/penders.db` and uploaded job files. Keep HTTPS on so the session cookie can use the `Secure` flag.

## Calendar feed

Subscribe Apple Calendar or Google Calendar to:

`/api/calendar.ics?token=YOUR_TOKEN`

The Calendar page shows the live URL and copy button. The token is stored in the database, so it comes back when the data backup is restored. Calendar apps fetch this feed without signing in to the web app.

## Sample data

A brand-new empty database seeds sample marine jobs, including a sample Wendy Lea work order. Clear or restore sample data from Settings. Do not use Clear sample data on the restored live shop database unless you intend to remove sample-flagged records.
