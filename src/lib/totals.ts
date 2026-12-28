import type { LaborEntry, LineItem, WorkOrderTotals } from "./types";
import { lineTotal, roundHours, roundMoney } from "./format";

export function calculateTotals(
  lineItems: LineItem[],
  laborEntries: LaborEntry[],
  taxRate: number
): WorkOrderTotals {
  const materialsSubtotal = roundMoney(
    lineItems.reduce((sum, item) => sum + lineTotal(item.quantity, item.unit_price), 0)
  );
  const laborHours = roundHours(laborEntries.reduce((sum, entry) => sum + Number(entry.hours || 0), 0));
  const laborSubtotal = roundMoney(
    laborEntries.reduce((sum, entry) => sum + Number(entry.hours || 0) * Number(entry.hourly_rate || 0), 0)
  );
  // Sales tax applies to sold goods (materials/parts) only. Labor is not taxed.
  const taxable = materialsSubtotal;
  const rate = Number(taxRate || 0);
  const taxAmount = roundMoney(taxable * (rate / 100));
  return {
    materialsSubtotal,
    laborHours,
    laborSubtotal,
    taxRate: rate,
    taxAmount,
    grandTotal: roundMoney(materialsSubtotal + laborSubtotal + taxAmount),
  };
}
