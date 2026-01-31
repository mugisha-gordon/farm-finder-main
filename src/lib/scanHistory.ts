export interface StoredScanResult {
  plant_name: string;
  scientific_name: string;
  family?: string;
  confidence: number;
  identifying_features?: string;
  native_region?: string;
  health_status: string;
  diagnosis: string;
  care_summary?: string;
  recommendations: string[];
  wikipedia_url?: string | null;
  common_uses?: string | null;
  interesting_facts?: string | null;
}

export interface StoredPlantScan {
  id: string;
  created_at: string;
  image_base64?: string | null;
  result: StoredScanResult;
}

const STORAGE_KEY = "farmwise.plant_scans.v1";
const MAX_IMAGE_CHARS = 800_000;
export const SCAN_HISTORY_UPDATED_EVENT = "farmwise:scan-history-updated";

function emitScanHistoryUpdated() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(SCAN_HISTORY_UPDATED_EVENT));
}

function safeParseJSON<T>(value: string | null): T | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

function getUUID(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function listPlantScans(): StoredPlantScan[] {
  const parsed = safeParseJSON<StoredPlantScan[]>(localStorage.getItem(STORAGE_KEY));
  if (!parsed) return [];
  return parsed
    .filter((s) => s && typeof s.id === "string" && typeof s.created_at === "string" && !!s.result)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

export function addPlantScan(input: {
  image_base64?: string | null;
  result: StoredScanResult;
}): StoredPlantScan {
  const next: StoredPlantScan = {
    id: getUUID(),
    created_at: new Date().toISOString(),
    image_base64:
      input.image_base64 && input.image_base64.length <= MAX_IMAGE_CHARS ? input.image_base64 : null,
    result: input.result,
  };

  const scans = listPlantScans();
  const updated = [next, ...scans];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  emitScanHistoryUpdated();
  return next;
}

export function deletePlantScan(id: string) {
  const scans = listPlantScans();
  const updated = scans.filter((s) => s.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  emitScanHistoryUpdated();
}

export function clearPlantScans() {
  localStorage.removeItem(STORAGE_KEY);
  emitScanHistoryUpdated();
}
