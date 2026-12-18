// Display only. Each continuous run has independent edges.
export function smoothQuotaChart(chart,window=0){
 if(![0,3,5,9,7].includes(window))throw Error('Invalid smoothing window');
 if(!window)return chart;
 const runs=new Map(),points=[];
 for(const p of chart.points){
  const key=JSON.stringify([p.series,p.segment]);
  let run=runs.get(key);
  if(!run||p.x<run.at(-1).x){run=[];runs.set(key,run);}
  points.push({p,run,index:run.length});
  run.push(p);
 }
 const visible=points.map(({p,run,index})=>{
  // Use a full neighbourhood where possible, including at a segment start.
  const from=window===7?Math.max(0,Math.min(index-3,run.length-7)):Math.max(0,index-window+1);
  // Center balance averages so a steady burn stays at its measured level.
  // Endpoints remain exact. Never shift the latest remaining quota backwards.
  const radius=Math.min(Math.floor(window/2),index,run.length-index-1);
  const values=chart.comparison&&window!==7
    ?run.slice(index-radius,index+radius+1)
    :run.slice(from,window===7?from+7:index+1);
  let y=p.y;
  if(window===7){
   if(values.length>=3){
    const sorted=values.map(v=>v.y).sort((a,b)=>a-b);
    y=(sorted[Math.floor((values.length-1)/2)]+sorted[Math.floor(values.length/2)])/2;
   }
  }else if(values.every(v=>Number.isFinite(v.costUSD)&&v.quotaPP>0)){
   y=values.reduce((n,v)=>n+v.costUSD,0)/values.reduce((n,v)=>n+v.quotaPP,0);
  }else y=values.reduce((n,v)=>n+v.y,0)/values.length;
  return {...p,rawY:p.y,y,windowSize:window===7&&values.length<3?1:values.length};
 });
 return {...chart,points:visible,...(chart.yLabel==='USD / 1%'?{yMax:costScale(visible)}:{})};
}

export function costScale(points){
 const peak=points.reduce((m,p)=>Math.max(m,p.y),0);
 if(!peak)return 0.0001;
 const unit=10**Math.floor(Math.log10(peak/4));
 return 4*unit*Math.ceil(peak/(4*unit));
}

export function costStats(points){
 let usd=0,pp=0;
 for(const p of points){usd+=p.costUSD;pp+=p.quotaPP;}
 return pp>0?{weightedUSD:usd/pp,sampleCount:points.length,totalPP:pp}:{};
}
