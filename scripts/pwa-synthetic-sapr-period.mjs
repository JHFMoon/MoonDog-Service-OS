export function requiredSaprPeriod(text) {
  const match = String(text).match(/\bLoad SAPR for (\d{4}-\d{2}-\d{2})\b/);
  if (!match) throw new Error('Current Home must identify the SAPR report end date required by this synthetic installation');

  const endDate = match[1];
  const parsedEndDate = new Date(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(parsedEndDate.getTime()) || parsedEndDate.toISOString().slice(0, 10) !== endDate) {
    throw new Error('Application-required SAPR end date must be a real ISO calendar date');
  }

  const [year, month] = endDate.split('-');
  const startDate = `${year}-${month}-01`;
  const label = value => {
    const [labelYear, labelMonth, labelDay] = value.split('-');
    return `${Number(labelMonth)}/${Number(labelDay)}/${labelYear}`;
  };
  return { startDate, endDate, startLabel: label(startDate), endLabel: label(endDate) };
}
