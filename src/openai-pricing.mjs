export const openaiPricePage='https://developers.openai.com/api/docs/pricing';
export const openaiPriceMarkdown=openaiPricePage+'.md';

const required=['short','long'].flatMap(band=>['input','cached input','30m write','output'].map(rate=>band+' context '+rate));
const normalize=value=>value.replace(/(\*\*|`)/g,'').replace(/\s+/g,' ').trim().toLowerCase();
const dollars=value=>/^\$\s*\d+(?:\.\d+)?$/.test(value)?Number(value.slice(1)):NaN;

function validScope(markdown,expected){
  const text=normalize(markdown);
  if(!/\b(?:prices?\s+)?per (?:1\s?m|1 million|1,000,000) tokens\b/.test(text))return false;
  // Verify both boundaries, even when the site switches between prose and symbols.
  const boundary=/(?:short context\s*:\s*(?:≤|<=)|up to)\s*(\d{1,3}(?:,\d{3})+|\d+)\s*(k?) input tokens\b.{0,120}?(?:long context\s*:\s*>|above|more than)\s*(\d{1,3}(?:,\d{3})+|\d+)\s*(k?) input tokens\b/g;
  const tokens=(n,k)=>Number(n.replaceAll(',',''))*(k?1000:1);
  const matches=[...text.matchAll(boundary)];
  return matches.length>0&&matches.every(([,a,k,b,l])=>tokens(a,k)===expected&&tokens(b,l)===expected);
}

export function parseOpenAIPrices(markdown,longContextAbove){
  if(!validScope(markdown,longContextAbove))return null;
  const models=Object.create(null);
  let tier,columns=null,width;
  for(const line of markdown.split(/\r?\n/)){
    const text=line.trim();
    if(text.startsWith('#')){
      tier=/^#+ (standard|fast|flex|ultrafast)(?: pricing(?: data)?)?$/.exec(normalize(text))?.[1];
      columns=null;
      continue;
    }
    if(!tier||!text.includes('|'))continue;
    const cells=text.replace(/^\||\|$/g,'').split('|').map(cell=>cell.trim());
    const labels=cells.map(normalize);
    if(labels.includes('model')){
      width=labels.length;
      columns=['model',...required].map(label=>labels.indexOf(label));
      if(columns.some(i=>i<0||labels.lastIndexOf(labels[i])!==i))columns=null;
      continue;
    }
    if(!columns||cells.length!==width)continue;
    const id=cells[columns[0]].replace(/^`([^`]+)`$/,'$1');
    if(!/^[a-z][\w.-]*$/i.test(id)||Object.hasOwn(Object.prototype,id))continue;
    const rates=columns.slice(1).map(i=>dollars(cells[i]));
    if(!rates.every(Number.isFinite))continue;
    (models[id]??={})[tier]={short:rates.slice(0,4),long:rates.slice(4)};
  }
  return Object.fromEntries(Object.entries(models).filter(([,rates])=>rates.standard));
}
