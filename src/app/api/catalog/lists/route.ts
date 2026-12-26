import { json } from "@/lib/api";
import { catalogFacets, listPriceLists } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET() {
  return json({ lists: listPriceLists(), facets: catalogFacets() });
}
