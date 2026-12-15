const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

function loadProjectEnv() {
  const rootEnvPath = path.resolve(__dirname, "../../../../.env");
  const rootEnvLocalPath = path.resolve(__dirname, "../../../../.env.local");
  if (fs.existsSync(rootEnvPath)) {
    dotenv.config({ path: rootEnvPath });
  } else if (fs.existsSync(rootEnvLocalPath)) {
    dotenv.config({ path: rootEnvLocalPath });
  } else {
    dotenv.config();
  }
}

function hasHttpExportConfig(env = process.env) {
  return Boolean(env.ANALYTICS_BASE_URL?.trim() && env.ANALYTICS_EXPORT_KEY?.trim());
}

function shouldUseHttpExport(argv = process.argv, env = process.env) {
  return hasHttpExportConfig(env) && (!env.DATABASE_URL?.trim() || argv.includes("--http"));
}

async function fetchAnalyticsExport({
  dataset,
  format = "json",
  from,
  to,
  appMode,
  cohortCode,
  env = process.env,
}) {
  const baseUrl = (env.ANALYTICS_BASE_URL || "").trim().replace(/\/+$/, "");
  const exportKey = (env.ANALYTICS_EXPORT_KEY || "").trim();
  if (!baseUrl || !exportKey) {
    throw new Error("ANALYTICS_BASE_URL and ANALYTICS_EXPORT_KEY are required for HTTPS export.");
  }

  const url = new URL(`${baseUrl}/api/analytics/export`);
  url.searchParams.set("dataset", dataset);
  url.searchParams.set("format", format);
  if (from) url.searchParams.set("from", from);
  if (to) url.searchParams.set("to", to);
  if (appMode) url.searchParams.set("app_mode", appMode);
  if (cohortCode) url.searchParams.set("cohort_code", cohortCode);

  const response = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${exportKey}` },
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`HTTP ${response.status} from ${url.pathname}: ${body.slice(0, 300)}`);
  }

  return format === "csv" ? response.text() : response.json();
}

module.exports = {
  loadProjectEnv,
  hasHttpExportConfig,
  shouldUseHttpExport,
  fetchAnalyticsExport,
};
