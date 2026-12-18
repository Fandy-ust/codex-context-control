import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {Tiktoken} from 'js-tiktoken/lite';
import ranks from 'js-tiktoken/ranks/o200k_base';
import {createTokenCounter, normalizeCycles, priceRequests} from '../src/statistics-runtime.mjs';
import {normalizeQuotaCycles} from '../src/core/quota-observations.mjs';
import {estimateResponseWithWrites, priceBook} from '../src/cost-estimate.mjs';
import {createQuotaAnalyticsService} from '../src/quota-analytics-service.mjs';
import {buildQuotaAnalytics} from '../src/core/quota-analytics.mjs';
import {quotaFixture} from '../desktop/quota-demo.mjs';

test('Rust BPE counts match the bundled tokenizer, including ties and literal special tokens', () => {
  const reference = new Tiktoken(ranks), count = createTokenCounter(ranks);
  for (const text of ['', '混合语言 👩🏽‍💻 你好 world', 'e\u0301\r\n١٢٣\t🔥', 'abc'.repeat(45),
    'a'.repeat(150), '👍'.repeat(12), '<|endoftext|>', '안녕하세요 • हिन्दी • ქართული', ' \n'.repeat(40),
    "don't I'm You're WE'LL", JSON.stringify({input:'const x = 1_234; // 🐢', name:'测试'})]) {
    assert.equal(count(text), reference.encode(text, [], []).length);
  }
  assert.equal(count('a'.repeat(80000)), 10000);
  assert.equal(count('hello world'), 2);
});

test('Rust normalization preserves account, pool, mode, tie and full-span boundaries', () => {
  const rows = Array.from({length:3000}, (_, i) => ({
    scope: 'acct:' + (i % 3), bucket: i % 2 ? 'a' : 'b',
    weeklyReset: i % 5 ? 10000 + i % 137 : null, fiveReset: i % 7 ? 10000 + i % 117 : 0
  }));
  const before = structuredClone(rows);
  for (const toleranceSeconds of [0, 5, 60]) {
    assert.deepEqual(normalizeCycles(rows,{toleranceSeconds}),normalizeQuotaCycles(rows,{toleranceSeconds}));
  }
  assert.deepEqual(rows, before);
  const now = Date.UTC(2026,9,18,12), fixture = quotaFixture(now);
  for (const days of [28,56,84]) {
    const options = {now, days, timeZone:'America/New_York'};
    assert.deepEqual(buildQuotaAnalytics(fixture, options, normalizeCycles), buildQuotaAnalytics(fixture, options));
  }
});

test('batch pricing agrees with standard rates across context bands, write estimates and invalid counts', () => {
  const requests = [];
  for (const model of [...Object.keys(priceBook.models), 'unknown', 'constructor']) {
    for (const input of [priceBook.longContextAbove, priceBook.longContextAbove+1]) {
      for (const written of [0, 25, null, -1, input]) {
        for (const cached of [null, 10, input, input+1]) requests.push({model,input,output:300,cached,written});
      }
    }
  }
  for (const mode of ['api','flat']) {
    priceRequests(requests, priceBook, mode);
    for (const r of requests) {
      const expected = estimateResponseWithWrites({config:{model:r.model},inputTokens:r.input,outputTokens:r.output,
        cachedInputTokens:r.cached,cacheWriteTokens:r.written??0},'standard',priceBook,mode);
      assert.equal(r.usd, expected.usd);
    }
  }
});

test('a warm report observes changes from the worker and external SQLite connections', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(),'quota-rust-'));
  const service = createQuotaAnalyticsService({home,historyHome:home});
  try {
    const now = Date.now(), record = usedPercent => service.record({account:{type:'chatgpt',id:'local'},at:now,
      buckets:[{id:'codex',primary:{windowDurationMins:300,usedPercent,resetsAt:Math.floor(now/1000)+3600}}]});
    await record(10);
    await service.warm();
    await service.scan({warm:true});
    assert.equal((await service.report({days:28})).quality.snapshots,1);
    assert.equal((await service.report({days:56})).days,56);
    await record(11);
    assert.equal((await service.report({days:28})).quality.snapshots,2);
    const db = new DatabaseSync(path.join(home,'quota-history.sqlite'));
    try {db.exec('DELETE FROM snapshots');} finally {db.close();}
    assert.equal((await service.report({days:28})).quality.snapshots,0);
  } finally {
    await service.close();
    fs.rmSync(home,{recursive:true,force:true,maxRetries:3});
  }
});
