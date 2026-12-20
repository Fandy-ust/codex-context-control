import {DAY, localHourReader, tokens} from './quota-statistics.mjs';

function accumulate(map, key, name, r) {
  if (!map.has(key)) map.set(key, {name, requests:0, input:0, output:0, priced:0, usd:0,
    cached:0, measured:0, samples:0});
  const item=map.get(key);
  item.requests++;
  item.input+=r.input;
  item.output+=r.output;
  if (Number.isFinite(r.usd) && r.usd>=0) {
    item.priced++;
    item.usd+=r.usd;
  }
  if (r.input && tokens(r.cached)!=null && r.cached<=r.input) {
    item.cached+=r.cached;
    item.measured+=r.input;
    item.samples++;
  }
  return item;
}

// Send only the podium for each metric. Folder paths and chat IDs stay local
// to the worker, including when different projects have the same basename.
function podium(map) {
  const rows=[...map.values()].map(r=>({...r,rate:r.measured?r.cached/r.measured:null}));
  const rank=(metric,include=()=>true)=>rows.filter(include)
    .sort((a,b)=>b[metric]-a[metric]||b.requests-a.requests||a.name.localeCompare(b.name)).slice(0,3);
  return {cost:rank('usd',r=>r.priced), warm:rank('rate',r=>r.samples),
    input:rank('input'), output:rank('output'), requests:rank('requests')};
}

export function annualReport({requests, progress, selectedAccounts}, {now = Date.now(), timeZone, accountIds,directory=[]} = {}) {
  const local = localHourReader(timeZone);
  const clock=new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  const years = new Map();
  const accounts = new Map();
  const selected = accountIds ?? selectedAccounts;
  for(const {id} of directory)accounts.set(id,{id,selected:!selected||selected.includes(id),totals:new Map()});
  const seen = new Set();
  for (const r of requests) {
    if (seen.has(r.id) || !Number.isSafeInteger(r.at) || r.at > now || r.at < now - 366 * DAY ||
        tokens(r.input) == null || tokens(r.output) == null) continue;
    seen.add(r.id);
    const {date, hour} = local(r.at);
    const year = date.slice(0, 4);
    const id=r.annualAccount||'unassigned';
    if(!accounts.has(id))accounts.set(id,{id,selected:!selected||selected.includes(id),totals:new Map()});
    const account=accounts.get(id);
    const total=accumulate(account.totals,year,year,r);
    (total.dates??=new Set()).add(date);
    if(!account.selected)continue;
    if (!years.has(year)) years.set(year, {
      year, hours: Array(24).fill(0), weekdays:Array(7).fill(0), chats:new Map(),projects:new Map(),attributed:0,
      measured:0,cached:0,nightRequests:0,nightDays:new Set(),single:[],
      counts: new Map(), byModel: new Map(), requests: 0, input: 0, output: 0, priced: 0, usd: 0
    });
    const row = years.get(year);
    row.requests++;
    row.input += r.input;
    row.output += r.output;
    row.hours[hour]++;
    row.weekdays[(new Date(date).getUTCDay()+6)%7]++;
    if(hour<6){row.nightRequests++;row.nightDays.add(date);}
    if(tokens(r.cached)!=null&&r.cached<=r.input){row.measured+=r.input;row.cached+=r.cached;}
    if(r.thread){
      row.attributed++;
      accumulate(row.chats,r.thread,r.name||'#'+r.thread.slice(-8),r);
    }
    if(r.project&&r.project!=='未分类')accumulate(row.projects,r.projectKey||r.project,r.project,r);
    row.counts.set(date, (row.counts.get(date) || 0) + 1);
    const model = r.model?.trim() || null;
    const usage = row.byModel.get(model) ?? {requests:0, tokens:0};
    usage.requests++;
    usage.tokens += r.input + r.output;
    row.byModel.set(model, usage);
    if (Number.isFinite(r.usd) && r.usd >= 0) {
      row.usd += r.usd;
      if(row.single.length<3||r.usd>row.single[2].usd){
        row.single.push({name:r.name||null,project:r.project||null,model,date,time:clock.format(r.at),usd:r.usd});
        row.single.sort((a,b)=>b.usd-a.usd);
        if(row.single.length>3)row.single.pop();
      }
      row.priced++;
    }
  }
  const reports = [...years.values()].map(({counts, byModel, chats, projects, ...row}) => {
    const dates = [...counts.keys()].sort();
    let run = 0, streak = 0, previous, peakDate = dates[0];
    for (const date of dates) {
      // Compare calendar dates, even across 23- and 25-hour days.
      const stamp = Date.parse(date);
      run = stamp - previous === DAY ? run + 1 : 1;
      previous = stamp;
      streak = Math.max(streak, run);
      if (counts.get(date) > counts.get(peakDate)) peakDate = date;
    }
    const leaders = key => [...byModel].map(([name, usage]) => ({name, count:usage[key]}))
      .sort((a,b) => b.count - a.count || String(a.name).localeCompare(String(b.name))).slice(0,4);
    return {...row,nightDays:row.nightDays.size, chats:podium(chats), projects:podium(projects), first: dates[0], last: dates.at(-1), days: dates.length, streak,
      daily: dates.map(date => ({date, count:counts.get(date)})),
      peakDate, peakRequests: counts.get(peakDate), peakHour: row.hours.indexOf(Math.max(...row.hours)),
      models: leaders("requests"), tokenModels: leaders("tokens"), modelCount: byModel.size - Number(byModel.has(null))};
  });
  return {years: reports.sort((a,b) => b.year - a.year), timeZone,
    accounts:[...accounts.values()].map(({totals,...a})=>({...a,totals:[...totals.values()]
      .map(({name,input,output,requests,usd,priced,dates})=>({year:name,tokens:input+output,requests,usd,priced,
        dates:[...dates].sort(),months:new Set([...dates].map(d=>d.slice(0,7))).size}))})),
    pending: Boolean(progress?.pending), unreadable: progress?.unreadable || 0};
}
