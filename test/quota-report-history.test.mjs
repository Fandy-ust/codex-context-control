import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {prepareDefaultReport} from '../src/analytics/default-report.mjs';
import {buildQuotaAnalytics} from '../src/core/quota-analytics.mjs';
import {QuotaLedger} from '../src/analytics/ledger.mjs';
import {ReportHistory} from '../src/analytics/report-history.mjs';
import {DAY, localHourReader} from '../src/core/quota-statistics.mjs';

const account = 'a'.repeat(32), scope = 'account:' + account;
function fixture(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(),'quota-prefix-'));
  const clock = {now:Date.UTC(2026,10,3,12)};
  const ledger = new QuotaLedger({file:path.join(home,'test.sqlite'),home,now:()=>clock.now});
  t.after(() => {ledger.close();fs.rmSync(home,{recursive:true,force:true,maxRetries:5});});
  const history = new ReportHistory(ledger);
  const read = (refresh=false) => {
    const actual = ledger.read(366, history, refresh);
    assert.deepEqual(actual, ledger.read(366));
    return actual;
  };
  const put = (at, used, owner=scope) => ledger.snapshot({at,scope:owner,bucket:'codex',fiveUsed:used,fiveReset:1800000000});
  return {ledger,history,clock,read,put};
}

test('a warmed report reads just the tail and matches a full ledger after replacements, backfills and rollbacks', t => {
  const {ledger,clock,history,read,put} = fixture(t);
  const start = clock.now - 2*DAY;
  put(start,1);put(clock.now-1000,2);
  assert.equal(read().snapshots.length,2);
  const prefix = history.prefix, revision = history.revision();
  ledger.scan({rows:[]});
  assert.deepEqual(history.revision(),revision);
  put(clock.now-500,2);
  assert.notDeepEqual(history.revision(),revision);
  const original = ledger.localRead.bind(ledger), calls = [];
  ledger.localRead = (...args) => {calls.push(args);return original(...args);};
  const tail = ledger.read(366,history);
  assert.deepEqual(calls,[[Date.UTC(2026,10,3)]]);
  assert.equal(tail.snapshots.at(-1).at,clock.now-500);
  assert.equal(history.prefix,prefix);
  ledger.db.exec('BEGIN');put(start+30000,3);ledger.db.exec('ROLLBACK');
  read();assert.equal(history.prefix,prefix);
  put(start+30000,3);assert.equal(read().snapshots.length,3);
  assert.notEqual(history.prefix,prefix);
  const refreshed = history.prefix;
  read(true);assert.notEqual(history.prefix,refreshed);
  const external = new DatabaseSync(ledger.file);
  try {external.exec('DELETE FROM snapshots');} finally {external.close();}
  assert.equal(read().snapshots.length,0);
});

test('the cutoff advances across retention and UTC day boundaries without dropping the live tail', t => {
  const {clock,history,read,put} = fixture(t);
  put(clock.now-366*DAY,1);put(clock.now,2);
  assert.equal(read().snapshots.length,2);
  assert.equal(history.expires,clock.now+1);
  clock.now++;
  assert.equal(read().snapshots.length,1);
  const first = history.prefix;
  clock.now += DAY;
  put(clock.now,3);
  assert.equal(read().snapshots.length,2);
  assert.notEqual(history.prefix,first);
});

test('cloud replacements, selection changes and account deletion cannot reuse the prior account data', t => {
  const {ledger,clock,history,read,put} = fixture(t);
  const at = clock.now-2*DAY;
  ledger.setMetadata('currentScope',scope);
  put(at,20);
  const load = input => ledger.syncImport({account,scope,shards:[{id:'remote/day',data:{version:1,
    requests:[{id:'same',at,input,output:1}],snapshots:[{at,bucket:'codex',fiveUsed:20,fiveReset:1800000000}]}}]});
  load(10);
  assert.equal(read().snapshots.length,1);
  const prefix = history.prefix;
  const settings = {enabled:true,deviceId:'local',statisticsMode:'selected',accounts:[{id:account,scopes:[scope]}]};
  ledger.syncSettings(settings);
  assert.equal(read().requests[0].input,10);
  load(30);
  assert.equal(read().requests[0].input,30);
  assert.equal(prefix,history.prefix);
  ledger.syncSettings({...settings,excludedAccounts:[account]});
  assert.equal(read().requests.length,0);
  assert.equal(read().snapshots.length,0);
  ledger.syncSettings(settings);
  assert.equal(read().requests.length,1);
  ledger.deleteAccount({id:account,scopes:[scope]});
  assert.equal(read().snapshots.length,0);
  assert.equal(read().requests.length,0);
});

test('local and explicit time zones preserve local date and hour at offset changes', () => {
  for (const zone of [Intl.DateTimeFormat().resolvedOptions().timeZone, 'America/New_York','Asia/Kathmandu','Australia/Lord_Howe']) {
    const parts = localHourReader(zone);
    const format = new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'});
    for (const at of [Date.UTC(2026,2,8,6,59),Date.UTC(2026,2,8,7),Date.UTC(2026,10,1,6),Date.UTC(2026,3,4,15),Date.UTC(2026,11,31,18,15)]) {
      const p = Object.fromEntries(format.formatToParts(at).map(x=>[x.type,x.value]));
      assert.deepEqual(parts(at),{date:[p.year,p.month,p.day].join('-'),hour:Number(p.hour)});
    }
  }
});

test('prepared defaults keep live forecasts and progress and expire when window membership changes', () => {
  const now = Date.UTC(2026,10,1,12), options = {days:28,timeZone:'UTC',costPeriod:'year'};
  const snapshots = Array.from({length:9},(_,i)=>({at:now-(9-i)*300000,scope,bucket:'codex',
    fiveReset:now/1000+60,fiveUsed:i,weeklyReset:now/1000+3600,weeklyUsed:i}));
  const requests = snapshots.map((r,i)=>({at:r.at,id:String(i),input:10,output:1,cached:1,usd:0.1}));
  const source = {snapshots,requests,currentScope:scope};
  const view = prepareDefaultReport(source,options.timeZone,now);
  for (const offset of [0,1000,61000,3601000]) {
    const at = now + offset, progress = {pending:offset,unreadable:0};
    const params = {...options,outlookSmoothing:3,outlookOverlayCount:3};
    assert.deepEqual(view.report(params,at,progress),buildQuotaAnalytics({...source,progress},{...params,now:at}));
  }
  for (const extra of [{pool:'review'},{model:'Sol'},{days:56},{costPeriod:'month'},{refresh:true},{timeZone:'Asia/Taipei'}]) {
    assert.equal(view.report({...options,...extra},now,null), null);
  }
  assert.equal(view.valid(now-1),false);
  assert.equal(view.valid(now+DAY/2),false);
  for (const [key,at,expires] of [['requests',now+50,50],['snapshots',now+50,50],
    ['snapshots',now+60050,50],['requests',now-28*DAY+50,51],['snapshots',now-28*DAY+50,51]]) {
    const data = {...source,[key]:[{...source[key][0],at}]};
    const prepared = prepareDefaultReport(data,'UTC',now);
    assert.equal(prepared.valid(now+expires-1),true);
    assert.equal(prepared.valid(now+expires),false);
  }
});
