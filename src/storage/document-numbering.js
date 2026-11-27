const DEFAULT_PREFIXES = Object.freeze({
  quote: 'DEV-',
  invoice: 'FAC-',
  contract: 'CTR-',
  specification: 'CDC-'
});

function formatDocumentNumber(prefix, year, value) {
  return `${prefix}${year}-${String(value).padStart(6, '0')}`;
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

module.exports = { DEFAULT_PREFIXES, formatDocumentNumber, calculateDocumentTotalMinor };
