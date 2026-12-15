const pg = require('pg');
const fs = require('fs');
const path = require('path');
const { loadProjectEnv, shouldUseHttpExport, fetchAnalyticsExport } = require('../lib/http_export_client.cjs');

loadProjectEnv();

function escapeCsvField(field) {
  if (field === null || field === undefined) return '';
  const stringified = typeof field === 'object' ? JSON.stringify(field) : String(field);
  if (stringified.includes(',') || stringified.includes('"') || stringified.includes('\n') || stringified.includes('\r')) {
    return '"' + stringified.replace(/"/g, '""') + '"';
  }
  return stringified;
}

async function exportLogs() {
  const targetFolder = (process.argv[2] && !process.argv[2].startsWith('--')) ? process.argv[2] : 'sep19';
  const baseAnalyticsDir = path.resolve(__dirname, '..', '..', 'reports-by-date');
  const targetDir = path.join(baseAnalyticsDir, targetFolder);
  
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const targetPath = path.join(targetDir, 'action_logs.csv');

  if (shouldUseHttpExport(process.argv)) {
    console.log(`Fetching action_logs via HTTPS (/api/analytics/export) into folder: ${targetDir}...`);
    const csv = await fetchAnalyticsExport({ dataset: 'action_logs', format: 'csv' });
    fs.writeFileSync(targetPath, csv, 'utf-8');
    console.log(`✅ Successfully wrote HTTPS export to ${targetPath}`);
    return;
  }

  const pool = new pg.Pool({ 
    connectionString: process.env.DATABASE_URL 
  });

  console.log(`Fetching action_logs from Supabase into folder: ${targetDir}...`);
  const query = 'SELECT id, session_id, event_name, page_url, payload, created_at FROM action_logs ORDER BY created_at ASC;';
  const res = await pool.query(query);
  console.log(`Fetched ${res.rows.length} rows.`);

  const header = '\uFEFFid,session_id,event_name,page_url,payload,created_at\n';
  const lines = res.rows.map(row => {
    return [
      escapeCsvField(row.id),
      escapeCsvField(row.session_id),
      escapeCsvField(row.event_name),
      escapeCsvField(row.page_url),
      escapeCsvField(row.payload),
      escapeCsvField(row.created_at ? row.created_at.toISOString() : '')
    ].join(',');
  });

  const content = header + lines.join('\n') + '\n';
  fs.writeFileSync(targetPath, content, 'utf-8');
  console.log(`✅ Successfully wrote ${lines.length} lines to ${targetPath}`);
  await pool.end();
}

exportLogs().catch(err => {
  console.error('❌ Export failed:', err);
  process.exit(1);
});
