const HOUR = 60 * 60 * 1000;
const ACTIONS = {
  HOLD_CANCELLED: [],
  HOLD_UNPAID: [],
  HOLD_STARTED: [],
  EARLY: ['welcome'],
  WEEK: ['welcome', 'access', 'week'],
  DAY: ['welcome', 'access', 'day'],
};
const KINDS = new Set(Object.values(ACTIONS).flat());
const FIELDS = ['id', 'seat', 'cohort', 'kind', 'at', 'start'];

function identifier(value, field) {
  if (typeof value !== 'string' || !value || value.trim() !== value ||
      /[\u0000-\u001f\u007f-\u009f]/.test(value)) {
    throw new TypeError(`${field} must be a nonempty string without padding or control characters`);
  }
}

function seatId(value, field) {
  identifier(value, field);
  if (value.includes(':')) throw new TypeError(`${field} cannot contain a colon`);
}

// A UTC round trip rejects dates that Date.parse silently rolls into the next month.
function instant(value, field) {
  const match = typeof value === 'string' &&
    /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?Z$/.exec(value);
  if (match) {
    const iso = match[1] + '.' + (match[2] ?? '').padEnd(3, '0') + 'Z';
    const ms = Date.parse(iso);
    if (Number.isFinite(ms) && new Date(ms).toISOString() === iso) return ms;
  }
  throw new TypeError(`${field} must be a valid UTC instant ending in Z`);
}

function readEvent(event, index) {
  const path = `events[${index}]`;
  if (!event || typeof event !== 'object' || Array.isArray(event) ||
      Object.keys(event).length !== FIELDS.length ||
      !FIELDS.every(field => Object.hasOwn(event, field))) {
    throw new TypeError(`${path} must contain exactly ${FIELDS.join(', ')}`);
  }
  const { id, seat, cohort, kind, at, start } = event;
  identifier(id, path + '.id');
  seatId(seat, path + '.seat');
  identifier(cohort, path + '.cohort');
  if (kind !== 'paid' && kind !== 'cancelled') {
    throw new TypeError(`${path}.kind must be paid or cancelled`);
  }
  return { id, seat, cohort, kind, at: instant(at, path + '.at'), start: instant(start, path + '.start') };
}

function readSent(sent) {
  if (!Array.isArray(sent)) throw new TypeError('sent must be an array');
  const successful = new Set();
  for (const [index, key] of sent.entries()) {
    const path = `sent[${index}]`;
    identifier(key, path);
    const [seat, kind, ...extra] = key.split(':');
    seatId(seat, path);
    if (extra.length || !KINDS.has(kind)) throw new TypeError(`${path} is not an action key`);
    successful.add(key);
  }
  return successful;
}

function classify(state, now) {
  if (state.cancelled) return 'HOLD_CANCELLED';
  if (!state.paid) return 'HOLD_UNPAID';
  const remaining = state.start - now;
  if (remaining <= 0) return 'HOLD_STARTED';
  if (remaining <= 24 * HOUR) return 'DAY';
  if (remaining <= 168 * HOUR) return 'WEEK';
  return 'EARLY';
}

/**
 * Plan only. A caller should add a key to sent only after delivery succeeds.
 * Each seat identifies one enrollment, including after a cancellation.
 */
export function plan(events, sent, asOf) {
  if (!Array.isArray(events)) throw new TypeError('events must be an array');
  const now = instant(asOf, 'asOf');
  const successful = readSent(sent);
  const byId = new Map();
  const bySeat = new Map();

  for (const [index, raw] of events.entries()) {
    const event = readEvent(raw, index);
    const { id, seat, cohort, start, at, kind } = event;
    const prior = byId.get(id);
    if (prior) {
      if (!FIELDS.every(field => prior[field] === event[field])) {
        throw new Error(`Conflicting event id at events[${index}]`);
      }
      continue;
    }
    byId.set(id, event);

    // Check identity even for future events. Only effective events change eligibility.
    let state = bySeat.get(seat);
    if (!state) {
      state = { cohort, start, paid: false, cancelled: false };
      bySeat.set(seat, state);
    } else if (state.cohort !== cohort || state.start !== start) {
      throw new Error(`Inconsistent cohort or start for seat at events[${index}]`);
    }
    if (at <= now) state[kind] = true;
  }

  const decisions = [];
  const actions = [];
  for (const seat of [...bySeat.keys()].sort()) {
    const state = bySeat.get(seat);
    const { cohort } = state;
    const rule = classify(state, now);
    decisions.push({ seat, cohort, rule });
    for (const kind of ACTIONS[rule]) {
      const key = `${seat}:${kind}`;
      if (!successful.has(key)) actions.push({ key, seat, cohort, kind });
    }
  }
  return { decisions, actions };
}
