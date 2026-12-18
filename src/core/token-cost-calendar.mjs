import {DAY,localHourReader} from './quota-statistics.mjs';

export const COST_PERIODS = ['day', 'week', 'month', 'year'];
const dateKey = at => new Date(at).toISOString().slice(0, 10);
const shiftDays = (date, days) => dateKey(Date.parse(date) + days * DAY);

export function costPeriodDates(period, lastDate) {
  let start = lastDate;
  if (period === 'week') start = shiftDays(lastDate, -6);
  if (period === 'year') start = shiftDays(lastDate, -364);
  if (period === 'month') {
    const date = new Date(lastDate);
    const year = date.getUTCFullYear(), month = date.getUTCMonth();
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    start = dateKey(Date.UTC(year, month - 1, Math.min(lastDay, date.getUTCDate())));
  }
  return {start, end: shiftDays(lastDate, 1)};
}

export function validCostRange(period, start, end, timeZone, now = Date.now()) {
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > now || end <= start) return false;
  if (!period) return end - start <= 366 * DAY;
  if (end - start > 367 * DAY) return false;
  const format = new Intl.DateTimeFormat('en-CA', {timeZone, year:'numeric', month:'2-digit', day:'2-digit'});
  const first = format.format(start), last = format.format(end - 1);
  if (last > format.format(now)) return false;
  const earliest = period === 'year' ? shiftDays(last, -365) : costPeriodDates(period, last).start;
  return first >= earliest;
}

// Costs come from the existing API price estimator in the worker layer.
export function tokenCostCalendar(requests, {now, timeZone, model = '', costDate = '', costStart, costEnd, costPeriod}) {
  const parts = localHourReader(timeZone);
  const today = parts(now).date;
  const customRange=Number.isFinite(costStart)&&Number.isFinite(costEnd);
  const selectedDate=costPeriod&&customRange?parts(costStart).date:costDate||today;
  const lastDate=customRange?parts(Math.min(now,costEnd-1)).date:selectedDate;
  const blank = date => ({date, tokens:0, requests:0, priced:0, unpriced:0, usd:null});
  const firstDate = costPeriod
    ? (customRange ? parts(costStart).date : costPeriodDates(costPeriod, lastDate).start)
    : (customRange ? [shiftDays(lastDate, -364), parts(costStart).date].sort().at(-1) : shiftDays(lastDate, -364));
  const dayCount = Math.round((Date.parse(lastDate) - Date.parse(firstDate)) / DAY) + 1;
  const daily = Array.from({length:dayCount}, (_, i) => blank(shiftDays(firstDate, i)));
  const byDate = new Map(daily.map(p=>[p.date,p]));
  const hourly = Array.from({length:24},(_,hour)=>({...blank(selectedDate),hour}));
  const add = (p,r) => {p.tokens+=r.input+r.output;p.requests++;if(Number.isFinite(r.usd)&&r.usd>=0){p.usd=(p.usd??0)+r.usd;p.priced++;}else p.unpriced++;};
  // Leave a full day on either side for local offsets. Only format
  // timestamps that can contribute to the calendar or selected hour.
  const earliest = Math.min(Date.parse(firstDate), Date.parse(selectedDate)) - DAY;
  const latest = Math.max(Date.parse(lastDate), Date.parse(selectedDate)) + 2 * DAY;
  let minute, local;
  const seen = new Set();
  for(const r of requests){
    if(seen.has(r.id)||!Number.isFinite(r.at)||r.at>now||!Number.isSafeInteger(r.input)||r.input<0||!Number.isSafeInteger(r.output)||r.output<0||model&&(r.model||'未识别模型')!==model)continue;
    seen.add(r.id);if(customRange&&(r.at<costStart||r.at>=costEnd))continue;
    if (r.at < earliest || r.at >= latest) continue;
    const bucket = Math.floor(r.at / 60000);
    if (bucket !== minute) {minute = bucket; local = parts(r.at);}
    const p=local,date=p.date,day=byDate.get(date);if(day)add(day,r);
    if(date===selectedDate)add(hourly[Number(p.hour)],r);
  }
  const months=new Map();
  for(const day of daily){const key=day.date.slice(0,7);if(!months.has(key))months.set(key,blank(key));const m=months.get(key);m.tokens+=day.tokens;m.requests+=day.requests;m.priced+=day.priced;m.unpriced+=day.unpriced;if(day.usd!=null)m.usd=(m.usd??0)+day.usd;}
  const hours = costPeriod === 'day' && customRange
    ? hourly.slice(Number(parts(costStart).hour), Number(parts(costEnd - 1).hour) + 1)
    : hourly;
  return {currency:'USD',today,selectedDate,period:costPeriod,customRange,rangeStart:costStart??null,rangeEnd:costEnd??null,daily,hourly:hours,monthly:costPeriod||customRange?[...months.values()]:[...months.values()].slice(-12)};
}
