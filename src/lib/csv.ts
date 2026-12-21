export function csvCell(value: unknown): string {
  const raw =
    value === null || value === undefined
      ? ""
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);
  // Strip control characters, then neutralise spreadsheet formula triggers in text cells.
  const clean = typeof value === "number" ? raw : raw.replace(/[\u0000-\u0009\u000B-\u001F]/g, "");
  const text = typeof value === "number" || !/^[=+\-@]/.test(clean) ? clean : `'${clean}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers.map(csvCell).join(","), ...rows.map((row) => row.map(csvCell).join(","))].join("\n") + "\n";
}
