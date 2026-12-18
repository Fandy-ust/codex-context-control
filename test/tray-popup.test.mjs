import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createTrayPopup,trayAnchor} from '../desktop/tray-popup.mjs';

test('use the clicked display for forwarded icons, including empty Explorer bounds',()=>{
  const bounds={x:100,y:500,width:24,height:24};
  assert.deepEqual(trayAnchor(bounds,{x:101,y:502}),{x:112,y:500,forwarded:false});
  for(const rect of [bounds,{x:0,y:0,width:0,height:0}]){
    assert.deepEqual(trayAnchor(rect,{x:-55,y:45}),{x:-55,y:45,forwarded:true});
  }
});

function fixture(t){
  t.mock.timers.enable({apis:['setTimeout','Date']});
  const win=Object.assign(new EventEmitter(),{
    visible:false,focused:false,attempts:0,
    show(){this.visible=true;},
    focus(){this.focused=true;this.attempts++;},
    hide(){this.visible=this.focused=false;this.emit('hide');},
    blur(){this.focused=false;this.emit('blur');},
    isVisible(){return this.visible;},isFocused(){return this.focused;}
  });
  const popup=createTrayPopup({win,place(){},now:()=>Date.now()});
  return {win,popup,tick:ms=>t.mock.timers.tick(ms)};
}
test('forwarded click survives duplicate notification and focus handoff once',t=>{
  const {win,popup,tick}=fixture(t);
  popup.toggle({forwarded:true});
  win.blur();tick(40);popup.toggle({forwarded:true});
  assert.ok(win.visible);
  tick(310);
  assert.ok(win.focused);win.blur();tick(150);assert.ok(win.visible);win.focus();
  win.blur();assert.ok(!win.visible);
});
test('explicit dismissal cancels pending focus even across reopen',t=>{
  const {win,popup,tick}=fixture(t);
  popup.toggle({forwarded:true});tick(200);popup.toggle({forwarded:true});
  assert.ok(!win.visible);
  popup.toggle({forwarded:true});win.blur();tick(150);
  assert.equal(win.attempts,2);
  win.hide();tick(500);assert.equal(win.attempts,2);
});
test('native blur closes immediately except during slider interaction',t=>{
  const {win,popup}=fixture(t);
  popup.toggle({forwarded:false});win.blur();assert.ok(!win.visible);
  popup.toggle({forwarded:false});popup.interaction(true);win.blur();
  assert.ok(win.visible);popup.interaction(false);assert.ok(!win.visible);
});
test('retry denied activation once and cancel on window destruction',t=>{
  const {win,popup,tick}=fixture(t);
  win.focus=()=>{win.attempts++;};
  popup.toggle({forwarded:true});tick(1000);
  assert.equal(win.attempts,2);
  assert.ok(win.visible);
  popup.toggle({forwarded:true});
  assert.ok(!win.visible);
  popup.toggle({forwarded:true});
  win.emit('closed');tick(1000);
  assert.equal(win.attempts,3);
});
