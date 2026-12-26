import { badRequest, json, readJson } from "@/lib/api";
import { importCatalog } from "@/lib/catalog-import";
import type { ColumnMapping } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await readJson<{
    token?: string;
    distributor?: string;
    sheets?: string[];
    mapping?: ColumnMapping;
    priceListId?: number;
  }>(request);
  if (!body.token) return badRequest("Upload token is required");
  if (!body.distributor?.trim()) return badRequest("Distributor name is required");
  if (!body.mapping) return badRequest("Column mapping is required");
  if (!body.mapping.part_number && !body.mapping.description) {
    return badRequest("Map at least a part number or description column");
  }
  try {
    const list = importCatalog({
      token: body.token,
      distributor: body.distributor.trim(),
      sheets: body.sheets || [],
      mapping: body.mapping,
      priceListId: body.priceListId,
    });
    return json(list, 201);
  } catch (error) {
    return badRequest(error instanceof Error ? error.message : "Import failed");
  }
}
