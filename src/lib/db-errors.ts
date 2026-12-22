// Detect PostgREST/PostgreSQL "schema not migrated" errors.
//
// FacePay depends on the hardened RPCs, tables and columns added by
// supabase/migrations/20261220_security_hardening_and_collections.sql.
// When the app talks to a Supabase project where that migration has not been
// applied, queries fail with one of these codes/messages. Classifying them
// lets the API return an actionable SETUP_REQUIRED response instead of a
// generic INTERNAL_ERROR.

/** Error codes PostgREST/PostgreSQL use when a schema object is missing. */
export const SCHEMA_NOT_READY_CODES = [
  '42703', // undefined_column
  '42P01', // undefined_table
  '42883', // undefined_function
  'PGRST200', // missing relationship between tables
  'PGRST202', // function not found in schema cache
  'PGRST204', // column not found in schema cache (insert/update)
  'PGRST205', // table not found in schema cache
] as const;

const SCHEMA_NOT_READY_CODE_SET: ReadonlySet<string> = new Set(SCHEMA_NOT_READY_CODES);

const SCHEMA_NOT_READY_PATTERN =
  /could not find the (function|table|column)|schema cache|column\s+[\w."]+\s+does not exist|relation\s+"?[\w.]+"?\s+does not exist|function\s+[\w."]+\([^)]*\)\s+does not exist/i;

function readField(error: unknown, field: 'code' | 'message'): string {
  if (typeof error !== 'object' || error === null) return '';
  const value = (error as Record<string, unknown>)[field];
  return typeof value === 'string' ? value : '';
}

/**
 * True when a Supabase/PostgREST error indicates the database migration has
 * not been applied (missing table, column, relationship or RPC function).
 */
export function isSchemaNotReadyError(error: unknown): boolean {
  if (!error) return false;
  const code = readField(error, 'code');
  if (code && SCHEMA_NOT_READY_CODE_SET.has(code)) return true;
  const message = readField(error, 'message') || (error instanceof Error ? error.message : '');
  return message ? SCHEMA_NOT_READY_PATTERN.test(message) : false;
}
