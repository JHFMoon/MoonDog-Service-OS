export function requiredSaprPeriod(currentMonthWindow) {
  if (!currentMonthWindow || typeof currentMonthWindow !== 'object') {
    throw new Error('The application must expose its current SAPR coverage window');
  }

  const startDate = String(currentMonthWindow.start || '');
  const endDate = String(currentMonthWindow.end || startDate);
  const validDate = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  };
  if (!validDate(startDate) || !validDate(endDate) ||
      startDate !== `${endDate.slice(0, 7)}-01` || endDate < startDate) {
    throw new Error('Application SAPR coverage must be a valid current-month date range');
  }

  const label = value => {
    const [labelYear, labelMonth, labelDay] = value.split('-');
    return `${Number(labelMonth)}/${Number(labelDay)}/${labelYear}`;
  };
  return { startDate, endDate, startLabel: label(startDate), endLabel: label(endDate) };
}
