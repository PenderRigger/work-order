import { json } from "@/lib/api";
import { catalogFacets, searchCatalog } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  return json({
    items: searchCatalog({
      q: searchParams.get("q") || "",
      distributor: searchParams.get("distributor") || undefined,
      brand: searchParams.get("brand") || undefined,
      priceListId: searchParams.get("priceListId") ? Number(searchParams.get("priceListId")) : undefined,
    }),
    facets: catalogFacets(),
  });
}
