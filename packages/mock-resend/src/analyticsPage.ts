export function renderStandaloneAnalyticsHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>mock-resend — Live Analytics</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background: #fafafa; color: #09090b; }
    header { background: #fff; border-bottom: 1px solid #e4e4e7; padding: 14px 24px; display: flex; align-items: center; justify-content: space-between; }
    .brand { font-weight: 700; font-size: 16px; letter-spacing: -0.02em; }
    .meta { font-size: 12px; color: #71717a; font-family: ui-monospace, monospace; }
    main { max-width: 1200px; margin: 0 auto; padding: 24px; display: grid; gap: 20px; }
    .kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); background: #fff; border: 1px solid #e4e4e7; border-radius: 8px; overflow: hidden; }
    .kpi { padding: 16px 20px; border-right: 1px solid #e4e4e7; }
    .kpi:last-child { border-right: none; }
    .kpi-label { font-size: 12px; color: #71717a; }
    .kpi-val { font-size: 24px; font-weight: 700; font-family: ui-monospace, monospace; font-variant-numeric: tabular-nums; margin-top: 4px; }
    .kpi-sub { font-size: 12px; color: #52525b; margin-top: 4px; font-variant-numeric: tabular-nums; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
    .card { background: #fff; border: 1px solid #e4e4e7; border-radius: 8px; overflow: hidden; }
    .card-hd { padding: 12px 16px; border-bottom: 1px solid #e4e4e7; font-size: 13px; font-weight: 600; background: #fcfcfc; }
    .card-bd { padding: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { text-align: left; padding: 8px 6px; border-bottom: 1px solid #f4f4f5; }
    th { color: #71717a; font-weight: 500; }
    .num { text-align: right; font-family: ui-monospace, monospace; font-variant-numeric: tabular-nums; }
    .mono { font-family: ui-monospace, monospace; }
    .bar-row { margin-bottom: 10px; }
    .bar-top { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 4px; }
    .bar-track { height: 7px; background: #f4f4f5; border-radius: 4px; overflow: hidden; }
    .bar-fill { height: 100%; background: #09090b; }
    .btn { padding: 6px 12px; font-size: 12px; font-weight: 500; border: 1px solid #e4e4e7; background: #fff; border-radius: 6px; cursor: pointer; }
    .btn:hover { background: #f4f4f5; }
    @media (max-width: 860px) { .kpis, .grid2 { grid-template-columns: 1fr; } .kpi { border-right: none; border-bottom: 1px solid #e4e4e7; } }
  </style>
</head>
<body>
  <header>
    <div class="brand">mock-resend Analytics</div>
    <div style="display:flex;align-items:center;gap:12px;">
      <span class="meta" id="updated">Loading...</span>
      <button class="btn" onclick="load()">Refresh</button>
    </div>
  </header>
  <main>
    <section class="kpis" id="kpis"></section>
    <section class="grid2">
      <div class="card">
        <div class="card-hd">Email Delivery States</div>
        <div class="card-bd" id="delivery-bars"></div>
      </div>
      <div class="card">
        <div class="card-hd">Top API Endpoints</div>
        <div class="card-bd">
          <table>
            <thead><tr><th>Method</th><th>Endpoint</th><th class="num">Hits</th><th class="num">Avg ms</th></tr></thead>
            <tbody id="endpoints"></tbody>
          </table>
        </div>
      </div>
    </section>
    <section class="card">
      <div class="card-hd">Recent Server Activity</div>
      <div class="card-bd">
        <table>
          <thead><tr><th>Type</th><th>Event</th><th>Detail</th><th>Status</th><th class="num">Time</th></tr></thead>
          <tbody id="activity"></tbody>
        </table>
      </div>
    </section>
  </main>
  <script>
    async function load() {
      const res = await fetch('/_mock/analytics');
      const d = await res.json();
      document.getElementById('updated').textContent = 'Updated ' + new Date(d.generated_at).toLocaleTimeString();

      document.getElementById('kpis').innerHTML = [
        ['Emails Sent', d.emails.total, d.emails.delivery_rate_pct + '% delivered · ' + d.emails.inbound_total + ' inbound'],
        ['Engagement', d.emails.metrics_totals.opened + ' opens', d.emails.open_rate_pct + '% open · ' + d.emails.click_rate_pct + '% click'],
        ['API Requests', d.api.total_requests, d.api.avg_latency_ms + ' ms avg · ' + d.api.client_error_count + ' client errors'],
        ['Webhooks', d.webhooks.total_events, d.webhooks.succeeded_attempts + ' succeeded · ' + d.webhooks.failed_attempts + ' failed']
      ].map(([l, v, s]) => '<div class="kpi"><div class="kpi-label">' + l + '</div><div class="kpi-val">' + v + '</div><div class="kpi-sub">' + s + '</div></div>').join('');

      const total = Math.max(1, d.emails.total);
      const entries = Object.entries(d.emails.by_status).filter(([, c]) => c > 0);
      document.getElementById('delivery-bars').innerHTML = entries.length ? entries.map(([k, c]) =>
        '<div class="bar-row"><div class="bar-top"><span>' + k + '</span><span class="mono">' + c + ' (' + Math.round((c/total)*100) + '%)</span></div><div class="bar-track"><div class="bar-fill" style="width:' + Math.round((c/total)*100) + '%"></div></div></div>'
      ).join('') : '<div class="meta">No emails sent yet.</div>';

      document.getElementById('endpoints').innerHTML = d.api.top_endpoints.length ? d.api.top_endpoints.map((e) =>
        '<tr><td class="mono">' + e.method + '</td><td class="mono">' + e.endpoint + '</td><td class="num">' + e.count + '</td><td class="num">' + e.avg_latency_ms + '</td></tr>'
      ).join('') : '<tr><td colspan="4" class="meta">No API calls logged yet.</td></tr>';

      document.getElementById('activity').innerHTML = d.recent_activity.map((a) =>
        '<tr><td class="mono">' + a.kind + '</td><td>' + a.title + '</td><td class="mono">' + a.detail + '</td><td>' + a.status + '</td><td class="num">' + new Date(a.created_at).toLocaleTimeString() + '</td></tr>'
      ).join('');
    }
    load();
    setInterval(load, 4000);
  </script>
</body>
</html>`;
}
