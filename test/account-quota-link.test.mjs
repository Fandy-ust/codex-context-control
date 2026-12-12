import test from 'node:test';
import assert from 'node:assert/strict';
import {accountQuotaViews,localQuotaAccounts,quotaWithSavedSignIns} from '../src/core/account-quota-link.mjs';
import {quotaAccountIdentity,savedQuotaCard,sidebarAccounts} from '../desktop/renderer/sidebar-quota.mjs';
import {accountSwitchView,switchSavedAccount} from '../desktop/renderer/account-switch.mjs';

const t=(zh,en,...args)=>en.replace(/\{(\d+)\}/g,(_,i)=>args[i]);
const e=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const bucket={id:'codex',name:'Codex',creditBalance:'43',primary:{remainingPercent:0,windowDurationMins:300,resetsAt:2000000000},secondary:{remainingPercent:69,windowDurationMins:10080,resetsAt:2000100000}};
const profiles=[{id:'first',email:'first@example.test',workspace:'work',name:'Work'},{id:'second',email:'second@example.test',workspace:'home',name:'Personal'}];
const account=(id,current=false)=>({scope:id,email:id+'@example.test',label:'Renamed '+id,current,buckets:[bucket],updatedAt:1000});

test('links renamed observations by stable email and preserves cached quota and credits',()=>{
  const original={profiles},quota={accounts:[account('first',true),account('second')]};const result=accountQuotaViews(original,quota);
  assert.equal(result.quota.accounts[1].loginId,'second');assert.equal(result.login.profiles[1].quota.buckets[0].creditBalance,'43');
  assert.equal(result.login.profiles[1].quota.buckets[0].secondary.resetsAt,2000100000);assert.equal(original.profiles[0].quota,undefined);assert.equal(quota.accounts[0].loginId,undefined);
});
test('does not attach a sign-in or quota to an ambiguous email or a mismatched workspace',()=>{
  const login={profiles:[...profiles,{id:'other',email:profiles[0].email,workspace:'other',name:'Other workspace'}]};
  assert.equal(accountQuotaViews(login,{accounts:[account('first')]}).quota.accounts[0].loginId,null);
  assert.equal(accountQuotaViews(login,{accounts:[{...account('first'),workspace:'work'}]}).quota.accounts[0].loginId,'first');
  assert.equal(accountQuotaViews(login,{accounts:[{...account('first'),workspace:'unknown'}]}).quota.accounts[0].loginId,null);
});
test('cards reuse the compact quota and Credits UI and sidebars expose only linked inactive quick switches',()=>{
  const {login,quota}=accountQuotaViews({profiles},{accounts:[account('first',true),account('second')]});
  const cards=accountSwitchView(login,{e,t});assert.equal((cards.match(/data-login-quota=/g)||[]).length,2);assert.equal((cards.match(/data-quota-reset=/g)||[]).length,4);assert.match(cards,/>43<\/strong>/);
  assert.doesNotMatch(cards,/data-action="quota-details"/,'read-only account summaries must not open the current account details');
  const sidebar=sidebarAccounts({quota,t,escape:e});assert.equal((sidebar.match(/class="sidebar-account-switch"/g)||[]).length,1);assert.match(sidebar,/data-id="second"/);assert.doesNotMatch(sidebar,/data-id="first"/);
  quota.accountSwitchBusy=true;assert.match(sidebarAccounts({quota,t,escape:e}),/data-id="second"[^>]*disabled/);
});
test('saved sign-ins appear before quota is observed and respect hidden observations',()=>{
  const third={id:'third',email:'third@example.test',workspace:'third-workspace',name:'Third'};
  const login={profiles:[...profiles,third]};
  const observations=[account('first',true),{...account('second'),showQuota:false}];
  const before=quotaWithSavedSignIns(accountQuotaViews(login,{accounts:observations,buckets:[bucket]}));
  assert.deepEqual(before.accounts.map(a=>[a.scope,a.loginId,a.current]),[['first','first',true],['second','second',false],['login:third','third',false]]);
  assert.equal(before.accounts[2].awaitingQuota,true);
  const sidebar=sidebarAccounts({quota:before,t,escape:e});
  assert.match(sidebar,/data-id="third"/);assert.match(sidebar,/No local quota snapshot yet/);
  assert.doesNotMatch(sidebar,/Second|data-id="second"/);
  const after=quotaWithSavedSignIns(accountQuotaViews(login,{accounts:[...observations,account('third')]}));
  assert.equal(after.accounts.filter(a=>a.loginId==='third').length,1);
  assert.equal(after.accounts[2].awaitingQuota,undefined);
  assert.deepEqual(after.accounts[2].buckets,[bucket]);
});
test('one click switches directly and requests automatic process shutdown',async()=>{
  const calls=[],api={invoke:async(action,params)=>{calls.push({action,params});return {ok:true};}};
  assert.deepEqual(await switchSavedAccount(api,{id:'second',name:'Personal'}),{ok:true});
  assert.deepEqual(calls,[{action:'account-switch',params:{action:'switch',id:'second',confirmed:true,force:true}}]);
});

test('one click switch surfaces a failed shutdown without retrying',async()=>{
  let calls=0;const api={invoke:async()=>{calls++;throw Error('stop denied');}};
  await assert.rejects(switchSavedAccount(api,{id:'second'}),/stop denied/);
  assert.equal(calls,1);
});

test('quota settings show current and saved local accounts with their own expiry and snapshots',()=>{
  const expiry=Date.UTC(2026,11,20),current={...profiles[0],plan:'plus',subscriptionExpiresAt:expiry};
  const remote={...account('second'),buckets:[{...bucket,creditBalance:'999'}],remote:true};
  const options={profiles:[...profiles,{id:'third',name:'<Private>',email:'third@example.test'}],current};
  const view=localQuotaAccounts(options,{accounts:[account('first',true),account('second'),remote]});
  assert.equal(view.localQuotaMatchesCurrent,true);
  assert.deepEqual(view.localAccounts.map(a=>[a.id,a.current,a.subscriptionExpiresAt]),[['first',true,expiry],['second',false,null],['third',false,null]]);
  assert.equal(view.localAccounts[1].buckets[0].creditBalance,'43');
  assert.match(quotaAccountIdentity(view.localAccounts[0],{t,escape:e,language:'en'}),/Membership expires · .*2026/);
  const cached=savedQuotaCard(view.localAccounts[1],{t,escape:e,language:'en'});
  assert.match(cached,/69% remaining/);assert.match(cached,/Local snapshot/);assert.doesNotMatch(cached,/999|data-action/);
  const noQuota=savedQuotaCard(view.localAccounts[2],{t,escape:e,language:'en'});
  assert.match(noQuota,/&lt;Private>/);assert.match(noQuota,/No local quota snapshot yet/);
  const mismatched=localQuotaAccounts(options,{accounts:[account('second',true)]});
  assert.equal(mismatched.localQuotaMatchesCurrent,false);
  assert.equal(mismatched.localAccounts[0].id,'first');
  assert.equal(localQuotaAccounts({profiles,current},{displayFallback:{buckets:[bucket]}}).localQuotaMatchesCurrent,false);
});
