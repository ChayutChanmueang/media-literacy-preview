#!/usr/bin/env node
/**
 * Command line access to the admin data tools through /api/admin/data (docs/software/17).
 *
 *   node scripts/admin-cli.mjs overview
 *   node scripts/admin-cli.mjs search [--cohort NAME | --no-cohort] [--id PREFIX] [--limit 50] [--offset 0]
 *   node scripts/admin-cli.mjs session SESSION_ID
 *   node scripts/admin-cli.mjs players [--name TEXT]
 *   node scripts/admin-cli.mjs history
 *
 * Changes (nothing is sent without --commit):
 *   node scripts/admin-cli.mjs set-cohort --ids ID[,ID...] (--to NAME | --clear) --reason TEXT [--commit]
 *   node scripts/admin-cli.mjs edit-session SESSION_ID [--age A] [--district D] [--sub-district S] --reason TEXT [--commit]
 *   node scripts/admin-cli.mjs rename-player PLAYER_ID --name NEW --reason TEXT [--commit]
 *   node scripts/admin-cli.mjs undo AUDIT_ID [--commit]
 *
 * Server:  ADMIN_API_URL (e.g. https://ageconnect.camt.cmu.ac.th) or --url
 * Proxy:   ADMIN_API_PROXY or --proxy host:port (SOCKS5, for the CMU VPN proxy)
 * Keys:    created on the website at /admin/api-keys. ADMIN_API_READ_KEY / ADMIN_API_WRITE_KEY from the
 *          environment, otherwise from .secrets/config/.env.admin-cli (or the file named by ADMIN_API_ENV_FILE).
 *          Never passed as arguments and never printed.
 *
 * Output is JSON. Exit code 0 = done, 1 = refused or failed.
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const HINTS = {
  unauthenticated: "the server did not accept the key (wrong, expired or revoked)",
  write_key_required: "this change needs a write key",
  key_owner_not_editor: "the person who made this key may no longer edit data",
  too_many_attempts: "too many wrong keys; wait a minute",
  key_check_unavailable: "the server could not check the key",
  admin_schema_missing: "the database does not have docs/sql/admin-data.sql yet",
};

class Refused extends Error {}
const need = (value, message) => {
  if (value === undefined || value === "") throw new Refused(message);
  return value;
};

function parse(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: Object.fromEntries([
      ...["url", "proxy", "cohort", "id", "limit", "offset", "name", "ids", "to", "reason", "age", "district", "sub-district"].map((k) => [k, { type: "string" }]),
      ...["no-cohort", "clear", "commit", "help"].map((k) => [k, { type: "boolean" }]),
    ]),
  });
  return { options: values, command: positionals[0], target: positionals[1] };
}

/** The request body for a command, and whether it changes data. */
function build({ command, target, options }) {
  const read = (body) => ({ body, write: false });
  const write = (body) => ({ body, write: true });
  const reason = () => need(options.reason, "--reason is required");

  switch (command) {
    case "overview":
    case "history":
      return read({ op: command });
    case "search":
      return read({
        op: "search",
        ...(options["no-cohort"] ? { cohort: null } : options.cohort !== undefined ? { cohort: options.cohort } : {}),
        ...(options.id ? { id_prefix: options.id } : {}),
        ...(options.limit ? { limit: Number(options.limit) } : {}),
        ...(options.offset ? { offset: Number(options.offset) } : {}),
      });
    case "session":
      return read({ op: "session", session_id: need(target, "session id is required") });
    case "players":
      return read({ op: "players", ...(options.name ? { name: options.name } : {}) });
    case "set-cohort": {
      if (!options.clear === !options.to) throw new Refused("use exactly one of --to NAME or --clear");
      const ids = need(options.ids, "--ids is required").split(",").map((s) => s.trim()).filter(Boolean);
      return write({ op: "edit", kind: "set_cohort", ids, reason: reason(), values: { cohort_code: options.clear ? null : options.to } });
    }
    case "edit-session": {
      const values = {};
      if (options.age !== undefined) values.age_range = options.age;
      // An empty string clears the area.
      if (options.district !== undefined) values.selected_district = options.district || null;
      if (options["sub-district"] !== undefined) values.selected_sub_district = options["sub-district"] || null;
      if (Object.keys(values).length === 0) throw new Refused("give at least one of --age, --district, --sub-district");
      return write({ op: "edit", kind: "edit_session", ids: [need(target, "session id is required")], reason: reason(), values });
    }
    case "rename-player":
      return write({
        op: "edit", kind: "rename_player", ids: [need(target, "player id is required")], reason: reason(),
        values: { name: need(options.name, "--name is required") },
      });
    case "undo":
      return write({ op: "undo", audit_id: need(target, "audit id is required (see: history)") });
    default:
      throw new Refused(`unknown command ${command}; run with --help`);
  }
}

