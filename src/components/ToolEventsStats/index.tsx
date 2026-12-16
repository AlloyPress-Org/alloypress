import type { ServerProps } from 'payload'
import { Download, CalendarDays, Smartphone, Users, Globe, BarChart3 } from 'lucide-react'

import { getToolStats, type ToolStats } from '../../utils/toolStats'

/**
 * Tool Downloads list top-la stats: cards, per-tool table, 14-day chart,
 * file types, countries, devices + CSV export.
 * Server component (same pattern as SubscribersStats). Times are UTC.
 */

const TOOL_LABELS: Record<string, string> = {
  'word-counter': 'Word Counter',
  'case-converter': 'Case Converter',
  'ai-text-cleaner': 'AI Text Cleaner',
  'text-compare': 'Text Compare',
  'markdown-viewer': 'Markdown Viewer',
  'markdown-to-pdf': 'Markdown to PDF',
  'pdf-to-markdown': 'PDF to Markdown',
  'tools-hub': 'Tools hub',
}

const css = `
.te-stats{padding:20px var(--gutter-h) 16px;box-sizing:border-box;width:100%;display:flex;flex-direction:column;gap:14px}
.te-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px}
.te-card{display:flex;align-items:center;gap:14px;min-height:92px;padding:14px 16px;border:1px solid rgba(var(--c),.32);border-radius:12px;background:linear-gradient(135deg,rgba(var(--c),.14),rgba(var(--c),.03));min-width:0}
.te-icon{flex:0 0 42px;width:42px;height:42px;display:flex;align-items:center;justify-content:center;border-radius:10px;background:rgba(var(--c),.2);color:rgb(var(--c))}
.te-title{font-size:13px;font-weight:600;color:var(--theme-text)}
.te-value{font-size:28px;font-weight:700;line-height:1.1;color:var(--theme-text)}
.te-desc{font-size:11.5px;color:var(--theme-elevation-500)}
.te-panels{display:grid;grid-template-columns:2fr 1fr;gap:12px}
.te-panel{border:1px solid var(--theme-elevation-150);border-radius:12px;padding:14px 16px;background:var(--theme-elevation-50);min-width:0}
.te-panel h4{margin:0 0 10px;font-size:13px;font-weight:700;color:var(--theme-text);display:flex;align-items:center;gap:8px}
.te-table{width:100%;border-collapse:collapse;font-size:13px}
.te-table th{text-align:right;font-weight:600;color:var(--theme-elevation-500);padding:6px 8px;border-bottom:1px solid var(--theme-elevation-150)}
.te-table td{text-align:right;padding:7px 8px;border-bottom:1px solid var(--theme-elevation-100);color:var(--theme-text)}
.te-table th:first-child,.te-table td:first-child{text-align:left}
.te-bars{display:flex;align-items:flex-end;gap:5px;height:120px}
.te-bar{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%;min-width:0}
.te-bar i{display:block;width:100%;background:rgb(24,183,107);border-radius:4px 4px 0 0;min-height:2px}
.te-bar span{font-size:9.5px;color:var(--theme-elevation-500);margin-top:4px;white-space:nowrap}
.te-bar b{font-size:10px;color:var(--theme-text);margin-bottom:2px}
.te-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px;font-size:13px}
.te-list li{display:flex;justify-content:space-between;gap:8px;color:var(--theme-text)}
.te-list li span:last-child{font-weight:700}
.te-sub{font-size:11px;font-weight:600;color:var(--theme-elevation-500);margin:12px 0 6px;text-transform:uppercase;letter-spacing:.04em}
.te-btn{display:inline-flex;align-items:center;padding:6px 12px;border-radius:6px;border:1px solid rgba(24,183,107,.45);background:rgba(24,183,107,.12);color:var(--theme-text);font-size:12px;font-weight:600;text-decoration:none}
.te-note{font-size:12px;color:var(--theme-elevation-500)}
@media (max-width:1200px){.te-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.te-panels{grid-template-columns:1fr}}
@media (max-width:700px){.te-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
`

const fmt = (v: number) => v.toLocaleString('en-US')

