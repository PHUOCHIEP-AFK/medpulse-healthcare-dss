type Cell = string | number;

function escapeMarkup(value: Cell) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

export function downloadExcel(filename: string, rows: Cell[][]) {
  const table = rows.map(row => "<Row>" + row.map(value =>
    `<Cell><Data ss:Type="${typeof value === "number" ? "Number" : "String"}">${escapeMarkup(value)}</Data></Cell>`
  ).join("") + "</Row>").join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="MedPulse"><Table>${table}</Table></Worksheet></Workbook>`;
  const url = URL.createObjectURL(new Blob([xml], { type: "application/xml;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename + ".xml";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function printReport(title: string, rows: Cell[][]) {
  const preview = window.open("", "_blank");
  if (!preview) return false;
  preview.opener = null;
  const table = rows.map(row => "<tr>" + row.map(value => `<td>${escapeMarkup(value)}</td>`).join("") + "</tr>").join("");
  preview.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${escapeMarkup(title)}</title>
<style>body{font:12px system-ui;color:#153238;margin:24px}table{border-collapse:collapse;width:100%}td{border:1px solid #aaa;padding:5px}tr{break-inside:avoid}h1{font-size:20px}@media print{button{display:none}}</style>
</head><body><h1>${escapeMarkup(title)}</h1><button onclick="window.print()">In / Lưu PDF</button><table>${table}</table></body></html>`);
  preview.document.close();
  return true;
}
