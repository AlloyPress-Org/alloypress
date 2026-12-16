import type { ServerProps } from 'payload'
import { Smartphone, CalendarDays, BarChart3, Users, Globe, Download, MonitorSmartphone, FileDown } from 'lucide-react'

import { getToolStats, type Counted, type ToolStats } from '../../utils/toolStats'

/**
 * "Installs & Downloads" page, top part.
 * MAIN = app installs (people who installed AlloyPress Tools). SECONDARY = downloads (files saved from tools).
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
  'tools-hub': 'Tools home (/tools)',
}

const css = `
.te-stats{padding:20px var(--gutter-h) 16px;box-sizing:border-box;width:100%;display:flex;flex-direction:column;gap:14px}
.te-sec{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin:4px 0 0}
.te-sec h3{margin:0;font-size:18px;font-weight:800;color:var(--theme-text)}
.te-sec span{font-size:12.5px;color:var(--theme-elevation-500)}
.te-sec.is-2{margin-top:18px;padding-top:18px;border-top:1px solid var(--theme-elevation-150)}
.te-sec.is-2 h3{font-size:15px;font-weight:700;color:var(--theme-elevation-600)}
.te-grid{display:grid;grid-template-columns:1.4fr repeat(3,minmax(0,1fr));gap:12px}
.te-grid.is-mini{grid-template-columns:repeat(4,minmax(0,1fr))}
.te-card{display:flex;align-items:center;gap:14px;min-height:92px;padding:14px 16px;border:1px solid rgba(var(--c),.32);border-radius:12px;background:linear-gradient(135deg,rgba(var(--c),.14),rgba(var(--c),.03));min-width:0}
.te-card.is-main{min-height:116px;border-color:rgba(var(--c),.6);background:linear-gradient(135deg,rgba(var(--c),.30),rgba(var(--c),.06));box-shadow:0 0 0 1px rgba(var(--c),.15) inset}
.te-card.is-main .te-value{font-size:44px}
.te-card.is-mini{min-height:70px;padding:10px 14px;border-color:var(--theme-elevation-150);background:var(--theme-elevation-50)}
.te-card.is-mini .te-value{font-size:22px}
.te-card.is-mini .te-icon{width:34px;height:34px;flex-basis:34px;background:var(--theme-elevation-100);color:var(--theme-elevation-600)}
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
.te-bars.is-small{height:70px}
.te-bar{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%;min-width:0}
.te-bar i{display:block;width:100%;background:rgb(24,183,107);border-radius:4px 4px 0 0;min-height:2px}
.te-bars.is-dl .te-bar i{background:rgb(96,138,170)}
.te-bar span{font-size:9.5px;color:var(--theme-elevation-500);margin-top:4px;white-space:nowrap}
.te-bar b{font-size:10px;color:var(--theme-text);margin-bottom:2px}
.te-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px;font-size:13px}
.te-list li{display:flex;justify-content:space-between;gap:8px;color:var(--theme-text)}
.te-list li span:last-child{font-weight:700}
.te-sub{font-size:11px;font-weight:600;color:var(--theme-elevation-500);margin:12px 0 6px;text-transform:uppercase;letter-spacing:.04em}
.te-btns{display:flex;flex-wrap:wrap;gap:8px}
.te-btn{display:inline-flex;align-items:center;padding:6px 12px;border-radius:6px;border:1px solid var(--theme-elevation-200,var(--theme-elevation-150));background:var(--theme-elevation-50);color:var(--theme-text);font-size:12px;font-weight:600;text-decoration:none}
.te-btn.is-green{border-color:rgba(24,183,107,.55);background:rgba(24,183,107,.14)}
.te-note{font-size:12px;color:var(--theme-elevation-500)}
@media (max-width:1200px){.te-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.te-grid.is-mini{grid-template-columns:repeat(2,minmax(0,1fr))}.te-panels{grid-template-columns:1fr}.te-card.is-main{grid-column:1/-1}}
@media (max-width:700px){.te-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
`

const fmt = (v: number) => v.toLocaleString('en-US')
const label = (t: string) => TOOL_LABELS[t] || t

function Bars({ data, small, dl }: { data: { label: string; n: number }[]; small?: boolean; dl?: boolean }) {
  const max = Math.max(1, ...data.map((d) => d.n))
  return (
    <div className={`te-bars${small ? ' is-small' : ''}${dl ? ' is-dl' : ''}`}>
      {data.map((d) => (
        <div key={d.label} className="te-bar" title={`${d.label}: ${d.n}`}>
          <b>{d.n || ''}</b>
          <i style={{ height: `${Math.round((d.n / max) * 100)}%` }} />
          <span>{d.label.slice(0, 6)}</span>
        </div>
      ))}
    </div>
  )
}

function List({ rows, prefix = '' }: { rows: Counted[]; prefix?: string }) {
  return (
    <ul className="te-list">
      {rows.length ? (
        rows.map((c) => (
          <li key={c.label}>
            <span>{prefix + c.label}</span>
            <span>{fmt(c.n)}</span>
          </li>
        ))
      ) : (
        <li>
          <span className="te-note">No data yet</span>
        </li>
      )}
    </ul>
  )
}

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

  const { installs: i, downloads: d } = s

  const installCards = [
    { title: 'Total App Installs', value: i.all, desc: 'All time, AlloyPress Tools app', rgb: '24,183,107', Icon: Smartphone, main: true },
    { title: 'Today', value: i.today, desc: 'Since 00:00 UTC', rgb: '59,130,246', Icon: CalendarDays },
    { title: 'Last 7 days', value: i.d7, desc: 'Installs', rgb: '139,92,246', Icon: BarChart3 },
    { title: 'Last 30 days', value: i.d30, desc: 'Installs', rgb: '245,158,11', Icon: BarChart3 },
  ]

  const dlCards = [
    { title: 'Total downloads', value: d.all, desc: 'All time', Icon: Download },
    { title: 'Today', value: d.today, desc: 'Since 00:00 UTC', Icon: CalendarDays },
    { title: 'Last 7 days', value: d.d7, desc: 'Downloads', Icon: BarChart3 },
    { title: 'Last 30 days', value: d.d30, desc: `${fmt(d.uniq30)} unique visitors`, Icon: Users },
  ]

  return (
    <div className="te-stats">
      <style dangerouslySetInnerHTML={{ __html: css }} />

      {/* ===================== MAIN: INSTALLS ===================== */}
      <div className="te-sec">
        <h3>App installs</h3>
        <span>Main goal: people who installed the AlloyPress Tools app (one per device, from any tool page).</span>
      </div>

      <div className="te-grid">
        {installCards.map((c) => (
          <div key={c.title} className={`te-card${c.main ? ' is-main' : ''}`} style={{ ['--c' as string]: c.rgb }}>
            <div className="te-icon"><c.Icon size={c.main ? 26 : 22} /></div>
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
          <h4><Smartphone size={15} /> Installed from which page</h4>
          {i.perPage.length === 0 ? (
            <p className="te-note">No installs yet.</p>
          ) : (
            <table className="te-table">
              <thead>
                <tr><th>Page</th><th>7d</th><th>30d</th><th>All time</th></tr>
              </thead>
              <tbody>
                {i.perPage.map((t) => (
                  <tr key={t.tool}>
                    <td>{label(t.tool)}</td>
                    <td>{fmt(t.d7)}</td>
                    <td>{fmt(t.d30)}</td>
                    <td>{fmt(t.all)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="te-panel">
          <h4><Globe size={15} /> Installs, last 30 days</h4>
          <div className="te-sub" style={{ marginTop: 0 }}>Top countries</div>
          <List rows={i.countries} />
          <div className="te-sub">Devices</div>
          <List rows={i.devices} />
        </div>
      </div>

      <div className="te-panel">
        <h4><BarChart3 size={15} /> Installs, last 14 days (UTC)</h4>
        <Bars data={s.daily.map((x) => ({ label: x.label, n: x.installs }))} />
      </div>

      <div className="te-btns">
        <a className="te-btn is-green" href="/api/tool-events/export-csv?action=install&days=30">Export installs, last 30 days (CSV)</a>
        <a className="te-btn is-green" href="/api/tool-events/export-csv?action=install">Export all installs (CSV)</a>
        <a className="te-btn is-green" href="/admin/collections/tool-events?where[action][equals]=install">Show installs only (list)</a>
      </div>

      {/* ===================== SECONDARY: DOWNLOADS ===================== */}
      <div className="te-sec is-2">
        <h3>Downloads</h3>
        <span>Secondary: files saved from the tools (.txt, .pdf, .md, .html).</span>
      </div>

      <div className="te-grid is-mini">
        {dlCards.map((c) => (
          <div key={c.title} className="te-card is-mini" style={{ ['--c' as string]: '24,183,107' }}>
            <div className="te-icon"><c.Icon size={17} /></div>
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
          <h4><FileDown size={15} /> Downloads by tool</h4>
          {d.perTool.length === 0 ? (
            <p className="te-note">No downloads yet.</p>
          ) : (
            <table className="te-table">
              <thead>
                <tr><th>Tool</th><th>7d</th><th>30d</th><th>All time</th><th>Unique</th></tr>
              </thead>
              <tbody>
                {d.perTool.map((t) => (
                  <tr key={t.tool}>
                    <td>{label(t.tool)}</td>
                    <td>{fmt(t.d7)}</td>
                    <td>{fmt(t.d30)}</td>
                    <td>{fmt(t.all)}</td>
                    <td>{fmt(t.uniq)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="te-panel">
          <h4><MonitorSmartphone size={15} /> Downloads, last 30 days</h4>
          <div className="te-sub" style={{ marginTop: 0 }}>File types</div>
          <List rows={d.fileTypes} prefix="." />
          <div className="te-sub">Top countries</div>
          <List rows={d.countries} />
        </div>
      </div>

      <div className="te-panel">
        <h4><BarChart3 size={15} /> Downloads, last 14 days (UTC)</h4>
        <Bars small dl data={s.daily.map((x) => ({ label: x.label, n: x.downloads }))} />
      </div>

      <div className="te-btns">
        <a className="te-btn" href="/api/tool-events/export-csv?action=download&days=30">Export downloads, last 30 days (CSV)</a>
        <a className="te-btn" href="/api/tool-events/export-csv?action=download">Export all downloads (CSV)</a>
        <a className="te-btn" href="/admin/collections/tool-events?where[action][equals]=download">Show downloads only (list)</a>
      </div>
    </div>
  )
}