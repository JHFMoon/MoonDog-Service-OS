const test = require('node:test');
const assert = require('node:assert/strict');

test('synthetic SAPR fixture follows the app-required date and its month', async () => {
  const { requiredSaprPeriod } = await import('../scripts/pwa-synthetic-sapr-period.mjs');

  assert.deepEqual(requiredSaprPeriod('Load SAPR for 2026-11-30.'), {
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    startLabel: '11/1/2026',
    endLabel: '11/30/2026',
  });
  assert.deepEqual(requiredSaprPeriod('Load SAPR for 2028-02-29.'), {
    startDate: '2028-02-01',
    endDate: '2028-02-29',
    startLabel: '2/1/2028',
    endLabel: '2/29/2028',
  });
});

test('synthetic SAPR fixture fails closed when current-date authority is absent or invalid', async () => {
  const { requiredSaprPeriod } = await import('../scripts/pwa-synthetic-sapr-period.mjs');

  assert.throws(() => requiredSaprPeriod('Current SAPR evidence is missing.'), /must identify the SAPR report end date/);
  assert.throws(() => requiredSaprPeriod('Load SAPR for 2026-02-29.'), /real ISO calendar date/);
});
