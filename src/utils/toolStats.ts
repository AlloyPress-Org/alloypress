import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

type Row = Record<string, unknown>
type Db = { drizzle: { execute: (q: unknown) => Promise<{ rows?: Row[] } | Row[]> } }

const run = async (payload: Payload, query: unknown): Promise<Row[]> => {
  const res = await (payload.db as unknown as Db).drizzle.execute(query)
  return Array.isArray(res) ? res : (res.rows ?? [])
}

const n = (v: unknown) => Number(v) || 0

export type Counted = { label: string; n: number }

export type ToolStats = {
  /** MAIN goal: people who installed the AlloyPress Tools app. `tool` = the page they installed from. */
  installs: {
    all: number
    today: number
    d7: number
    d30: number
    uniq30: number
    perPage: { tool: string; all: number; d30: number; d7: number }[]
    countries: Counted[]
    devices: Counted[]
  }
  /** Secondary: files saved from the tools (.txt, .pdf ...). */
  downloads: {
    all: number
    today: number
    d7: number
    d30: number
    uniq30: number
    perTool: { tool: string; all: number; d30: number; d7: number; uniq: number }[]
    fileTypes: Counted[]
    countries: Counted[]
  }
  daily: { label: string; installs: number; downloads: number }[]
}

// All times are UTC (database time).
export async function getToolStats(payload: Payload): Promise<ToolStats> {
  const [totals, perTool, inCountries, inDevices, dlFileTypes, dlCountries, daily] = await Promise.all([
    run(
      payload,
      sql`SELECT
        count(*) FILTER (WHERE action = 'install')::int AS in_all,
        count(*) FILTER (WHERE action = 'install' AND created_at >= date_trunc('day', now()))::int AS in_today,
        count(*) FILTER (WHERE action = 'install' AND created_at >= now() - interval '7 days')::int AS in_7,
        count(*) FILTER (WHERE action = 'install' AND created_at >= now() - interval '30 days')::int AS in_30,
        count(DISTINCT visitor_id) FILTER (WHERE action = 'install' AND created_at >= now() - interval '30 days')::int AS in_uniq30,
        count(*) FILTER (WHERE action = 'download')::int AS dl_all,
        count(*) FILTER (WHERE action = 'download' AND created_at >= date_trunc('day', now()))::int AS dl_today,
        count(*) FILTER (WHERE action = 'download' AND created_at >= now() - interval '7 days')::int AS dl_7,
        count(*) FILTER (WHERE action = 'download' AND created_at >= now() - interval '30 days')::int AS dl_30,
        count(DISTINCT visitor_id) FILTER (WHERE action = 'download' AND created_at >= now() - interval '30 days')::int AS dl_uniq30
      FROM tool_events`,
    ),
    run(
      payload,
      sql`SELECT tool,
        count(*) FILTER (WHERE action = 'install')::int AS in_all,
        count(*) FILTER (WHERE action = 'install' AND created_at >= now() - interval '30 days')::int AS in_30,
        count(*) FILTER (WHERE action = 'install' AND created_at >= now() - interval '7 days')::int AS in_7,
        count(*) FILTER (WHERE action = 'download')::int AS dl_all,
        count(*) FILTER (WHERE action = 'download' AND created_at >= now() - interval '30 days')::int AS dl_30,
        count(*) FILTER (WHERE action = 'download' AND created_at >= now() - interval '7 days')::int AS dl_7,
        count(DISTINCT visitor_id) FILTER (WHERE action = 'download')::int AS dl_uniq
      FROM tool_events GROUP BY tool`,
    ),
    run(
      payload,
      sql`SELECT coalesce(country, 'Unknown') AS label, count(*)::int AS n FROM tool_events
        WHERE action = 'install' AND created_at >= now() - interval '30 days'
        GROUP BY 1 ORDER BY n DESC LIMIT 8`,
    ),
    run(
      payload,
      sql`SELECT coalesce(device_type::text, 'unknown') AS label, count(*)::int AS n FROM tool_events
        WHERE action = 'install' AND created_at >= now() - interval '30 days'
        GROUP BY 1 ORDER BY n DESC`,
    ),
    run(
      payload,
      sql`SELECT coalesce(file_type, '-') AS label, count(*)::int AS n FROM tool_events
        WHERE action = 'download' AND created_at >= now() - interval '30 days'
        GROUP BY 1 ORDER BY n DESC LIMIT 6`,
    ),
    run(
      payload,
      sql`SELECT coalesce(country, 'Unknown') AS label, count(*)::int AS n FROM tool_events
        WHERE action = 'download' AND created_at >= now() - interval '30 days'
        GROUP BY 1 ORDER BY n DESC LIMIT 5`,
    ),
    run(
      payload,
      sql`SELECT to_char(d, 'DD Mon') AS label, coalesce(t.i, 0)::int AS installs, coalesce(t.dl, 0)::int AS downloads
        FROM generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') AS d
        LEFT JOIN (
          SELECT date_trunc('day', created_at) AS day,
            count(*) FILTER (WHERE action = 'install') AS i,
            count(*) FILTER (WHERE action = 'download') AS dl
          FROM tool_events WHERE created_at >= now() - interval '14 days' GROUP BY 1
        ) t ON t.day = d
        ORDER BY d`,
    ),
  ])

  const t = totals[0] || {}
  const tools = perTool.map((r) => ({
    tool: String(r.tool),
    inAll: n(r.in_all),
    in30: n(r.in_30),
    in7: n(r.in_7),
    dlAll: n(r.dl_all),
    dl30: n(r.dl_30),
    dl7: n(r.dl_7),
    dlUniq: n(r.dl_uniq),
  }))

  return {
    installs: {
      all: n(t.in_all),
      today: n(t.in_today),
      d7: n(t.in_7),
      d30: n(t.in_30),
      uniq30: n(t.in_uniq30),
      perPage: tools
        .filter((x) => x.inAll > 0)
        .sort((a, b) => b.in30 - a.in30 || b.inAll - a.inAll)
        .map((x) => ({ tool: x.tool, all: x.inAll, d30: x.in30, d7: x.in7 })),
      countries: inCountries.map((r) => ({ label: String(r.label), n: n(r.n) })),
      devices: inDevices.map((r) => ({ label: String(r.label), n: n(r.n) })),
    },
    downloads: {
      all: n(t.dl_all),
      today: n(t.dl_today),
      d7: n(t.dl_7),
      d30: n(t.dl_30),
      uniq30: n(t.dl_uniq30),
      perTool: tools
        .filter((x) => x.dlAll > 0)
        .sort((a, b) => b.dl30 - a.dl30 || b.dlAll - a.dlAll)
        .map((x) => ({ tool: x.tool, all: x.dlAll, d30: x.dl30, d7: x.dl7, uniq: x.dlUniq })),
      fileTypes: dlFileTypes.map((r) => ({ label: String(r.label), n: n(r.n) })),
      countries: dlCountries.map((r) => ({ label: String(r.label), n: n(r.n) })),
    },
    daily: daily.map((r) => ({ label: String(r.label), installs: n(r.installs), downloads: n(r.downloads) })),
  }
}