import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const local = path.join(process.env.CARGO_HOME || path.join(os.homedir(), '.cargo'), 'bin', process.platform === 'win32' ? 'rustc.exe' : 'rustc');
const rustc = process.env.RUSTC || (fs.existsSync(local) ? local : 'rustc');
const result = spawnSync(rustc, ['--edition=2021', '--target=wasm32-unknown-unknown', '--crate-type=cdylib',
  '-Copt-level=3', '-Cpanic=abort', '-Cstrip=symbols', 'rust/statistics.rs', '-o', 'src/statistics.wasm'],
  {cwd: repo, stdio: 'inherit', windowsHide: true});
if (result.status !== 0) throw Error('Install Rust and run rustup target add wasm32-unknown-unknown before rebuilding statistics.', {cause: result.error});
