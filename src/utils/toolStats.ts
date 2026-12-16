import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

type Row = Record<string, unknown>
type Db = { drizzle: { execute: (q: unknown) => Promise<{ rows?: Row[] } | Row[]> } }

const run = async (payload: Payload, query: unknown): Promise<Row[]> => {
  const res = await (payload.db as unknown as Db).drizzle.execute(query)
  return Array.isArray(res) ? res : (res.rows ?? [])
}

const n = (v: unknown) => Number(v) || 0

export type ToolStats = {
  totals: { dlAll: number; dlToday: number; dl7: number; dl30: number; installs: number; uniq30: number }
  perTool: { tool: string; dlAll: number; dl30: number; dl7: number; uniq: number; installs: number }[]
  fileTypes: { label: string; n: number }[]
  countries: { label: string; n: number }[]
  devices: { label: string; n: number }[]
  daily: { label: string; n: number }[]
}

// All times are UTC (database time).
export async function getToolStats(payload: Payload): Promise<ToolStats> {
  const [totals, perTool, fileTypes, countries, devices, daily] = await Promise.all([
    run(
      payload,
      sql`SELECT
        count(*) FILTER (WHERE action = 'download')::int AS dl_all,
        count(*) FILTER (WHERE action = 'download' AND created_at >= date_trunc('day', now()))::int AS dl_today,
        count(*) FILTER (WHERE action = 'download' AND created_at >= now() - interval '7 days')::int AS dl_7,
        count(*) FILTER (WHERE action = 'download' AND created_at >= now() - interval '30 days')::int AS dl_30,
        count(*) FILTER (WHERE action = 'install')::int AS installs,
        count(DISTINCT visitor_id) FILTER (WHERE action = 'download' AND created_at >= now() - interval '30 days')::int AS uniq_30
      FROM tool_events`,
    ),
    run(
      payload,
      sql`SELECT tool,
        count(*) FILTER (WHERE action = 'download')::int AS dl_all,
        count(*) FILTER (WHERE action = 'download' AND created_at >= now() - interval '30 days')::int AS dl_30,
        count(*) FILTER (WHERE action = 'download' AND created_at >= now() - interval '7 days')::int AS dl_7,
        count(DISTINCT visitor_id) FILTER (WHERE action = 'download')::int AS uniq,
        count(*) FILTER (WHERE action = 'install')::int AS installs
      FROM tool_events GROUP BY tool ORDER BY dl_30 DESC, dl_all DESC`,
    ),
    run(
      payload,
      sql`SELECT coalesce(file_type, '-') AS label, count(*)::int AS n FROM tool_events
        WHERE action = 'download' AND created_at >= now() - interval '30 days'
        GROUP BY 1 ORDER BY n DESC LIMIT 8`,
    ),
    run(
      payload,
      sql`SELECT coalesce(country, 'Unknown') AS label, count(*)::int AS n FROM tool_events
        WHERE action = 'download' AND created_at >= now() - interval '30 days'
        GROUP BY 1 ORDER BY n DESC LIMIT 8`,
    ),
    run(
      payload,
      sql`SELECT coalesce(device_type::text, 'unknown') AS label, count(*)::int AS n FROM tool_events
        WHERE action = 'download' AND created_at >= now() - interval '30 days'
        GROUP BY 1 ORDER BY n DESC`,
    ),
    run(
      payload,
      sql`SELECT to_char(d, 'DD Mon') AS label, coalesce(t.n, 0)::int AS n
        FROM generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') AS d
        LEFT JOIN (
          SELECT date_trunc('day', created_at) AS day, count(*) AS n FROM tool_events
          WHERE action = 'download' AND created_at >= now() - interval '14 days' GROUP BY 1
        ) t ON t.day = d
        ORDER BY d`,
    ),
  ])

  const t = totals[0] || {}
  return {
    totals: {
      dlAll: n(t.dl_all),
      dlToday: n(t.dl_today),
      dl7: n(t.dl_7),
      dl30: n(t.dl_30),
      installs: n(t.installs),
      uniq30: n(t.uniq_30),
    },
    perTool: perTool.map((r) => ({
      tool: String(r.tool),
      dlAll: n(r.dl_all),
      dl30: n(r.dl_30),
      dl7: n(r.dl_7),
      uniq: n(r.uniq),
      installs: n(r.installs),
    })),
    fileTypes: fileTypes.map((r) => ({ label: String(r.label), n: n(r.n) })),
    countries: countries.map((r) => ({ label: String(r.label), n: n(r.n) })),
    devices: devices.map((r) => ({ label: String(r.label), n: n(r.n) })),
    daily: daily.map((r) => ({ label: String(r.label), n: n(r.n) })),
  }
}