/**
 * Reads an export folder (manifest.json + one .ndjson per table, written by
 * `scripts/db/cloud-to-camt.cjs export`) in the browser and cuts it into upload-sized chunks.
 */

export interface Manifest {
  source?: string;
  exclude_cohort?: string;
  tables: Record<string, { rows: number; columns: string[] }>;
  seed: Record<string, { rows: Record<string, unknown>[] }>;
}

export interface Chunk {
  table: string;
  seq: number;
  rows: Record<string, unknown>[];
}

/** Small enough for a reverse proxy with the common 1 MB body limit. */
export const MAX_CHUNK_BYTES = 400_000;
const MAX_CHUNK_ROWS = 2000;

export function parseManifest(content: string): Manifest {
  const value = JSON.parse(content) as Partial<Manifest>;
  if (!value || typeof value.tables !== "object" || typeof value.seed !== "object") {
    throw new Error("manifest.json ไม่ใช่ไฟล์ของ export นี้");
  }
  return value as Manifest;
}

export function chunkTable(table: string, ndjson: string): Chunk[] {
  const encoder = new TextEncoder();
  const chunks: Chunk[] = [];
  let rows: Record<string, unknown>[] = [];
  let bytes = 0;
  const flush = () => {
    if (rows.length === 0) return;
    chunks.push({ table, seq: chunks.length, rows });
    rows = [];
    bytes = 0;
  };
  for (const line of ndjson.split("\n")) {
    if (!line.trim()) continue;
    const size = encoder.encode(line).length + 1;
    if (bytes + size > MAX_CHUNK_BYTES || rows.length >= MAX_CHUNK_ROWS) flush();
    rows.push(JSON.parse(line));
    bytes += size;
  }
  flush();
  return chunks;
}

/** Fails before anything is uploaded when a file is missing or its row count is wrong. */
export function buildChunks(manifest: Manifest, files: Map<string, string>): Chunk[] {
  const all: Chunk[] = [];
  for (const [table, info] of Object.entries(manifest.tables)) {
    const content = files.get(`${table}.ndjson`);
    if (content === undefined && info.rows > 0) throw new Error(`ขาดไฟล์ ${table}.ndjson`);
    const chunks = chunkTable(table, content ?? "");
    const rows = chunks.reduce((sum, c) => sum + c.rows.length, 0);
    if (rows !== info.rows) throw new Error(`${table}.ndjson มี ${rows} แถว แต่ manifest ระบุ ${info.rows}`);
    all.push(...chunks);
  }
  return all;
}
