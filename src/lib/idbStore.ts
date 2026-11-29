import { openDB, type DBSchema, type IDBPDatabase } from "idb";

export interface StoredClaimRecord {
  caseId: string;
  title: string;
  savedAtISO: string;
  evidenceSha256: string;
  thumbnailDataUrl?: string;
  disputedOvercutPKR: number;
  policyEntitlementPKR: number;
  surveyorOfferPKR: number;
  approvalStatus: "PENDING_REVIEW" | "USER_APPROVED";
  payloadJson: string;
}

interface ClaimHaqDB extends DBSchema {
  claims: {
    key: string;
    value: StoredClaimRecord;
    indexes: { "by-savedAt": string };
  };
}

const DB_NAME = "claimhaq-local-vault";
const DB_VERSION = 1;
const MAX_THUMBNAIL_BYTES = 120_000;

let dbPromise: Promise<IDBPDatabase<ClaimHaqDB>> | null = null;

function getDb(): Promise<IDBPDatabase<ClaimHaqDB>> {
  if (!dbPromise) {
    dbPromise = openDB<ClaimHaqDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("claims")) {
          const store = db.createObjectStore("claims", { keyPath: "caseId" });
          store.createIndex("by-savedAt", "savedAtISO");
        }
      },
    });
  }
  return dbPromise;
}

function sanitizeRecord(record: StoredClaimRecord): StoredClaimRecord {
  const thumb =
    record.thumbnailDataUrl &&
    record.thumbnailDataUrl.length <= MAX_THUMBNAIL_BYTES
      ? record.thumbnailDataUrl
      : undefined;
  return {
    ...record,
    savedAtISO: new Date(record.savedAtISO).toISOString(),
    thumbnailDataUrl: thumb,
  };
}

export async function saveClaimRecord(
  record: StoredClaimRecord
): Promise<void> {
  const db = await getDb();
  await db.put("claims", sanitizeRecord(record));
}

export async function listClaimRecords(): Promise<StoredClaimRecord[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex("claims", "by-savedAt");
  return all.reverse();
}

export async function deleteClaimRecord(caseId: string): Promise<void> {
  const db = await getDb();
  await db.delete("claims", caseId);
}

export function exportRecordsToJson(records: StoredClaimRecord[]): string {
  const clean = records.map((r) => ({
    ...sanitizeRecord(r),
    thumbnailDataUrl: undefined,
  }));
  return JSON.stringify({ version: 1, exportedAtISO: new Date().toISOString(), records: clean }, null, 2);
}

export function importRecordsFromJson(rawJson: string): StoredClaimRecord[] {
  const parsed = JSON.parse(rawJson) as { records?: unknown[] };
  if (!parsed || !Array.isArray(parsed.records)) {
    throw new Error("Invalid ClaimHaq backup JSON format");
  }
  return parsed.records.map((item) => {
    const rec = item as StoredClaimRecord;
    if (!rec.caseId || !rec.payloadJson) {
      throw new Error("Backup record missing required caseId or payloadJson");
    }
    return sanitizeRecord(rec);
  });
}