export default async function ToolEventsStats({ payload }: ServerProps) {
  let s: ToolStats | null = null
  try {
    s = await getToolStats(payload)
  } catch (e) {
    payload.logger.error({ err: e }, 'ToolEventsStats: query failed (migration run aagiducha?)')
  }

  if (!s) {
    return (
      <div className="te-stats">
        <style dangerouslySetInnerHTML={{ __html: css }} />
        <p className="te-note">Stats could not be loaded. Run the tool_events migration and refresh.</p>
      </div>
    )
  }

  const cards = [
    { title: 'Total Downloads', value: s.totals.dlAll, desc: 'All time', rgb: '24,183,107', Icon: Download },
    { title: 'Today', value: s.totals.dlToday, desc: 'Since 00:00 UTC', rgb: '59,130,246', Icon: CalendarDays },
    { title: 'Last 7 days', value: s.totals.dl7, desc: 'Downloads', rgb: '139,92,246', Icon: BarChart3 },
    { title: 'Last 30 days', value: s.totals.dl30, desc: `${fmt(s.totals.uniq30)} unique visitors`, rgb: '245,158,11', Icon: Users },
    { title: 'App Installs', value: s.totals.installs, desc: 'Add shortcut (PWA)', rgb: '236,72,153', Icon: Smartphone },
  ]

  const max = Math.max(1, ...s.daily.map((d) => d.n))

  return (
    <div className="te-stats">
      <style dangerouslySetInnerHTML={{ __html: css }} />

      <div className="te-grid">
        {cards.map((c) => (
          <div key={c.title} className="te-card" style={{ ['--c' as string]: c.rgb }}>
            <div className="te-icon"><c.Icon size={22} /></div>
            <div>
              <div className="te-title">{c.title}</div>
              <div className="te-value">{fmt(c.value)}</div>
              <div className="te-desc">{c.desc}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="te-panels">
        <div className="te-panel">
          <h4><Download size={15} /> Downloads by tool</h4>
          {s.perTool.length === 0 ? (
            <p className="te-note">No events yet.</p>
          ) : (
            <table className="te-table">
              <thead>
                <tr><th>Tool</th><th>7d</th><th>30d</th><th>All time</th><th>Unique</th><th>Installs</th></tr>
              </thead>
              <tbody>
                {s.perTool.map((t) => (
                  <tr key={t.tool}>
                    <td>{TOOL_LABELS[t.tool] || t.tool}</td>
                    <td>{fmt(t.dl7)}</td>
                    <td>{fmt(t.dl30)}</td>
                    <td>{fmt(t.dlAll)}</td>
                    <td>{fmt(t.uniq)}</td>
                    <td>{fmt(t.installs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="te-panel">
          <h4><Globe size={15} /> Last 30 days</h4>
          <div className="te-sub" style={{ marginTop: 0 }}>Top countries</div>
          <ul className="te-list">
            {s.countries.length ? s.countries.map((c) => (
              <li key={c.label}><span>{c.label}</span><span>{fmt(c.n)}</span></li>
            )) : <li><span className="te-note">No data</span></li>}
          </ul>
          <div className="te-sub">File types</div>
          <ul className="te-list">
            {s.fileTypes.length ? s.fileTypes.map((c) => (
              <li key={c.label}><span>.{c.label}</span><span>{fmt(c.n)}</span></li>
            )) : <li><span className="te-note">No data</span></li>}
          </ul>
          <div className="te-sub">Devices</div>
          <ul className="te-list">
            {s.devices.length ? s.devices.map((c) => (
              <li key={c.label}><span>{c.label}</span><span>{fmt(c.n)}</span></li>
            )) : <li><span className="te-note">No data</span></li>}
          </ul>
        </div>
      </div>

      <div className="te-panel">
        <h4><BarChart3 size={15} /> Downloads, last 14 days (UTC)</h4>
        <div className="te-bars">
          {s.daily.map((d) => (
            <div key={d.label} className="te-bar" title={`${d.label}: ${d.n}`}>
              <b>{d.n || ''}</b>
              <i style={{ height: `${Math.round((d.n / max) * 100)}%` }} />
              <span>{d.label.slice(0, 6)}</span>
            </div>
          ))}
        </div>
      </div>

      <div>
        <a className="te-btn" href="/api/tool-events/export-csv?days=30">Export last 30 days (CSV)</a>{' '}
        <a className="te-btn" href="/api/tool-events/export-csv">Export all (CSV)</a>
      </div>
    </div>
  )
}