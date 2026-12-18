import {DAY} from '../core/quota-statistics.mjs';

export const MAX_CACHED_ROWS = 150000;
export const HISTORY_DAYS = 366;

// Keep one bounded, worker-local prefix of the numeric ledger. Rows from
// today are always read again, including same-minute replacements. TEMP
// triggers cover backfills, pruning and edits on this connection. SQLite's
// data_version covers other connections. No persistent schema changes.
export class ReportHistory {
  constructor(ledger) {
    this.ledger = ledger;
    const db = ledger.db;
    db.exec('CREATE TEMP TABLE report_state (revision INTEGER, boundary INTEGER, cloud INTEGER); INSERT INTO report_state VALUES (0,NULL,0)');
    for (const table of ['requests','snapshots','cloud_shards']) {
      for (const op of ['INSERT','UPDATE','DELETE']) {
        const times = op === 'INSERT' ? ['NEW'] : op === 'DELETE' ? ['OLD'] : ['OLD','NEW'];
        const change = table === 'cloud_shards' ? 'cloud=cloud+1'
          : 'boundary=CASE WHEN ' + times.map(t => t+'.at < boundary').join(' OR ') + ' THEN NULL ELSE boundary END';
        db.exec(`CREATE TEMP TRIGGER report_${table}_${op} AFTER ${op} ON main.${table}
          BEGIN UPDATE report_state SET revision=revision+1, ${change}; END`);
      }
    }
    this.state = db.prepare('SELECT * FROM report_state');
    this.selection = db.prepare(`SELECT key,value FROM meta WHERE key IN
      ('currentScope','accountGroups','syncSelection','cloudBinding','cloudBindings','cloudSyncEnabled') ORDER BY key`);
    this.external = db.prepare('PRAGMA data_version');
  }

  // Skip writes to scan progress, file offsets and encrypted profile labels.
  // The displayed progress itself is always read afresh on a cache hit.
  revision() {
    return [this.external.get().data_version, this.state.get().revision, this.selection.all()];
  }

  prepare(cutoff, refresh) {
    const db = this.ledger.db;
    const boundary = Math.floor(this.ledger.now() / DAY) * DAY;
    const version = this.external.get().data_version;
    if (!refresh && this.prefix && this.version === version && this.state.get().boundary === boundary &&
        cutoff >= this.cutoff) return;
    this.prefix = null;
    this.remote = null;
    this.keys = new WeakMap();
    const {n} = db.prepare(`SELECT (SELECT count(*) FROM requests) + (SELECT count(*) FROM snapshots)
      + coalesce((SELECT sum(json_array_length(data,'$.requests')+json_array_length(data,'$.snapshots')) FROM cloud_shards),0) AS n`).get();
    if (n > MAX_CACHED_ROWS) return;
    this.version = version;
    this.cutoff = cutoff;
    this.start = boundary;
    this.prefix = this.ledger.localRead(cutoff, boundary);
    db.prepare('UPDATE report_state SET boundary=?').run(boundary);
  }

  localRead(cutoff) {
    if (!this.prefix) return this.ledger.localRead(cutoff);
    const tail = this.ledger.localRead(this.start);
    const combine = kind => {
      const rows = this.prefix[kind];
      let first = 0;
      while (first < rows.length && rows[first].at < cutoff) first++;
      return rows.slice(first).concat(tail[kind]);
    };
    const requests = combine('requests'), snapshots = combine('snapshots');
    // The worker always requests the 366-day retention window. Expire at
    // its next boundary, even if a different record won deduplication.
    this.expires = Math.min(this.start + DAY,
      (requests[0]?.at ?? Infinity) + HISTORY_DAYS * DAY + 1,
      (snapshots[0]?.at ?? Infinity) + HISTORY_DAYS * DAY + 1);
    return {requests, snapshots};
  }

  snapshotKey(value, identify) {
    if (!this.prefix) return identify(value);
    let key = this.keys.get(value);
    if (!key) {
      key = identify(value);
      this.keys.set(value, key);
    }
    return key;
  }

  shards(key, cutoff, load) {
    if (!this.prefix) return load();
    const cloud = this.state.get().cloud;
    if (this.remote?.key !== key || this.remote.cloud !== cloud) this.remote = {key, cloud, rows:load()};
    for (const shard of this.remote.rows) {
      for (const rows of [shard.requests, shard.snapshots]) {
        for (const row of rows) if (row.at >= cutoff) this.expires = Math.min(this.expires, row.at + HISTORY_DAYS * DAY + 1);
      }
    }
    return this.remote.rows;
  }
}
