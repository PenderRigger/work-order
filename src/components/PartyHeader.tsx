import { formatBoatHeadline, formatBoatLocation } from "@/lib/boat-display";

export function PartyHeader({
  customerName,
  customerPhone,
  customerEmail,
  boatName,
  boatType,
  boatLocation,
}: {
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  boatName?: string | null;
  boatType?: string | null;
  boatLocation?: string | null;
}) {
  const boatLine = formatBoatHeadline(boatName, boatType);
  const location = formatBoatLocation(boatLocation);
  return (
    <div className="party-header">
      <div className="party-line">
        <strong>Customer</strong>
        <span>{customerName}</span>
      </div>
      {customerPhone ? <div className="party-sub">{customerPhone}</div> : null}
      {customerEmail ? <div className="party-sub">{customerEmail}</div> : null}
      <div className="party-line" style={{ marginTop: 10 }}>
        <strong>Boat</strong>
        <span>{boatLine || "—"}</span>
      </div>
      {location ? <div className="party-sub">{location}</div> : null}
    </div>
  );
}
