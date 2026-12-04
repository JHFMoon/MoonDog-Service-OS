export function isExpectedSyntheticSaprConfirmation(message, storeName, storeCode) {
  const expected = `Review SAPR import: synthetic-sapr.xlsx\n\nConfirm the original workbook is for ${storeName} (${storeCode}), and verify its complete date range and advisor detail before saving. This unsigned report cannot prove source dealership automatically. Continue?`;
  return message === expected;
}

export async function respondToSyntheticImportDialog(dialog, storeName, storeCode) {
  const message = dialog.message();
  if (isExpectedSyntheticSaprConfirmation(message, storeName, storeCode) ||
      /^Review complete RO replacement: synthetic-open-ro/.test(message)) {
    await dialog.accept();
    return;
  }
  await dialog.dismiss();
  throw Error('Unexpected synthetic import confirmation.');
}
