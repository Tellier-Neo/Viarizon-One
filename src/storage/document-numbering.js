const crypto = require('crypto');

const DEFAULT_PREFIXES = Object.freeze({
  quote: 'DEV-',
  invoice: 'FAC-',
  contract: 'CTR-',
  specification: 'CDC-',
  credit_note: 'AVOIR-'
});

function formatDocumentNumber(prefix, year, value) {
  return `${prefix}${year}-${String(value).padStart(6, '0')}`;
}

function formatConfiguredDocumentNumber({ prefix = '', prefixEnabled = true, mode = 'yearly', date = new Date(), value = 1, fiscalYearStartMonth = 1 }) {
  const issueDate = date instanceof Date ? date : new Date(`${String(date).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(issueDate.getTime())) throw new Error('Date de numérotation invalide.');
  const year = String(issueDate.getFullYear());
  const fiscalStartMonth = Number.isInteger(Number(fiscalYearStartMonth))
    ? Math.min(12, Math.max(1, Number(fiscalYearStartMonth))) : 1;
  const fiscalYear = issueDate.getMonth() + 1 >= fiscalStartMonth ? issueDate.getFullYear() : issueDate.getFullYear() - 1;
  const month = String(issueDate.getMonth() + 1).padStart(2, '0');
  const day = String(issueDate.getDate()).padStart(2, '0');
  const period = mode === 'yearly' ? year
    : mode === 'fiscal' ? `FY${fiscalYear}`
    : mode === 'monthly' ? `${year}${month}`
      : mode === 'daily' ? `${year}${month}${day}` : '';
  const suffix = mode === 'random'
    ? crypto.randomBytes(5).toString('hex').slice(0, 8).toUpperCase()
    : String(value).padStart(6, '0');
  const cleanPrefix = prefixEnabled ? String(prefix || '').replace(/[^A-Za-z0-9._/-]/g, '').toUpperCase() : '';
  return [cleanPrefix, period, suffix].filter(Boolean).join('-');
}

function calculateDocumentTotalMinor(lines) {
  const quantityScale = 10000n;
  const percentageScale = 1000000n;
  let total = 0n;
  for (const line of lines) {
    const quantity = BigInt(Math.round(Number(line.quantity) * Number(quantityScale)));
    const discount = BigInt(Math.round(Number(line.discountPercent || 0) * 10000));
    const tax = BigInt(Math.round(Number(line.taxPercent || 0) * 10000));
    const price = BigInt(line.unitPriceMinor);
    const numerator = price * quantity * (percentageScale - discount) * (percentageScale + tax);
    const denominator = quantityScale * percentageScale * percentageScale;
    total += (numerator + denominator / 2n) / denominator;
  }
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Le montant du document dépasse la limite prise en charge.');
  return Number(total);
}

module.exports = { DEFAULT_PREFIXES, formatDocumentNumber, formatConfiguredDocumentNumber, calculateDocumentTotalMinor };
