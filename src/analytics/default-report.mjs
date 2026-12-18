import {DAY} from '../core/quota-statistics.mjs';
import {prepareQuotaAnalytics,finishQuotaAnalytics} from '../core/quota-analytics.mjs';
import {normalizeCycles} from '../statistics-runtime.mjs';

// One prepared default view per priced source. At a rolling-window edge
// the oldest sample leaves one millisecond after its inclusive cutoff.
// Future-dated readings can enter the charts 60s before the outlook.
export function prepareDefaultReport(source, timeZone, now = Date.now()) {
  const days = 28, window = days * DAY;
  const prepared = prepareQuotaAnalytics(source, {days, costPeriod:'year', timeZone, now}, normalizeCycles);
  let expires = Infinity;
  for (const row of source.requests) {
    if (row.at > now) expires = Math.min(expires,row.at);
    if (row.at >= now-window) expires = Math.min(expires,row.at+window+1);
  }
  for (const row of source.snapshots) {
    if (row.at > now+60000) expires = Math.min(expires,row.at-60000);
    else if (row.at > now) expires = Math.min(expires,row.at);
    if (row.at >= now-window) expires = Math.min(expires,row.at+window+1);
  }
  // The enclosing source tracks the 366-day boundary, account selection,
  // price changes, sync imports and local ledger writes.
  function valid(at) {
    return at >= now && at < expires && prepared.localParts(at).date === prepared.costCalendar.today;
  }
  function report(params, at, progress) {
    if (!valid(at) || params.refresh || params.days !== days || params.timeZone !== timeZone ||
        params.pool || params.scope || params.model || params.costPeriod !== 'year' ||
        params.costDate || params.costStart != null || params.costEnd != null) return null;
    return finishQuotaAnalytics({...source,progress}, params, prepared, at);
  }
  return {valid,report};
}
