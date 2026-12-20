import {parentPort, workerData} from 'node:worker_threads';
import path from 'node:path';
import {activationRecommendation} from '../core/quota-activation.mjs';
import {readJSON} from '../paths.mjs';
import {DAY} from '../core/quota-statistics.mjs';
import {prepareDefaultReport} from './default-report.mjs';
import {ReportHistory, HISTORY_DAYS, MAX_CACHED_ROWS} from './report-history.mjs';
import {QuotaLedger} from './ledger.mjs';
import {buildQuotaAnalytics} from '../core/quota-analytics.mjs';
import {annualReport} from '../core/annual-report.mjs';
import {annualPlans,rememberPlans} from './annual-plans.mjs';
import {normalizeCycles, priceRequests} from '../statistics-runtime.mjs';
import {readModelPrices,costPricingMode} from '../model-prices.mjs';
import {responseAccountLabels} from './response-account.mjs';
import {accountChanges,responseQuotaIndex} from '../core/response-quota.mjs';
const ledger = new QuotaLedger(workerData);
let quotaIndex,quotaIndexAt=0;
function responseQuotas({items,refresh,aliases={}}){
  const now=Date.now();
  if(refresh||!quotaIndex||now-quotaIndexAt>=30000){
    const source=ledger.localRead(now-7*DAY);
    priceRequests(source.requests,readModelPrices(),costPricingMode());
    quotaIndex={five:responseQuotaIndex(source,now),weekly:responseQuotaIndex(source,now,'weekly')};
    quotaIndexAt=now;
  }
  const periods=ledger.metadata('accountPeriods')||[];
  const scopeAt=at=>ledger.scopeAt(at,periods);
  const groups=ledger.metadata('accountGroups')||{};
  const changes=accountChanges(items,periods,groups);
  const accountAt=responseAccountLabels(ledger,periods,groups,aliases);
  return items.map((item,i)=>({
    responseAccount:accountAt(item.at),accountChanged:changes[i],
    fiveQuotaPercent:quotaIndex.five(item,scopeAt),
    weeklyQuotaPercent:quotaIndex.weekly(item,scopeAt)
  }));
}
const savedSync=readJSON(path.join(path.dirname(workerData.file),'cloud-sync.json'));
if(savedSync){
  const binding=ledger.metadata('cloudBinding'),accounts=savedSync.accounts?.length?savedSync.accounts:binding?[{id:binding.account,scopes:[binding.scope]}]:[];
  ledger.syncSettings({statisticsMode:'current',includeUnassigned:false,excludedAccounts:[],excludedDevices:[],...savedSync,accounts});
}
const history = new ReportHistory(ledger);
let lastScan = 0, cachedSource, annualBackfill=false;
// One priced source per worker. Always rebuild time-sensitive forecasts,
// charts and date ranges for the requested filters and current clock.
function reportSource(refresh, background = false) {
  const prices = readModelPrices(), mode = costPricingMode();
  const revision = JSON.stringify([history.revision(), prices, mode]);
  const now = Date.now();
  if (!refresh && cachedSource?.revision === revision && now >= cachedSource.at && now < cachedSource.expires) {
    return {...cachedSource.source, progress:ledger.metadata('progress') || ledger.progress};
  }
  cachedSource = null;
  if (background && !history.prefix) {
    history.prepare(now - HISTORY_DAYS * DAY, false);
    if (!history.prefix) return;
  }
  const source = ledger.read(HISTORY_DAYS, history, refresh);
  priceRequests(source.requests, prices, mode);
  if (source.requests.length + source.snapshots.length <= MAX_CACHED_ROWS) {
    cachedSource = {revision, source, at:now, expires:history.prefix ? history.expires : now + 15000};
  }
  return source;
}
function warmReport() {
  const source = reportSource(false, true);
  if (!source || !cachedSource || !history.prefix) return;
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (cachedSource.zone !== timeZone || !cachedSource.view?.valid(Date.now())) {
    cachedSource.view = prepareDefaultReport(source, timeZone);
    cachedSource.zone = timeZone;
  }
}
parentPort.on('message', ({id, action, params = {}}) => {
  try {
    let result;
    if (action === 'close') {ledger.close();parentPort.close();return;}
    if (action === 'response-quotas') result=responseQuotas(params);
    else if (action === 'warm') warmReport();
    else if (action === 'record') {
      if(params.scope!==ledger.metadata('currentScope'))quotaIndex=null;
      ledger.recordLive(params);
    }
    else if (action === 'remember-plans') rememberPlans(ledger,params.observations);
    else if (action === 'scan') {
      result = ledger.scan(annualBackfill?{...params,all:true}:params);
      if(!result.pending)annualBackfill=false;
      lastScan = Date.now();
      // Keep the normal desktop scan off the first-open path. Backlogs use
      // a faster scan loop and must not pay for a merge on every chunk.
      if (params.warm && !result.pending && history.prefix) warmReport();
    } else if (action === 'sync-export') result=ledger.syncExport(params);
    else if (action === 'sync-import') result=ledger.syncImport(params);
    else if (action === 'sync-profiles') result=ledger.syncProfiles();
    else if (action === 'delete-account') result=ledger.deleteAccount(params);
    else if (action === 'sync-settings') result=ledger.syncSettings(params);
    else if (action === 'activation-recommendation') {const currentScope=ledger.metadata('currentScope');result=activationRecommendation({...ledger.localRead(Date.now()-21*86400000),currentScope});}
    else if (action === 'report' && params.annual) {
      // Include older chats outside the regular 20-chat scan. Continue the
      // bounded backfill in the daemon's existing low-priority scan loop.
      annualBackfill=!!ledger.scan({all:true,budget:64*1024*1024}).pending;
      const source=ledger.read(HISTORY_DAYS,history,false,true);
      priceRequests(source.requests,readModelPrices(),costPricingMode());
      result=annualReport(source,params);
      rememberPlans(ledger,params.directory||[]);
      annualPlans(ledger,result,params.directory,params.changes,source.planDays);
    }
    else if (action === 'report') {
      if (params.refresh || Date.now() - lastScan > 15000) {ledger.scan({all:params.refresh===true});lastScan = Date.now();}
      const source = reportSource(params.refresh);
      result = cachedSource?.view?.report(params, params.now ?? Date.now(), source.progress)
        ?? buildQuotaAnalytics(source, params, normalizeCycles);
    } else throw Error('Unknown analytics operation');
    parentPort.postMessage({id, result});
  } catch (error) {parentPort.postMessage({id, error: error.message});}
});
