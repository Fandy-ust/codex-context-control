import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {installQueueCLI,installedHookCommand,removeQueueCLI} from '../src/cli-launcher.mjs';
import {editOwnedHook,editOwnedHooks} from '../src/hooks.mjs';
import {contextReminderCommand,CONTEXT_REMINDER_EVENTS} from '../src/context-reminders.mjs';

for(const platform of ['win32','darwin'])test(platform+' migration preserves hook positions and definitions through another upgrade',t=>{
  const home=fs.mkdtempSync(path.join(os.tmpdir(),"cm test's-"));
  t.after(()=>fs.rmSync(home,{force:true,recursive:true}));
  const file=path.join(home,'hooks.json');
  const group=command=>({hooks:[{type:'command',command}]});
  const events=['Stop',...CONTEXT_REMINDER_EVENTS];
  fs.writeFileSync(file,JSON.stringify({hooks:Object.fromEntries(events.map(event=>[event,[group('before'),group('legacy'),group('after')]]))}));
  const update=(version,previousCommand)=>{
    const codeRoot=path.join(home,'versions',version);
    const cli=installQueueCLI({home,platform,node:path.join(codeRoot,'node'),codeRoot});
    const command=installedHookCommand(home,'hook',platform);
    editOwnedHook({file,home,command,previousCommand});
    editOwnedHooks({file,home,command:contextReminderCommand({home,platform}),previousCommand,events:CONTEXT_REMINDER_EVENTS});
    assert.ok(fs.readFileSync(cli,'utf8').includes(version));
    return fs.readFileSync(file,'utf8');
  };
  const first=update('build-one','legacy');
  assert.equal(update('build-two'),first);
  for(const event of events){
    const groups=JSON.parse(first).hooks[event];
    assert.deepEqual(groups.map(g=>g.hooks[0].command),['before',installedHookCommand(home,event==='Stop'?'hook':'reminder-hook',platform),'after']);
  }
  assert.doesNotMatch(first,/build-one|build-two|versions/);
  assert.equal(fs.existsSync(path.join(home,'config.toml')),false);
  removeQueueCLI(home,platform);
});
