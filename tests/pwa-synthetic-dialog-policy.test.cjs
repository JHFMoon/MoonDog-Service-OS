const test = require('node:test');
const assert = require('node:assert/strict');

test('accept only the exact synthetic SAPR store confirmation prompt', async () => {
  const { isExpectedSyntheticSaprConfirmation, respondToSyntheticImportDialog } = await import('../scripts/pwa-synthetic-dialog-policy.mjs');
  const storeName = 'SYNTHETIC Alpha Motors';
  const storeCode = '9001';
  const prompt = `Review SAPR import: synthetic-sapr.xlsx\n\nConfirm the original workbook is for ${storeName} (${storeCode}), and verify its complete date range and advisor detail before saving. This unsigned report cannot prove source dealership automatically. Continue?`;

  assert.equal(isExpectedSyntheticSaprConfirmation(prompt, storeName, storeCode), true);
  assert.equal(isExpectedSyntheticSaprConfirmation(prompt, 'SYNTHETIC Bravo Motors', '9002'), false);
  assert.equal(isExpectedSyntheticSaprConfirmation(prompt.replace('synthetic-sapr.xlsx', 'other.xlsx'), storeName, storeCode), false);
  assert.equal(isExpectedSyntheticSaprConfirmation(prompt + ' ', storeName, storeCode), false);
  assert.equal(isExpectedSyntheticSaprConfirmation('Review complete RO replacement: synthetic-open-ro-0.xlsx', storeName, storeCode), false);

  const accepted = [];
  const dismissed = [];
  const dialog = message => ({
    message: () => message,
    accept: async () => accepted.push(message),
    dismiss: async () => dismissed.push(message)
  });
  await respondToSyntheticImportDialog(dialog(prompt), storeName, storeCode);
  await respondToSyntheticImportDialog(dialog('Review complete RO replacement: synthetic-open-ro-0.xlsx'), storeName, storeCode);
  await assert.rejects(respondToSyntheticImportDialog(dialog(prompt), 'SYNTHETIC Bravo Motors', '9002'), /Unexpected synthetic import confirmation/);
  await assert.rejects(respondToSyntheticImportDialog(dialog('Review SAPR import: other.xlsx'), storeName, storeCode), /Unexpected synthetic import confirmation/);
  assert.equal(accepted.length, 2);
  assert.equal(dismissed.length, 2);
});
