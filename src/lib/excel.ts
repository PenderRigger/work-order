import ExcelJS from "exceljs";
import { getWorkOrder, exportRows } from "./queries";
import { getSetting } from "./db";
import { lineTotal } from "./format";
import { formatBoatHeadline } from "./boat-display";
import { formatScopeText } from "./scope";
import { isEstimateKind } from "./job-kind";

const NAVY = "0A1B2E";
const GOLD = "C9A227";

function styleHeader(sheet: ExcelJS.Worksheet) {
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${NAVY}` } };
  header.alignment = { vertical: "middle" };
  header.height = 22;
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: sheet.columnCount },
  };
}

function addSheet(
  workbook: ExcelJS.Workbook,
  name: string,
  columns: { header: string; key: string; width: number; money?: boolean }[],
  rows: Record<string, unknown>[]
) {
  const sheet = workbook.addWorksheet(name);
  sheet.columns = columns.map((col) => ({ header: col.header, key: col.key, width: col.width }));
  for (const row of rows) sheet.addRow(row);
  for (const col of columns) {
    if (col.money) sheet.getColumn(col.key).numFmt = '"$"#,##0.00';
  }
  styleHeader(sheet);
  return sheet;
}

export async function buildFullWorkbook() {
  const data = exportRows();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = getSetting("company_name", "Penders Sailing Solutions");
  workbook.created = new Date();

  const woRows = data.workOrders.map((row) => {
    const detail = getWorkOrder(Number(row.id));
    return {
      wo_number: row.wo_number,
      date_created: row.date_created,
      scheduled_date: row.scheduled_date,
      due_date: row.due_date,
      status: row.status,
      customer: row.customer,
      boat_name: row.boat_name,
      boat_type: row.boat_type,
      location: row.location,
      title: row.title,
      scope: row.scope,
      materials: detail?.totals.materialsSubtotal ?? 0,
      labor_hours: detail?.totals.laborHours ?? 0,
      labor: detail?.totals.laborSubtotal ?? 0,
      grand_total: detail?.totals.grandTotal ?? 0,
    };
  });

  addSheet(
    workbook,
    "Work Orders",
    [
      { header: "WO #", key: "wo_number", width: 12 },
      { header: "Date", key: "date_created", width: 14 },
      { header: "Scheduled Date", key: "scheduled_date", width: 16 },
      { header: "Due Date", key: "due_date", width: 14 },
      { header: "Status", key: "status", width: 16 },
      { header: "Customer", key: "customer", width: 22 },
      { header: "Boat Name", key: "boat_name", width: 16 },
      { header: "Boat Type", key: "boat_type", width: 16 },
      { header: "Location", key: "location", width: 28 },
      { header: "Title", key: "title", width: 36 },
      { header: "Scope", key: "scope", width: 48 },
      { header: "Materials $", key: "materials", width: 14, money: true },
      { header: "Labor Hrs", key: "labor_hours", width: 12 },
      { header: "Labor $", key: "labor", width: 12, money: true },
      { header: "Grand Total", key: "grand_total", width: 14, money: true },
    ],
    woRows
  );

  addSheet(
    workbook,
    "Customers & Boats",
    [
      { header: "Customer", key: "customer", width: 22 },
      { header: "Email", key: "email", width: 28 },
      { header: "Phone", key: "phone", width: 16 },
      { header: "Customer Notes", key: "customer_notes", width: 36 },
      { header: "Boat Name", key: "boat_name", width: 16 },
      { header: "Boat Type", key: "boat_type", width: 16 },
      { header: "Boat Location", key: "boat_location", width: 28 },
      { header: "Boat Notes", key: "boat_notes", width: 32 },
    ],
    data.customers as Record<string, unknown>[]
  );

  addSheet(
    workbook,
    "Line Items",
    [
      { header: "WO #", key: "wo_number", width: 12 },
      { header: "Part #", key: "part_number", width: 16 },
      { header: "Description", key: "description", width: 42 },
      { header: "Qty", key: "quantity", width: 8 },
      { header: "Unit Price", key: "unit_price", width: 12, money: true },
      { header: "Line Total", key: "line_total", width: 12, money: true },
      { header: "State", key: "state", width: 14 },
    ],
    data.lineItems as Record<string, unknown>[]
  );

  addSheet(
    workbook,
    "Labor Log",
    [
      { header: "WO #", key: "wo_number", width: 12 },
      { header: "Date", key: "date", width: 14 },
      { header: "Hours", key: "hours", width: 10 },
      { header: "Hourly Rate", key: "hourly_rate", width: 12, money: true },
      { header: "Labor $", key: "labor_total", width: 12, money: true },
      { header: "Work Performed", key: "notes", width: 48 },
    ],
    data.labor as Record<string, unknown>[]
  );

  addSheet(
    workbook,
    "Parts Catalog",
    [
      { header: "Distributor", key: "distributor", width: 18 },
      { header: "Part #", key: "part_number", width: 16 },
      { header: "Description", key: "description", width: 42 },
      { header: "Brand", key: "brand", width: 16 },
      { header: "Category", key: "category", width: 16 },
      { header: "Unit", key: "unit", width: 10 },
      { header: "Cost", key: "cost", width: 12, money: true },
      { header: "List Price", key: "list_price", width: 12, money: true },
      { header: "Markup %", key: "markup_percent", width: 12 },
      { header: "Sell Price", key: "sell_price", width: 12, money: true },
      { header: "Sheet", key: "sheet_name", width: 16 },
    ],
    data.catalog as Record<string, unknown>[]
  );

  const cover = workbook.addWorksheet("Cover", { properties: { tabColor: { argb: `FF${GOLD}` } } });
  cover.getCell("A1").value = getSetting("company_name", "Penders Sailing Solutions");
  cover.getCell("A1").font = { bold: true, size: 18, color: { argb: `FF${NAVY}` } };
  cover.getCell("A2").value = "Work order export";
  cover.getCell("A3").value = new Date().toISOString();

  return workbook;
}

export async function buildCatalogWorkbook() {
  const data = exportRows();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = getSetting("company_name", "Penders Sailing Solutions");
  addSheet(
    workbook,
    "Parts Catalog",
    [
      { header: "Distributor", key: "distributor", width: 18 },
      { header: "Part #", key: "part_number", width: 16 },
      { header: "Description", key: "description", width: 42 },
      { header: "Brand", key: "brand", width: 16 },
      { header: "Category", key: "category", width: 16 },
      { header: "Unit", key: "unit", width: 10 },
      { header: "Cost", key: "cost", width: 12, money: true },
      { header: "List Price", key: "list_price", width: 12, money: true },
      { header: "Markup %", key: "markup_percent", width: 12 },
      { header: "Sell Price", key: "sell_price", width: 12, money: true },
      { header: "Sheet", key: "sheet_name", width: 16 },
    ],
    data.catalog as Record<string, unknown>[]
  );
  return workbook;
}

export async function buildWorkOrderWorkbook(id: number) {
  const job = getWorkOrder(id);
  if (!job) return null;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = getSetting("company_name", "Penders Sailing Solutions");
  const sheet = workbook.addWorksheet(job.wo_number);
  sheet.columns = [
    { header: "Field", key: "field", width: 22 },
    { header: "Value", key: "value", width: 60 },
  ];
  const estimate = isEstimateKind(job.kind);
  const rows = [
    [estimate ? "Estimate" : "Work Order", job.wo_number],
    ["Title", job.title],
    ...(estimate ? [] : [["Status", job.status.name]]),
    ["Date Created", job.date_created],
    ["Scheduled", job.scheduled_date || ""],
    ["Due", job.due_date || ""],
    ["Customer", job.customer.name],
    ["Email", job.customer.email || ""],
    ["Phone", job.customer.phone || ""],
    ["Boat", formatBoatHeadline(job.boat?.name, job.boat?.type)],
    ["Location", job.location || job.boat?.location || ""],
    ["Scope", formatScopeText(job.scope)],
    ["Materials", job.totals.materialsSubtotal],
    ["Labor Hours", job.totals.laborHours],
    ["Labor", job.totals.laborSubtotal],
    [`Tax (${job.totals.taxRate}% on materials)`, job.totals.taxAmount],
    ["Grand Total", job.totals.grandTotal],
  ];
  rows.forEach((row) => sheet.addRow({ field: row[0], value: row[1] }));
  styleHeader(sheet);

  addSheet(
    workbook,
    "Line Items",
    estimate
      ? [
          { header: "Description", key: "description", width: 42 },
          { header: "Qty", key: "quantity", width: 8 },
          { header: "Unit Price", key: "unit_price", width: 12, money: true },
          { header: "Line Total", key: "line_total", width: 12, money: true },
        ]
      : [
          { header: "Part #", key: "part_number", width: 16 },
          { header: "Description", key: "description", width: 42 },
          { header: "Qty", key: "quantity", width: 8 },
          { header: "Unit Price", key: "unit_price", width: 12, money: true },
          { header: "Line Total", key: "line_total", width: 12, money: true },
          { header: "State", key: "state", width: 14 },
        ],
    job.line_items.map((item) => ({
      ...item,
      line_total: lineTotal(item.quantity, item.unit_price),
    }))
  );
  addSheet(
    workbook,
    "Labor Log",
    estimate
      ? [
          { header: "Hours", key: "hours", width: 10 },
          { header: "Hourly Rate", key: "hourly_rate", width: 12, money: true },
          { header: "Work to be performed", key: "notes", width: 48 },
        ]
      : [
          { header: "Date", key: "date", width: 14 },
          { header: "Hours", key: "hours", width: 10 },
          { header: "Hourly Rate", key: "hourly_rate", width: 12, money: true },
          { header: "Work performed", key: "notes", width: 48 },
        ],
    job.labor_entries as unknown as Record<string, unknown>[]
  );
  return workbook;
}

export async function workbookBuffer(workbook: ExcelJS.Workbook) {
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
