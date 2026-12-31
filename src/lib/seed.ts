import type Database from "better-sqlite3";
import { nowISO } from "./format";

function statusId(db: Database.Database, slug: string) {
  const row = db.prepare(`SELECT id FROM statuses WHERE slug = ?`).get(slug) as { id: number };
  return row.id;
}

export function seedIfEmpty(db: Database.Database) {
  const count = db.prepare(`SELECT COUNT(*) as n FROM customers`).get() as { n: number };
  if (count.n > 0) return;
  restoreSampleData(db);
}

export function clearSampleData(db: Database.Database) {
  const sampleCustomers = db
    .prepare(`SELECT id FROM customers WHERE is_sample = 1`)
    .all() as { id: number }[];
  const ids = sampleCustomers.map((row) => row.id);
  if (ids.length) {
    const placeholders = ids.map(() => "?").join(",");
    db.prepare(`DELETE FROM files WHERE customer_id IN (${placeholders})`).run(...ids);
    db.prepare(
      `DELETE FROM files WHERE work_order_id IN (SELECT id FROM work_orders WHERE customer_id IN (${placeholders}))`
    ).run(...ids);
    db.prepare(
      `DELETE FROM line_items WHERE work_order_id IN (SELECT id FROM work_orders WHERE customer_id IN (${placeholders}))`
    ).run(...ids);
    db.prepare(
      `DELETE FROM labor_entries WHERE work_order_id IN (SELECT id FROM work_orders WHERE customer_id IN (${placeholders}))`
    ).run(...ids);
    db.prepare(
      `UPDATE recordings SET customer_id = NULL, work_order_id = NULL,
              status = CASE WHEN status = 'archived' THEN 'archived' ELSE 'unassigned' END
       WHERE customer_id IN (${placeholders})`
    ).run(...ids);
    db.prepare(`DELETE FROM work_orders WHERE customer_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM boats WHERE customer_id IN (${placeholders})`).run(...ids);
    db.prepare(`DELETE FROM customers WHERE id IN (${placeholders})`).run(...ids);
  }
  db.prepare(`DELETE FROM catalog_items WHERE price_list_id IN (SELECT id FROM price_lists WHERE is_sample = 1)`).run();
  db.prepare(`DELETE FROM price_lists WHERE is_sample = 1`).run();
}

