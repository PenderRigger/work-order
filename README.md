# Penders Sailing Solutions — Work Order & Job Management

Mobile-friendly work order app for Jake Pender’s marine rigging and sailmaking business.

This repository is source code only. Live customer records, the SQLite database, uploaded job photos and documents, and secrets stay out of git. Restore those from the private data backup.

## Features

- Customers, boats, photos, and job files
- Dated work orders with a color-coded status pipeline
- Job locations, a map of nearby yards and longer travel, and Apple Maps / Google Maps directions
- Materials, catalog lookup, labor hours, and a jobsite timer
- Distributor price-list import from `.xlsx`, `.xls`, and `.csv`
- Google / Apple calendar subscription feed and one-click calendar actions
- Excel export for offline data management

## Requirements

- Node.js 20 or newer
- npm

## Setup and run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Production:

```bash
npm install
npm run build
npm start
```

The production server listens on port 3000 by default. To choose a port:

```bash
npm start -- --port 3000
```

On first start with an empty `data` folder, the app creates `data/penders.db` and seeds sample jobs. That sample data is only for a fresh install. Restore the private backup before using the app for real shop work, or the live jobs will be missing.

## Where data lives

Persistent data is stored in `./data`:

- `data/penders.db` — customers, boats, work orders, parts, settings
- `data/uploads/` — job photos, documents, and uploaded price lists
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

## Deploy

This app needs a Node server and a writable disk for `./data`. It is not a static site.

1. Copy the source onto the server. Do not copy `node_modules` or `.next`.
2. Run `npm install` and `npm run build`.
3. Restore the private data backup into `./data` as described above.
4. Start with `npm start`, and keep that process running behind HTTPS.
5. Back up `data/penders.db` and `data/uploads` regularly. Those files are the shop records.

If the host sets `PORT`, `next start` uses it. Set `DATA_DIR` if the database should live outside the app folder.

## Calendar feed

Subscribe Apple Calendar or Google Calendar to:

`/api/calendar.ics?token=YOUR_TOKEN`

The Calendar page shows the live URL and copy button. The token is stored in the database, so it comes back when the data backup is restored.

## Sample data

A brand-new empty database seeds sample marine jobs, including a sample Wendy Lea work order. Clear or restore sample data from Settings. Do not use Clear sample data on the restored live shop database unless you intend to remove sample-flagged records.
