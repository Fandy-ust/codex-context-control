const email=value=>typeof value==='string'?value.trim().toLowerCase():'';

// Link display observations to saved sign-ins, never credentials. An email shared
// by multiple workspaces is ambiguous unless the observation identifies one.
export function accountQuotaViews(login,quota){
  const profiles=login?.profiles||[],accounts=quota?.accounts||[],observed=new Map();
  const linked=accounts.map(account=>{
    const address=email(account.email||account.label);
    if(!address)return {...account,loginId:null};
    const matching=profiles.filter(profile=>email(profile.email)===address&&(!account.workspace||profile.workspace===account.workspace));
    const peers=accounts.filter(other=>email(other.email||other.label)===address&&(!account.workspace||other.workspace===account.workspace));
    if(matching.length!==1||peers.length!==1)return {...account,loginId:null};
    const result={...account,loginId:matching[0].id};observed.set(matching[0].id,result);return result;
  });
  return {login:{...login,profiles:profiles.map(profile=>({...profile,quota:observed.get(profile.id)||null}))},quota:{...quota,accountSwitchBusy:login?.busy===true,accounts:linked}};
}

// A saved sign-in can be switched to before Codex has reported its quota.
export function quotaWithSavedSignIns({login,quota}){
  const hidden=quota.accounts.filter(account=>account.showQuota===false);
  const isHidden=profile=>hidden.some(account=>email(account.email||account.label)===email(profile.email)&&(!account.workspace||account.workspace===profile.workspace));
  const saved=login.profiles.filter(profile=>!profile.quota&&!isHidden(profile)).map(profile=>({
    scope:`login:${profile.id}`,label:profile.name||profile.email,loginId:profile.id,
    current:false,awaitingQuota:true,buckets:[]
  }));
  return {...quota,accounts:[...quota.accounts,...saved]};
}

// Quota settings use local sign-ins and observations only. An inactive
// account always shows a snapshot, even when its last observation is recent.
export function localQuotaAccounts({profiles=[],current=null}={},quota){
  const signIns=current&&!profiles.some(profile=>profile.id===current.id)?[current,...profiles]:profiles;
  const observed=(quota?.accounts??[]).filter(account=>!account.remote);
  const linked=accountQuotaViews({profiles:signIns},{accounts:observed});
  const active=observed.find(account=>account.current);
  const observedId=linked.quota.accounts.find(account=>account.current)?.loginId;
  const currentId=current?.id??observedId;
  const accounts=linked.login.profiles.map(profile=>{
    const isCurrent=profile.id===currentId;
    const identity=isCurrent&&current?current:profile;
    return {id:profile.id,label:profile.name||identity.email,plan:identity.plan,
      subscriptionExpiresAt:identity.subscriptionExpiresAt??null,current:isCurrent,
      buckets:profile.quota?.buckets??[],updatedAt:profile.quota?.updatedAt??null};
  });
  return {
    localAccounts:accounts.sort((a,b)=>Number(b.current)-Number(a.current)),
    localQuotaMatchesCurrent:!current||(active?observedId===current.id:!quota?.displayFallback)
  };
}
