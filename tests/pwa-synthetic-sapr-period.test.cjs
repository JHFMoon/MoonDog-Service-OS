const test = require('node:test');
const assert = require('node:assert/strict');

test('synthetic SAPR fixture follows the application coverage window', async () => {
  const { requiredSaprPeriod } = await import('../scripts/pwa-synthetic-sapr-period.mjs');

  assert.deepEqual(requiredSaprPeriod({ start: '2026-11-01', end: '2026-11-30' }), {
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    startLabel: '11/1/2026',
    endLabel: '11/30/2026',
  });
  assert.deepEqual(requiredSaprPeriod({ start: '2028-02-01', end: '2028-02-29' }), {
    startDate: '2028-02-01',
    endDate: '2028-02-29',
    startLabel: '2/1/2028',
    endLabel: '2/29/2028',
  });
});

test('synthetic SAPR fixture uses the current-month start when no prior operating date is due yet', async () => {
  const { requiredSaprPeriod } = await import('../scripts/pwa-synthetic-sapr-period.mjs');

  assert.deepEqual(requiredSaprPeriod({ start: '2026-12-01', end: '' }), {
    startDate: '2026-12-01',
    endDate: '2026-12-01',
    startLabel: '12/1/2026',
    endLabel: '12/1/2026',
  });
});

test('synthetic SAPR fixture fails closed when current-date authority is absent or invalid', async () => {
  const { requiredSaprPeriod } = await import('../scripts/pwa-synthetic-sapr-period.mjs');

  assert.throws(() => requiredSaprPeriod(undefined), /must expose its current SAPR coverage window/);
  assert.throws(() => requiredSaprPeriod({ start: '2026-11-01', end: '2026-02-29' }), /valid current-month date range/);
  assert.throws(() => requiredSaprPeriod({ start: '2026-10-01', end: '2026-11-19' }), /valid current-month date range/);
});
