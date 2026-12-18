import {test} from 'node:test';
import assert from 'node:assert/strict';
import {smoothQuotaChart} from '../src/core/quota-smoothing.mjs';
test('smoothing weights costs by percentage and preserves original hover values',()=>{
 const chart={points:[{x:1,y:1,costUSD:1,quotaPP:1,series:'a',segment:'a1'},{x:2,y:3,costUSD:9,quotaPP:3,series:'a',segment:'a1'},{x:3,y:20,costUSD:20,quotaPP:1,series:'a',segment:'a2'},{x:4,y:50,costUSD:50,quotaPP:1,series:'b',segment:'b1'}]};
 const result=smoothQuotaChart(chart,3);assert.equal(result.points[1].y,2.5);assert.equal(result.points[1].rawY,3);assert.equal(result.points[2].y,20);assert.equal(result.points[3].y,50);assert.equal(chart.points[1].y,3);assert.equal(smoothQuotaChart(chart,0),chart);
});
test('smoothing limits its window and rejects unsupported options',()=>{
 const result=smoothQuotaChart({points:[0,3,6,9].map((y,x)=>({x,y,series:'a'}))},3);
 assert.equal(result.points[3].y,6);assert.throws(()=>smoothQuotaChart({points:[]},4),/Invalid smoothing/);
});

test('seven-point median borrows neighbours only inside a continuous run',()=>{
 const chart={points:[1.96,.026,.14,.16,.19,.18,.16,2.7].map((y,x)=>({x,y,segment:x<7?'a':'b'}))};
 const {points}=smoothQuotaChart(chart,7);
 assert.equal(points[0].y,.16);assert.equal(points[0].rawY,1.96);
 assert.equal(points[7].y,2.7);assert.equal(points[7].windowSize,1);
});

test('cycle balance smoothing keeps endpoints, constant slopes and separate segments',()=>{
 const chart={comparison:[],points:[90,80,70,60,5].map((y,x)=>({x,y,segment:x===4?'b':'a'}))};
 assert.deepEqual(smoothQuotaChart(chart,5).points.map(p=>p.y),[90,80,70,60,5]);
});
