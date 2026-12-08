/** Edge function that reads existing tables and returns the export. No report table. */
export function exportFunctionUrl(supabaseUrl: string): string {
  return `${supabaseUrl.replace(/\/+$/, "")}/functions/v1/ml_functions/read-database/exportDataset`;
}
