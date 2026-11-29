import { HiveStoreError } from './hive-store.js';

export const RIDE_RECEIPT_SCHEMA_VERSION = 16;
const operation = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const record = /^[a-f0-9]{32}$/;
const day = /^\d{4}-\d{2}-\d{2}$/;

export async function rideReceiptStorageReady(env, version) {
  if (!env.HIVE_DB || version < RIDE_RECEIPT_SCHEMA_VERSION) return false;
  try {
    const shape = await env.HIVE_DB.prepare(`SELECT COUNT(*) AS objects FROM sqlite_schema
      WHERE (type='table' AND name IN ('hive_ride_receipts','hive_conversation_events'))
        OR (type='trigger' AND name='hive_conversation_ride_confirmed')`).first();
    return shape?.objects === 3;
  } catch {
    return false;
  }
}

export function requireRideOperationId(input) {
  if (typeof input.operationId !== 'string' || !operation.test(input.operationId)) {
    throw new HiveStoreError('invalid_ride_operation', 'Confirm the ride with a valid operation identifier.', 400);
  }
}

export function publicRideReceipt(row) {
  return {
    operationId: row.id,
    rideId: row.ride_id,
    revision: row.revision,
    calendarVersion: row.calendar_version,
    day: row.day,
    start: row.start_at,
    end: row.end_at,
    timezone: row.timezone,
    routeName: row.route_name,
    fitnessUrl: '/fitness/#routes',
    calendarUrl: '/calendar/#item=' + row.calendar_id,
  };
}

function confirmedFields(input, watch) {
  if (!watch || watch.status !== 'watching' || typeof watch.id !== 'string' || !record.test(watch.id) ||
      typeof watch.calendarId !== 'string' || !record.test(watch.calendarId) ||
      typeof watch.day !== 'string' || !day.test(watch.day) || watch.day !== input.day ||
      !Number.isSafeInteger(watch.start) || watch.start !== input.start || watch.start <= 0 ||
      !Number.isSafeInteger(watch.end) || watch.end <= watch.start || watch.end > 8640000000000000 ||
      !Number.isSafeInteger(input.minutes) || watch.end - watch.start !== input.minutes * 60000 ||
      !Number.isSafeInteger(input.expectedRevision) || !Number.isSafeInteger(watch.revision) || watch.revision !== input.expectedRevision + 1 ||
      !Number.isSafeInteger(input.calendarVersion ?? 0) || !Number.isSafeInteger(watch.calendarVersion) || watch.calendarVersion !== (input.calendarVersion ?? 0) + 1 ||
      typeof watch.timezone !== 'string' || watch.timezone.length > 100) {
    throw new HiveStoreError('ride_receipt_unverified', 'Hive could not verify the saved departure. Check your saved ride or retry the confirmation.', 503);
  }
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: watch.timezone });
  } catch {
    throw new HiveStoreError('ride_receipt_unverified', 'Hive could not verify the saved ride time zone. Check your saved ride or retry the confirmation.', 503);
  }
}

export async function saveThreadRideReceipt(env, owner, conversationId, input, watch, now = Date.now()) {
  requireRideOperationId(input);
  confirmedFields(input, watch);
  const operationId = input.operationId.toLowerCase();
  const name = typeof watch.routeName === 'string'
    ? watch.routeName.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 160)
    : '';
  let row;
  try {
    row = await env.HIVE_DB.prepare(`INSERT INTO hive_ride_receipts
      (owner,conversation_id,id,ride_id,revision,calendar_id,calendar_version,day,start_at,end_at,timezone,route_name,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(owner,conversation_id,id) DO NOTHING RETURNING *`)
      .bind(owner, conversationId, operationId, watch.id, watch.revision, watch.calendarId, watch.calendarVersion,
        watch.day, watch.start, watch.end, watch.timezone, name || 'Planned ride', now).first();
    row ||= await env.HIVE_DB.prepare('SELECT * FROM hive_ride_receipts WHERE owner=? AND conversation_id=? AND id=?')
      .bind(owner, conversationId, operationId).first();
  } catch {
    // The Account operation can be replayed by its original operation ID if
    // the confirmed result could not yet be recorded in the conversation.
  }
  if (!row) throw new HiveStoreError('ride_receipt_unsaved', 'Fitness and Calendar confirmed the departure. Retry the same confirmation to save it in this conversation.', 503);
  return { kind: 'ride_receipt', id: operationId, createdAt: row.created_at, receipt: publicRideReceipt(row) };
}
