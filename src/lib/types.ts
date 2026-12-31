export type LineItemState = "to_be_used" | "ordered" | "used";

export type Status = {
  id: number;
  name: string;
  slug: string;
  color: string;
  sort_order: number;
  is_system: number;
  is_active: number;
};

export type Customer = {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  is_sample: number;
  created_at: string;
  updated_at: string;
};

export type YardKind = "boatyard" | "marina";

export type Yard = {
  id: number;
  name: string;
  kind: YardKind | string;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  poc_name: string | null;
  poc_role: string | null;
  poc_phone: string | null;
  poc_email: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type Boat = {
  id: number;
  customer_id: number;
  name: string;
  type: string | null;
  location: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type WorkOrder = {
  id: number;
  wo_number: string;
  customer_id: number;
  boat_id: number | null;
  title: string;
  scope: string | null;
  status_id: number;
  date_created: string;
  scheduled_date: string | null;
  due_date: string | null;
  tax_rate: number | null;
  notes: string | null;
  location: string | null;
  yard_id: number | null;
  latitude: number | null;
  longitude: number | null;
  kind: "work_order" | "estimate" | string;
  source_estimate_id: number | null;
  converted_work_order_id: number | null;
  is_sample: number;
  created_at: string;
  updated_at: string;
};

export type LineItem = {
  id: number;
  work_order_id: number;
  catalog_item_id: number | null;
  part_number: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  state: LineItemState;
  sort_order: number;
};

export type LaborEntry = {
  id: number;
  work_order_id: number;
  date: string;
  hours: number;
  hourly_rate: number;
  notes: string | null;
  started_at: string | null;
  ended_at: string | null;
};

export type StoredFile = {
  id: number;
  customer_id: number | null;
  boat_id: number | null;
  work_order_id: number | null;
  stored_name: string;
  original_name: string;
  mime_type: string | null;
  size: number | null;
  created_at: string;
};

export type PriceList = {
  id: number;
  distributor: string;
  original_filename: string;
  stored_filename: string | null;
  sheet_names: string | null;
  item_count: number;
  uploaded_at: string;
  updated_at: string;
};

export type CatalogItem = {
  id: number;
  price_list_id: number;
  part_number: string | null;
  description: string | null;
  brand: string | null;
  category: string | null;
  unit: string | null;
  cost: number | null;
  list_price: number | null;
  markup_percent: number | null;
  sell_price: number | null;
  sheet_name: string | null;
  extra_json: string | null;
  distributor?: string;
};

export type RecordingStatus = "unassigned" | "assigned" | "archived";

export type Recording = {
  id: number;
  title: string;
  source: string;
  external_id: string | null;
  recorded_at: string | null;
  duration_seconds: number | null;
  audio_filename: string | null;
  audio_mime: string | null;
  audio_url: string | null;
  transcript: string | null;
  summary: string | null;
  action_items: string | null;
  status: RecordingStatus;
  customer_id: number | null;
  work_order_id: number | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type RecordingDetail = Recording & {
  customer_name: string | null;
  boat_name: string | null;
  wo_number: string | null;
  work_order_title: string | null;
  has_audio: boolean;
};

export type RecentCustomer = {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  boat_name: string | null;
  last_active_at: string | null;
};

export type SettingsMap = Record<string, string>;

export type WorkOrderTotals = {
  materialsSubtotal: number;
  laborHours: number;
  laborSubtotal: number;
  taxRate: number;
  taxAmount: number;
  grandTotal: number;
};

export type WorkOrderDetail = WorkOrder & {
  customer: Customer;
  boat: Boat | null;
  yard: Yard | null;
  status: Status;
  line_items: LineItem[];
  labor_entries: LaborEntry[];
  files: StoredFile[];
  totals: WorkOrderTotals;
  source_estimate_number?: string | null;
  converted_work_order_number?: string | null;
};

export type ColumnMapping = {
  part_number: string | null;
  description: string | null;
  brand: string | null;
  category: string | null;
  cost: string | null;
  list_price: string | null;
  unit: string | null;
};

export type SheetPreview = {
  name: string;
  headers: string[];
  sampleRows: Record<string, string>[];
  rowCount: number;
  suggestedMapping: ColumnMapping;
};
