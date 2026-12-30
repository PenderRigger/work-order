import type { Yard } from "./types";

export function yardLocationText(yard: Pick<Yard, "name" | "address">) {
  const address = yard.address?.trim();
  return address ? `${yard.name}, ${address}` : yard.name;
}

export function yardKindLabel(kind: string | null | undefined) {
  return kind === "marina" ? "Marina" : "Boatyard";
}

export function customerAddressPrefill(customerAddress?: string | null, boatLocation?: string | null) {
  return customerAddress?.trim() || boatLocation?.trim() || "";
}
