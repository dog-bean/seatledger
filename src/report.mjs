const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => entities[ch]);

const styles = `
*{box-sizing:border-box}
:root{--ink:#17312e;--muted:#506661;--line:#d5dfd9;--green:#076653;--paper:#fcfdfb;--amber:#85450b}
body{margin:0;background:#f2f5f1;color:var(--ink);font:16px/1.5 system-ui,sans-serif}
main{max-width:1080px;margin:auto;padding:32px 28px 48px}
header,.bar,summary{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
header{border-bottom:1px solid var(--line);padding-bottom:16px}
.brand{font-size:20px;letter-spacing:-.6px;font-weight:750}
.brand:before{content:"";display:inline-block;width:20px;height:20px;border:5px double var(--green);margin-right:9px;vertical-align:-3px}
.tag,th,dt,.kicker{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1.1px}
.tag{border:1px solid #aabeb5;border-radius:4px;color:var(--green);padding:4px 10px}
h1,h2,p,dl,dd{margin:0}
h1{font:normal clamp(34px,5.2vw,56px)/1.06 Georgia,serif;letter-spacing:-1.4px;margin:24px 0 12px}
h2{font-size:21px;letter-spacing:-.5px;margin:25px 0 12px}
.muted,.bar,dt,th{color:var(--muted)}
.bar{font-size:14px}
time,code,pre{font:14px/1.5 ui-monospace,Consolas,monospace;overflow-wrap:anywhere;white-space:pre-wrap}
.stats{display:grid;grid-template-columns:repeat(4,1fr);margin-top:18px;border-radius:10px;background:#133f38;color:white;overflow:hidden}
.stats div{padding:17px 22px;border:1px solid #ffffff26}
.stats dt{color:#c7e8dc}
.stats dd{font-size:34px;font-weight:600;line-height:1.16;font-variant-numeric:tabular-nums;margin-top:4px}
.panel{border:1px solid var(--line);background:var(--paper);border-radius:10px;overflow:hidden}
table{border-collapse:collapse;width:100%;table-layout:fixed}
th,td{text-align:left;padding:13px 16px;overflow-wrap:anywhere}
th{background:#e7eee7}
th:first-child,th:nth-child(2){width:16%}
th:nth-child(3){width:26%}
td{border-top:1px solid var(--line);font-size:15px}
td:first-child{font-weight:650}
.rule{font-size:13px;font-weight:bold;background:#e1f2eb;color:var(--green);padding:4px 8px;border-radius:4px;display:inline-block}
.hold{background:#fff0dc;color:var(--amber)}
.actions{display:flex;flex-wrap:wrap;gap:4px 7px}
.actions span{border:1px solid var(--line);padding:2px 7px;border-radius:4px;font-size:14px;overflow-wrap:anywhere;max-width:100%}
.note{font-size:14px;margin:-5px 0 14px}
details+details{border-top:1px solid var(--line)}
summary{cursor:pointer;padding:13px 16px;list-style:none;justify-content:flex-start;overflow-wrap:anywhere}
summary::-webkit-details-marker{display:none}
summary:after{content:"+";margin-left:auto;font-size:20px;color:var(--green)}
details[open] summary:after{content:"−"}
summary:hover,summary:focus-visible{background:#e8f1ea}
.proof{padding:0 16px 16px;overflow-wrap:anywhere}
.proof p{border-left:3px solid #82ac98;padding-left:12px}
.proof dt,.pins dt{margin-top:12px}
.proof pre{margin:5px 0 0;background:#edf2ee;padding:10px;border-radius:4px}
.pins{border-top:1px solid var(--line);padding:0 16px 16px}
@media screen and (max-width:720px){
 main{padding:20px 14px}.stats{grid-template-columns:1fr 1fr}.stats div{padding:12px 14px}
 table,tbody{display:block}thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
 tr{display:grid;grid-template-columns:1fr 1fr;padding:12px 15px;gap:9px}
 tr+tr{border-top:1px solid var(--line)}td{display:block;border:0;padding:0;min-width:0}
 td:nth-child(n+3){grid-column:1/-1}
 td:before{display:block;content:attr(data-label);font-size:12px;font-weight:600;color:var(--muted);margin-bottom:3px}
}
@media print{
 @page{margin:14mm}
 body,.panel,.stats,.stats dt,.rule,.proof pre,th{color:black;background:white}
 main{padding:0}h1{font-size:28pt}h2{break-after:avoid}
 .panel{overflow:visible}.stats div{border:1px solid #ccc;padding:8px}.stats dd{font-size:18pt}
 th,td,summary{padding:8px}tr,details,.pins{break-inside:avoid}
 details::details-content{content-visibility:visible;display:block}
 details:not([open])>.proof{display:block!important}summary:after{display:none}
 code,pre{font-size:9pt}
}`;

/** Produce a portable, read-only report from an already evaluated set of seats. */
export function renderReport({ asOf, rows, pin }) {
  const held = row => String(row.rule).startsWith('HOLD_');
  const badge = row => `<code class="rule${held(row) ? ' hold' : ''}">${escape(row.rule)}</code>`;
  const stats = [
    ['Cohorts', new Set(rows.map(row => row.cohort)).size],
    ['Seats reviewed', rows.length],
    ['On hold', rows.filter(held).length],
    ['Planned actions', rows.reduce((sum, row) => sum + row.actions.length, 0)],
  ];
  const records = rows.map(row => `<tr>
    <td data-label="Cohort">${escape(row.cohort)}</td>
    <td data-label="Seat">${escape(row.seat)}</td>
    <td data-label="Rule">${badge(row)}</td>
    <td data-label="Planned actions">${row.actions.length
      ? `<div class="actions">${row.actions.map(action => `<span>${escape(action)}</span>`).join('')}</div>`
      : '<span class="muted">None</span>'}</td>
  </tr>`).join('');
  const evidence = rows.map(row => `<details>
    <summary><strong>${escape(row.cohort)} · ${escape(row.seat)}</strong>${badge(row)}</summary>
    <div class="proof"><p>${escape(row.excerpt)}</p><dl>
      <dt>Receipt ID</dt><dd><code>${escape(row.receiptId)}</code></dd>
      <dt>Citation</dt><dd><pre>${escape(row.citation)}</pre></dd>
    </dl></div>
  </details>`).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>SeatLedger · Enrolment review</title><style>${styles}</style></head>
<body><main>
<header><div class="brand">SeatLedger</div><span class="tag">Offline demo</span></header>
<h1>Enrolment review</h1>
<div class="bar"><p>Synthetic data only. No emails or invitations were sent.</p><span>As of <time>${escape(asOf)}</time></span></div>
<dl class="stats">${stats.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>
<h2>Decisions by seat</h2>
<div class="panel"><table aria-label="Decisions by seat">
<thead><tr><th scope="col">Cohort</th><th scope="col">Seat</th><th scope="col">Rule</th><th scope="col">Planned actions</th></tr></thead>
<tbody>${records}</tbody></table></div>
<h2>Rule evidence</h2>
<p class="muted note">Expand a seat to read the retrieved rule. Receipts check retrieval integrity. They cannot confirm a payment, a delivery or the decision itself.</p>
<div class="panel">${evidence}
<dl class="pins"><dt>Image SHA-256</dt><dd><code>${escape(pin.sha256)}</code></dd>
<dt>State root</dt><dd><code>${escape(pin.stateRoot)}</code></dd></dl></div>
</main></body></html>`;
}
