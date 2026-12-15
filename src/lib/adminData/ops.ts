import { z } from "zod";

/**
 * Every operation of /api/admin/data (docs/software/16): which SQL function it calls, who may call it
 * (`write` for signed-in staff, `api` for API keys, docs/software/17), and what it accepts. The SQL functions live in docs/sql/admin-data.sql.
 */

const uuid = z.string().uuid();
const text = (max: number) => z.string().trim().min(1).max(max);
const reason = text(200);
/** How long a new API key may live, in days. The database enforces the same limits. */
export const KEY_MAX_DAYS = { read: 90, write: 30 } as const;

const editSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("set_cohort"),
    ids: z.array(uuid).min(1).max(1000),
    reason,
    values: z.object({ cohort_code: text(64).nullable() }).strict(),
  }),
  z.object({
    kind: z.literal("edit_session"),
    ids: z.array(uuid).length(1),
    reason,
    values: z
      .object({
        age_range: text(20),
        selected_district: text(100).nullable(),
        selected_sub_district: text(100).nullable(),
      })
      .partial()
      .strict()
      .refine((v) => Object.keys(v).length > 0, "nothing to change"),
  }),
  z.object({
    kind: z.literal("rename_player"),
    ids: z.array(uuid).length(1),
    reason,
    values: z.object({ name: text(30) }).strict(),
  }),
]);

export const ADMIN_OPS = {
  overview: { rpc: "admin_overview", write: false, api: "read", input: z.object({}) },
  search: {
    rpc: "admin_search_sessions",
    write: false,
    api: "read",
    input: z.object({
      id_prefix: z.string().trim().regex(/^[0-9a-fA-F-]{0,36}$/).optional(),
      cohort: z.string().max(64).nullable().optional(),
      from: z.string().datetime({ offset: true }).optional(),
      to: z.string().datetime({ offset: true }).optional(),
      limit: z.number().int().min(1).max(500).default(50),
      offset: z.number().int().min(0).default(0),
    }),
  },
  session: { rpc: "admin_get_session", write: false, api: "read", input: z.object({ session_id: uuid }) },
  players: { rpc: "admin_list_players", write: false, api: "read", input: z.object({ name: z.string().max(30).optional() }) },
  history: { rpc: "admin_history", write: false, api: "read", input: z.object({}) },
  edit: { rpc: "admin_apply_edit", write: true, api: "write", input: editSchema },
  undo: { rpc: "admin_undo_edit", write: true, api: "write", input: z.object({ audit_id: uuid }) },
  import_stage: {
    rpc: "admin_import_stage",
    write: true,
    api: false,
    input: z.object({
      import_id: uuid,
      table: text(63),
      seq: z.number().int().min(0),
      rows: z.array(z.record(z.unknown())).min(1).max(2000),
    }),
  },
  import_run: {
    rpc: "admin_import_run",
    write: true,
    api: false,
    input: z.object({
      import_id: uuid,
      commit: z.boolean(),
      reason: z.string().max(200).default(""),
      manifest: z.object({
        source: z.string().optional(),
        exclude_cohort: z.string().optional(),
        tables: z.record(z.object({ rows: z.number().int().min(0), columns: z.array(z.string()) })),
        seed: z.record(z.object({ rows: z.array(z.record(z.unknown())) })),
      }),
    }),
  },
  import_discard: { rpc: "admin_import_discard", write: true, api: false, input: z.object({ import_id: uuid }) },
  // API keys are managed from a signed-in browser only: a stolen key must not be able to make another.
  key_list: { rpc: "admin_api_key_list", write: true, api: false, input: z.object({}) },
  key_create: {
    rpc: "admin_api_key_create",
    write: true,
    api: false,
    input: z
      .object({
        // The name is part of the author shown in the history, so no brackets or @.
        name: z.string().trim().regex(/^[\p{L}\p{M}\p{N} ._-]{1,40}$/u),
        scope: z.enum(["read", "write"]),
        days: z.number().int().min(1),
      })
      .refine((v) => v.days <= KEY_MAX_DAYS[v.scope], "key lives too long"),
  },
  key_revoke: { rpc: "admin_api_key_revoke", write: true, api: false, input: z.object({ id: uuid }) },
} as const;

export type AdminOp = keyof typeof ADMIN_OPS;

export function isAdminOp(value: unknown): value is AdminOp {
  return typeof value === "string" && Object.hasOwn(ADMIN_OPS, value);
}

/**
 * Who may change data. Reading needs any staff account; writing needs the account's email in
 * ADMIN_EDITOR_EMAILS (comma separated). Unset means nobody can write.
 */
export function canEdit(email: string | null, allowList = process.env.ADMIN_EDITOR_EMAILS ?? ""): boolean {
  if (!email) return false;
  const wanted = email.trim().toLowerCase();
  return allowList.split(",").some((entry) => entry.trim().toLowerCase() === wanted);
}