function apiKey(write) {
  const file = process.env.ADMIN_API_ENV_FILE || fileURLToPath(new URL("../.secrets/config/.env.admin-cli", import.meta.url));
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  // The last filled line wins, so pasting a new key below an old or empty one works.
  const inFile = (name) => [...text.matchAll(new RegExp(`^${name}=(.*)$`, "gm"))].map((m) => m[1].trim()).filter(Boolean).at(-1);
  const from = (name) => process.env[name]?.trim() || inFile(name) || "";
  // Reads prefer the read key so the write key is only sent when it is needed.
  const found = write ? from("ADMIN_API_WRITE_KEY") : from("ADMIN_API_READ_KEY") || from("ADMIN_API_WRITE_KEY");
  return need(found, `no ${write ? "write" : "read"} key: create one at /admin/api-keys and set ADMIN_API_${write ? "WRITE" : "READ"}_KEY`);
}

/** The key travels in a header, so plain http is only accepted for this machine. */
function endpoint(base) {
  const url = URL.parse(base);
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(url?.hostname);
  if (url?.protocol !== "https:" && !(url?.protocol === "http:" && local)) {
    throw new Refused("the server address must start with https:// (http is accepted only for 127.0.0.1)");
  }
  return `${base.replace(/\/+$/, "")}/api/admin/data`;
}

/** curl, because Node's fetch cannot use the VPN's SOCKS proxy. Key and body go through stdin, never argv. */
function post(url, bearer, body, proxy) {
  const quoted = (value) => JSON.stringify(value);
  const config = [
    `url = ${quoted(url)}`,
    `header = ${quoted(`Authorization: Bearer ${bearer}`)}`,
    `header = "Content-Type: application/json"`,
    `data-binary = ${quoted(JSON.stringify(body))}`,
    ...(proxy ? [`proxy = ${quoted(`socks5h://${proxy}`)}`] : []),
    "silent",
    "show-error",
    "max-time = 60",
    `write-out = "\\n%{http_code}"`,
  ].join("\n");
  return new Promise((resolve, reject) => {
    const child = execFile("curl", ["-K", "-"], { maxBuffer: 20e6 }, (error, stdout, stderr) => {
      if (error) return reject(new Refused(`cannot reach the server: ${stderr.trim() || error.message}`));
      const cut = stdout.lastIndexOf("\n");
      resolve({ status: Number(stdout.slice(cut + 1)), text: stdout.slice(0, cut) });
    });
    child.stdin.end(config);
  });
}

async function main() {
  const parsed = parse(process.argv.slice(2));
  if (parsed.options.help || !parsed.command) {
    console.log(fs.readFileSync(new URL(import.meta.url), "utf8").split("*/")[0].replace(/^#!.*\n\/\*\*\r?\n/, "").replace(/^ \* ?/gm, ""));
    return;
  }
  const { body, write } = build(parsed);
  const base = need(parsed.options.url || process.env.ADMIN_API_URL, "set ADMIN_API_URL or pass --url");
  const url = endpoint(base);

  if (write && !parsed.options.commit) {
    console.log(JSON.stringify({ dry_run: true, server: base, would_send: body, next: "add --commit to apply" }, null, 2));
    return;
  }

  const { status, text } = await post(url, apiKey(write), body, parsed.options.proxy || process.env.ADMIN_API_PROXY);
  let answer;
  try {
    answer = JSON.parse(text);
  } catch {
    throw new Refused(`HTTP ${status}: the server did not answer with JSON`);
  }
  if (status !== 200) {
    throw new Refused(`HTTP ${status}: ${HINTS[answer.error] ?? answer.message ?? answer.error}`);
  }
  console.log(JSON.stringify(answer, null, 2));
  // An edit or undo can answer 200 and still change nothing (conflict, not found, already undone).
  if (write && !["ok", "no_change"].includes(answer.status)) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`error: ${error.message}`);
  process.exitCode = 1;
});