export function restoreSampleData(db: Database.Database) {
  clearSampleData(db);
  const ts = nowISO();
  const insertCustomer = db.prepare(
    `INSERT INTO customers (name, email, phone, notes, is_sample, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, ?, ?)`
  );
  const insertBoat = db.prepare(
    `INSERT INTO boats (customer_id, name, type, location, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const insertWO = db.prepare(
    `INSERT INTO work_orders
      (wo_number, customer_id, boat_id, title, scope, status_id, date_created, scheduled_date, due_date, tax_rate, notes, location, is_sample, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
  );
  const insertItem = db.prepare(
    `INSERT INTO line_items (work_order_id, catalog_item_id, part_number, description, quantity, unit_price, state, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertLabor = db.prepare(
    `INSERT INTO labor_entries (work_order_id, date, hours, hourly_rate, notes, started_at, ended_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  const wendy = insertCustomer.run(
    "Wendy Lea",
    "wendy.lea@example.com",
    "(207) 555-0148",
    "Prefers text updates. Gate code 4412 at the marina office.",
    ts,
    ts
  );
  const wendyBoat = insertBoat.run(
    Number(wendy.lastInsertRowid),
    "Leeway",
    "Catalina 36",
    "Camden Harbor, Slip B-12",
    "Starboard davits. Tender is a 9 ft RIB.",
    ts,
    ts
  );

  const mark = insertCustomer.run(
    "Mark Ellison",
    "mark.ellison@example.com",
    "(207) 555-0193",
    "Boat is on the hard for winter. Call before arriving at the yard.",
    ts,
    ts
  );
  const markBoat = insertBoat.run(
    Number(mark.lastInsertRowid),
    "Northstar",
    "Tartan 37",
    "Rockland Town Landing, Yard row C",
    "Mast is stepped. Combination lock on the companionway is 2580.",
    ts,
    ts
  );

  const anne = insertCustomer.run(
    "Anne Calder",
    "anne.calder@example.com",
    "(207) 555-0176",
    "Club racing skipper. Wants photos of sail repairs before pickup.",
    ts,
    ts
  );
  const anneBoat = insertBoat.run(
    Number(anne.lastInsertRowid),
    "Quickstep",
    "J/105",
    "Harborview Yacht Club, Mooring 18",
    "Launch from the club dock. Main is currently bagged in the sail loft.",
    ts,
    ts
  );

  const list = db
    .prepare(
      `INSERT INTO price_lists (distributor, original_filename, stored_filename, sheet_names, item_count, is_sample, uploaded_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
    )
    .run("Ronstan", "ronstan-series-50-sample.xlsx", null, "Series 50", 4, ts, ts);
  const listId = Number(list.lastInsertRowid);
  const insertCatalog = db.prepare(
    `INSERT INTO catalog_items
      (price_list_id, part_number, description, brand, category, unit, cost, list_price, markup_percent, sell_price, sheet_name, extra_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const catalogRows = [
    ["RF50171", "Series 50 Orbit Block, single inline lead", "Ronstan", "Blocks", "EA", 86.4, 132.0, 35, 132.0],
    ["RF50174", "Series 50 Orbit Block, single becket", "Ronstan", "Blocks", "EA", 98.1, 149.5, 35, 149.5],
    ["RF50000", "Series 50 Orbit Block, single", "Ronstan", "Blocks", "EA", 72.25, 109.95, 35, 109.95],
    ["RF54100", "Series 50 fiddle block with cam", "Ronstan", "Blocks", "EA", 164.0, 248.0, 35, 248.0],
  ];
  const catalogIds: number[] = [];
  for (const row of catalogRows) {
    const result = insertCatalog.run(listId, ...row, "Series 50", null);
    catalogIds.push(Number(result.lastInsertRowid));
  }

  const wo1 = insertWO.run(
    "WO-1001",
    Number(wendy.lastInsertRowid),
    Number(wendyBoat.lastInsertRowid),
    "Davit arm inline lead block installation",
    "Install inline lead blocks on the davit arms so the tender falls lead cleanly to the cockpit winches. Inspect existing padeyes, through-bolt new Ronstan Series 50 blocks, and fair the falls.",
    statusId(db, "estimate-sent"),
    "2026-12-16",
    "2026-12-28",
    "2026-12-30",
    0,
    "Estimate sent 12/17. Waiting to hear back on the davit hardware package.",
    "Camden Harbor, Slip B-12",
    ts,
    ts
  );
  insertItem.run(
    Number(wo1.lastInsertRowid),
    catalogIds[0],
    "RF50171",
    "Ronstan Series 50 Orbit Block, single inline lead",
    2,
    132.0,
    "to_be_used",
    1
  );
  insertItem.run(
    Number(wo1.lastInsertRowid),
    null,
    "HW-316-38",
    "316 SS 3/8 in through-bolt kit with nylocks and backing plates",
    2,
    18.5,
    "to_be_used",
    2
  );

  const wo2 = insertWO.run(
    "WO-1002",
    Number(mark.lastInsertRowid),
    Number(markBoat.lastInsertRowid),
    "Standing rigging inspection and turnbuckle service",
    "Inspect forestay, backstay, and cap shrouds. Clean and lubricate turnbuckles, check cotter pins and toggles, and photograph any cracked swages or broken strands.",
    statusId(db, "open"),
    "2026-12-12",
    "2026-12-23",
    "2026-12-24",
    0,
    "Yard access confirmed. Bring mast steps and a camera.",
    "Rockland Town Landing, Yard row C",
    ts,
    ts
  );
  insertItem.run(
    Number(wo2.lastInsertRowid),
    null,
    "CS-316-332",
    "3/32 in 1x19 316 SS cotter pin assortment",
    1,
    14.0,
    "used",
    1
  );
  insertItem.run(
    Number(wo2.lastInsertRowid),
    null,
    "LAN-RIG-OIL",
    "Lanocote / rigging lubricant",
    1,
    22.0,
    "used",
    2
  );
  insertLabor.run(
    Number(wo2.lastInsertRowid),
    "2026-12-23",
    2.5,
    95,
    "Unstepped inspection photos and turnbuckle cleaning on the hard.",
    null,
    null
  );

  const wo3 = insertWO.run(
    "WO-1003",
    Number(anne.lastInsertRowid),
    Number(anneBoat.lastInsertRowid),
    "Mainsail leech repair and UV cover restitch",
    "Repair leech flutter damage on the J/105 mainsail, restitch the UV cover at the clew, and replace two failed batten pocket end caps.",
    statusId(db, "estimate-sent"),
    "2026-12-18",
    "2027-01-06",
    "2027-01-08",
    0,
    "Estimate emailed 12/19. Sail is in the loft.",
    "Harborview Yacht Club, Mooring 18",
    ts,
    ts
  );
  insertItem.run(
    Number(wo3.lastInsertRowid),
    null,
    "SAIL-THREAD-V92",
    "V-92 UV polyester sail thread, white",
    1,
    16.75,
    "to_be_used",
    1
  );
  insertItem.run(
    Number(wo3.lastInsertRowid),
    null,
    "SUNBRELLA-CAP",
    "Batten pocket end cap kit",
    2,
    9.5,
    "to_be_used",
    2
  );
  insertLabor.run(
    Number(wo3.lastInsertRowid),
    "2026-12-18",
    1.0,
    95,
    "Sail inspection and photo documentation in the loft.",
    null,
    null
  );

  db.prepare(`UPDATE counters SET value = 1003 WHERE name = 'work_order'`).run();
}
