export function formatBoatHeadline(name?: string | null, type?: string | null) {
  const boatName = name?.trim() || "";
  const boatType = type?.trim() || "";
  if (boatName && boatType) return `(${boatName}) ${boatType}`;
  if (boatName) return `(${boatName})`;
  if (boatType) return boatType;
  return "";
}

export function formatBoatLocation(location?: string | null) {
  return location?.trim() || "";
}
