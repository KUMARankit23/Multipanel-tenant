// Minimal CSV support (RFC 4180 quoting) so imports/exports need no extra dependency.
// Spreadsheet formula injection is handled on both sides: imports reject cells that start
// with a formula character, exports prefix such cells so Excel/Sheets show them as text.

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  const src = text.replace(/^﻿/, '');

  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else inQuotes = false;
      } else cell += c;
    } else if (c === '"' && cell === '') {
      inQuotes = true;
    } else if (c === ',') {
      row.push(cell); cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      rows.push(row); row = [];
    } else cell += c;
  }
  if (inQuotes) throw new Error('Unterminated quoted field');
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  // drop completely blank lines
  return rows.filter(r => r.some(v => v.trim() !== ''));
}

const FORMULA_START = /^[=+\-@\t\r]/;

// A value a spreadsheet could interpret as a formula.
function looksLikeFormula(value) {
  return typeof value === 'string' && FORMULA_START.test(value);
}

function csvCell(value) {
  if (value === null || value === undefined) return '';
  let s = value instanceof Date ? value.toISOString() : String(value);
  if (looksLikeFormula(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(header, rows) {
  return [header, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

module.exports = { parseCsv, toCsv, csvCell, looksLikeFormula };
