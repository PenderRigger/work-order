"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SearchableCombobox } from "@/components/SearchableCombobox";
import { api } from "@/lib/client";
import { money } from "@/lib/format";
import type { CatalogItem, ColumnMapping, PriceList, SheetPreview } from "@/lib/types";

const EMPTY_MAPPING: ColumnMapping = {
  part_number: null,
  description: null,
  brand: null,
  category: null,
  cost: null,
  list_price: null,
  unit: null,
};

const FIELD_LABELS: { key: keyof ColumnMapping; label: string }[] = [
  { key: "part_number", label: "Part Number / SKU" },
  { key: "description", label: "Description / Item Name" },
  { key: "brand", label: "Brand" },
  { key: "category", label: "Category" },
  { key: "cost", label: "Cost / Distributor Price" },
  { key: "list_price", label: "Retail / List Price" },
  { key: "unit", label: "Unit" },
];

export default function CatalogPage() {
  const [lists, setLists] = useState<PriceList[]>([]);
  const [listsLoaded, setListsLoaded] = useState(false);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [facets, setFacets] = useState<{ distributors: string[]; brands: string[] }>({ distributors: [], brands: [] });
  const [q, setQ] = useState("");
  const [distributor, setDistributor] = useState("");
  const [brand, setBrand] = useState("");
  const [preview, setPreview] = useState<{ token: string; originalName: string; sheets: SheetPreview[] } | null>(null);
  const [distributorName, setDistributorName] = useState("Fisheries Supply");
  const [selectedSheets, setSelectedSheets] = useState<string[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>(EMPTY_MAPPING);
  const [reimportId, setReimportId] = useState<number | undefined>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const previewRequestId = useRef(0);
  const workbookInputRef = useRef<HTMLInputElement>(null);

  const activeSheet = useMemo(
    () => preview?.sheets.find((sheet) => selectedSheets.includes(sheet.name)) || preview?.sheets[0],
    [preview, selectedSheets]
  );

  async function loadItems() {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (distributor) params.set("distributor", distributor);
    if (brand) params.set("brand", brand);
    const data = await api<{ items: CatalogItem[]; facets: { distributors: string[]; brands: string[] } }>(`/api/catalog/items?${params}`);
    setItems(data.items);
    setFacets(data.facets);
    const listData = await api<{ lists: PriceList[] }>("/api/catalog/lists");
    setLists(listData.lists);
    setListsLoaded(true);
  }

  useEffect(() => {
    loadItems().catch((err) => setError(err.message));
  }, []);

  async function previewFile(nextFile: File, priceListId?: number) {
    const requestId = ++previewRequestId.current;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", nextFile);
      const data = await api<{ token: string; originalName: string; sheets: SheetPreview[] }>("/api/catalog/preview", {
        method: "POST",
        body: form,
      });
      if (requestId !== previewRequestId.current) return;
      setPreview(data);
      setSelectedSheets(data.sheets.filter((sheet) => sheet.rowCount > 0).map((sheet) => sheet.name));
      setMapping(data.sheets[0]?.suggestedMapping || EMPTY_MAPPING);
      setReimportId(priceListId);
    } catch (err) {
      if (requestId !== previewRequestId.current) return;
      setError(err instanceof Error ? err.message : "Could not read workbook");
    } finally {
      if (requestId === previewRequestId.current) setBusy(false);
    }
  }

  return (
    <>
      <div className="topbar">
        <div>
          <h2>Parts Catalog</h2>
          <p className="muted">Upload distributor price lists, map columns, and search hardware while writing a work order.</p>
        </div>
        <div className="row">
          <a className="btn ghost" href="/api/catalog/export">Export catalog</a>
          <a className="btn ghost" href="/api/export/xlsx">Export all data</a>
        </div>
      </div>

      {error ? <p style={{ color: "var(--danger)" }}>{error}</p> : null}

      {listsLoaded && !lists.some((list) => /kingfisher/i.test(list.distributor) || /kingfisher/i.test(list.original_filename)) ? (
        <div className="card" style={{ marginBottom: 14, borderLeft: "4px solid #C9A227" }}>
          <h3>Upload your Kingfisher wholesale price list</h3>
          <p className="muted">
            Kingfisher is not in the catalog yet. Upload the Kingfisher wholesale sheet below with distributor set to Kingfisher,
            and map the wholesale price to Cost. Kingfisher has no separate retail list, so its retail (sell) price is set to match
            the same New England Ropes line and size when one is in the catalog. If there is no match, sell price is cost plus the default markup.
          </p>
          <button
            className="btn gold"
            type="button"
            onClick={() => {
              previewRequestId.current += 1;
              setDistributorName("Kingfisher");
              setPreview(null);
              setReimportId(undefined);
              setSelectedSheets([]);
              setMapping(EMPTY_MAPPING);
              setBusy(false);
              if (workbookInputRef.current) workbookInputRef.current.value = "";
              document.getElementById("price-list-upload")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          >
            Upload Kingfisher price list
          </button>
        </div>
      ) : null}


      <div className="catalog-layout">
        <div>
          <div className="card" id="price-list-upload">
            <h3>Upload price list</h3>
            <p className="muted">Supports .xlsx, .xls, and .csv, including multi-sheet workbooks from Fisheries Supply, Rig-Rite, Defender, Harken, Schaefer, and Ronstan.</p>
            <div className="field">
              <label>Distributor / supplier</label>
              <input value={distributorName} onChange={(e) => setDistributorName(e.target.value)} />
            </div>
            <div className="field">
              <label>Workbook</label>
              <input
                ref={workbookInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                onChange={(e) => {
                  const next = e.target.files?.[0] || null;
                  if (next) previewFile(next);
                }}
              />
            </div>
            {busy ? <p>Reading workbook…</p> : null}
            {preview ? (
              <>
                <p><strong>{preview.originalName}</strong></p>
                <div className="field">
                  <label>Sheets to import</label>
                  {preview.sheets.map((sheet) => (
                    <label key={sheet.name} className="row">
                      <input
                        type="checkbox"
                        checked={selectedSheets.includes(sheet.name)}
                        onChange={(e) => {
                          setSelectedSheets((current) =>
                            e.target.checked ? [...current, sheet.name] : current.filter((name) => name !== sheet.name)
                          );
                          if (e.target.checked) setMapping(sheet.suggestedMapping);
                        }}
                      />
                      {sheet.name} ({sheet.rowCount} rows)
                    </label>
                  ))}
                </div>
                <div className="mapping-grid">
                {FIELD_LABELS.map((field) => (
                  <div className="field" key={field.key}>
                    <label>{field.label}</label>
                    <select
                      value={mapping[field.key] || ""}
                      onChange={(e) => setMapping({ ...mapping, [field.key]: e.target.value || null })}
                    >
                      <option value="">Not mapped</option>
                      {(activeSheet?.headers || []).map((header) => (
                        <option key={header} value={header}>{header}</option>
                      ))}
                    </select>
                  </div>
                ))}
                </div>
                {activeSheet ? (
                  <div className="table-wrap">
                    <table className="data">
                      <thead>
                        <tr>{activeSheet.headers.slice(0, 6).map((header) => <th key={header}>{header}</th>)}</tr>
                      </thead>
                      <tbody>
                        {activeSheet.sampleRows.map((row, index) => (
                          <tr key={index}>
                            {activeSheet.headers.slice(0, 6).map((header) => <td key={header}>{row[header]}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
                <button
                  className="btn gold"
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError("");
                    try {
                      await api("/api/catalog/import", {
                        method: "POST",
                        body: JSON.stringify({
                          token: preview.token,
                          distributor: distributorName,
                          sheets: selectedSheets,
                          mapping,
                          priceListId: reimportId,
                        }),
                      });
                      setPreview(null);
                      setReimportId(undefined);
                      await loadItems();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Import failed");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {reimportId ? "Update price list" : "Save price list"}
                </button>
              </>
            ) : null}
          </div>

          <div className="card" style={{ marginTop: 14 }}>
            <h3>Uploaded workbooks</h3>
            {lists.map((list) => (
              <div key={list.id} className="job-card">
                <strong>{list.distributor}</strong>
                <div>{list.original_filename}</div>
                <div className="muted">{list.item_count} items · {list.uploaded_at.slice(0, 10)} · {list.sheet_names}</div>
                <div className="row" style={{ marginTop: 8 }}>
                  <label className="btn ghost small">
                    Re-import
                    <input
                      type="file"
                      hidden
                      accept=".xlsx,.xls,.csv"
                      onChange={(e) => {
                        const next = e.target.files?.[0];
                        if (!next) return;
                        setDistributorName(list.distributor);
                        previewFile(next, list.id);
                      }}
                    />
                  </label>
                  <button
                    className="btn danger small"
                    type="button"
                    onClick={async () => {
                      if (!confirm(`Delete ${list.distributor} price list?`)) return;
                      await api(`/api/catalog/lists/${list.id}`, { method: "DELETE" });
                      await loadItems();
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>


        <div>
          <div className="card">
            <h3>Search catalog</h3>
            <div className="row">
              <input className="search" placeholder="Part number, description, brand, distributor" value={q} onChange={(e) => setQ(e.target.value)} />
              <SearchableCombobox
                ariaLabel="Distributor"
                value={distributor}
                placeholder="All distributors"
                emptyMessage="No distributors match that search."
                className="catalog-filter"
                options={[
                  { value: "", label: "All distributors", pinned: true },
                  ...facets.distributors.map((name) => ({ value: name, label: name })),
                ]}
                onChange={setDistributor}
              />
              <SearchableCombobox
                ariaLabel="Brand"
                value={brand}
                placeholder="All brands"
                emptyMessage="No brands match that search."
                className="catalog-filter"
                options={[
                  { value: "", label: "All brands", pinned: true },
                  ...facets.brands.map((name) => ({ value: name, label: name })),
                ]}
                onChange={setBrand}
              />
              <button className="btn" type="button" onClick={() => loadItems()}>Search</button>
            </div>
            <div className="table-wrap" style={{ marginTop: 12 }}>
              <table className="data">
                <thead>
                  <tr>
                    <th>Part #</th>
                    <th>Description</th>
                    <th>Distributor</th>
                    <th>Cost</th>
                    <th>Markup %</th>
                    <th>Sell</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td>{item.part_number}</td>
                      <td>
                        {item.description}
                        <div className="muted">{item.brand} {item.category ? `· ${item.category}` : ""}</div>
                      </td>
                      <td>{item.distributor}</td>
                      <td>
                        <input
                          type="number"
                          step="0.01"
                          defaultValue={item.cost ?? ""}
                          onBlur={async (e) => {
                            await api(`/api/catalog/items/${item.id}`, { method: "PATCH", body: JSON.stringify({ cost: e.target.value === "" ? null : Number(e.target.value) }) });
                            await loadItems();
                          }}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="0.01"
                          defaultValue={item.markup_percent ?? ""}
                          onBlur={async (e) => {
                            await api(`/api/catalog/items/${item.id}`, { method: "PATCH", body: JSON.stringify({ markup_percent: e.target.value === "" ? null : Number(e.target.value) }) });
                            await loadItems();
                          }}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="0.01"
                          defaultValue={item.sell_price ?? ""}
                          onBlur={async (e) => {
                            await api(`/api/catalog/items/${item.id}`, { method: "PATCH", body: JSON.stringify({ sell_price: e.target.value === "" ? null : Number(e.target.value) }) });
                            await loadItems();
                          }}
                        />
                        <div className="muted">{money(item.sell_price)}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
