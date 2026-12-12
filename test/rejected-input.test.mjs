import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {saveRejectedInput} from '../src/rejected-input.mjs';

test('unsent input is recoverable by chat, with text retained when an embedded attachment is too large',t=>{
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'cm-unsent-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
  const text={type:'text',text:'原文\n下一行'},image={type:'localImage',path:'fixture.png'};
  assert.equal(saveRejectedInput(home,'../../escape',[text]),null);
  const first=saveRejectedInput(home,id,[text,image]);
  assert.equal(first.partial,false);
  assert.deepEqual(JSON.parse(fs.readFileSync(first.file,'utf8')),{threadId:id,partial:false,input:[text,image]});
  const oversized={type:'image',url:'x'.repeat(16*1024*1024)};
  const second=saveRejectedInput(home,other,[oversized,text]);
  assert.equal(second.partial,true);
  assert.deepEqual(JSON.parse(fs.readFileSync(second.file,'utf8')).input,[text]);
  assert.ok(fs.existsSync(first.file));
});
