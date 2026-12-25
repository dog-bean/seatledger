import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plan } from '../src/planner.mjs';

const now = '2027-03-10T12:00:00Z';
const base = Object.freeze({
  id: 'p1', seat: 's1', cohort: 'spring', kind: 'paid',
  at: now, start: '2027-03-17T12:00:00Z',
});
const run = (events = [base], sent = []) => plan(events, sent, now);

test('an empty batch produces no decisions and no actions', () => {
  assert.deepEqual(run([], ['other:access']), { decisions: [], actions: [] });
});

for (const [start, rule, kinds] of [
  ['2027-03-17T12:00:00.001Z', 'EARLY', ['welcome']],
  ['2027-03-17T12:00:00Z', 'WEEK', ['welcome', 'access', 'week']],
  ['2027-03-11T12:00:00.001Z', 'WEEK', ['welcome', 'access', 'week']],
  ['2027-03-11T12:00:00Z', 'DAY', ['welcome', 'access', 'day']],
  ['2027-03-10T12:00:00.001Z', 'DAY', ['welcome', 'access', 'day']],
  [now, 'HOLD_STARTED', []],
  ['2027-03-10T11:59:59Z', 'HOLD_STARTED', []],
]) {
  test(`start ${start} selects only ${rule}`, () => {
    const { seat, cohort } = base;
    assert.deepEqual(run([{ ...base, start }]), {
      decisions: [{ seat, cohort, rule }],
      actions: kinds.map(kind => ({ key: seat + ':' + kind, seat, cohort, kind })),
    });
  });
}

test('duplicate payments and replayed event IDs are idempotent regardless of order', () => {
  const replay = Object.freeze({ ...base, at: now.replace('Z', '.000Z') });
  const installment = Object.freeze({ ...base, id: 'p2', at: '2027-03-09T08:15:03.2Z' });
  const laterSeat = Object.freeze({ ...base, id: 'p3', seat: 's2' });
  const shuffled = Object.freeze([laterSeat, installment, replay, base, base]);
  const expected = run([base, laterSeat]);
  assert.deepEqual(run(shuffled), expected);
  assert.deepEqual(run(shuffled.toReversed()), expected);
  assert.deepEqual(expected.decisions.map(d => d.seat), ['s1', 's2']);
  assert.deepEqual(expected.actions.map(a => a.key), [
    's1:welcome', 's1:access', 's1:week', 's2:welcome', 's2:access', 's2:week',
  ]);
});

test('asOf is inclusive and cancellation is terminal even after a later installment', () => {
  const cancel = { ...base, id: 'c1', kind: 'cancelled' };
  const future = '2027-03-10T12:00:00.001Z';
  const after = { ...base, id: 'p2', at: future };
  assert.deepEqual(run([base, { ...cancel, at: future }]), run());
  for (const batch of [[cancel], [base, cancel], [after, cancel, base]]) {
    const result = plan(batch, [], future);
    assert.equal(result.decisions[0].rule, 'HOLD_CANCELLED');
    assert.deepEqual(result.actions, []);
  }
  assert.equal(run([cancel, base]).decisions[0].rule, 'HOLD_CANCELLED');
  assert.equal(run([after]).decisions[0].rule, 'HOLD_UNPAID');
  assert.equal(run([{ ...after, start: now }]).decisions[0].rule, 'HOLD_UNPAID');
  assert.equal(run([{ ...cancel, start: now }]).decisions[0].rule, 'HOLD_CANCELLED');
});

test('only missing actions are retried and an old week reminder is never backfilled', () => {
  const sent = Object.freeze(['s1:welcome', 's1:welcome', 's1:access', 's2:week']);
  assert.deepEqual(run([base], sent).actions.map(a => a.key), ['s1:week']);
  const day = plan([base], sent, '2027-03-16T15:00:00Z');
  assert.deepEqual(day.actions.map(a => a.key), ['s1:day']);
  const done = plan([base], [...sent, 's1:day'], '2027-03-16T16:00:00Z');
  assert.deepEqual(done, { decisions: day.decisions, actions: [] });
});

test('any conflicting replay rejects the whole batch, including future conflicts', () => {
  for (const patch of [
    { kind: 'cancelled' }, { cohort: 'fall' }, { seat: 's3' },
    { start: now }, { at: '2027-03-11T00:00:00Z' },
  ]) {
    assert.throws(() => run([base, { ...base, ...patch }]), /Conflicting event id/);
  }
});

test('a seat cannot move between cohorts or start times under another event ID', () => {
  for (const patch of [{ cohort: 'fall' }, { start: now }]) {
    const invalid = { ...base, ...patch, id: 'p2', at: '2027-03-12T00:00:00Z' };
    assert.throws(() => run([base, invalid]), /Inconsistent cohort or start/);
  }
});

test('dates must be valid UTC instants with seconds and at most millisecond precision', () => {
  for (const value of [
    '2027-02-29T01:00:00Z', '2027-04-31T00:00:00Z', '2027-03-10T24:00:00Z',
    '2027-03-10', '2027-03-10T12:00Z', '2027-03-10T12:00:00+00:00',
    '2027-03-10T12:00:00.1234Z', '2027-03-10T12:00:00', 1234, null,
  ]) {
    assert.throws(() => plan([], [], value), /asOf/);
    assert.throws(() => run([{ ...base, start: value }]), /start/);
    assert.throws(() => run([{ ...base, at: value }]), /\.at/);
  }
  assert.doesNotThrow(() => plan([], [], '2028-02-29T00:00:00.12Z'));
});

test('reject malformed records, identifiers, unknown keys and malformed ledgers', () => {
  assert.throws(() => plan({}, [], now), /events/);
  assert.throws(() => plan([], null, now), /sent/);
  for (const event of [null, 0, [], {}, { ...base, extra: 'unused' },
    { ...base, id: '' }, { ...base, seat: 's:1' }, { ...base, id: 4 },
    { ...base, seat: 's\n1' }, { ...base, cohort: '  ' }, { ...base, kind: 'refund' },
  ]) {
    assert.throws(() => run([event]), TypeError);
  }
  for (const key of ['seat', 's1:bogus', ':day', 's1:week:day', ' s1:access', {}, 1]) {
    assert.throws(() => run([], [key]), TypeError);
  }
});
