import { kvs } from '@forge/kvs';

// Approved reports are kept here, newest first.
const KEY = 'approved-reports';

export async function loadRecords() {
  return (await kvs.get(KEY)) || [];
}

export async function saveRecords(list) {
  await kvs.set(KEY, list);
}
