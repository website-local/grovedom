// GitHub-hosted Linux builders only. Downloads source/runtime libraries, not a compiler.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sourceFingerprint } from '../source-fingerprint.mjs';

const [target] = process.argv.slice(2);
assert(['native', 'wasm'].includes(target), 'Pass native or wasm');
assert(process.env.RUNNER_TEMP && process.env.GITHUB_ENV, 'Requires GitHub runner paths');
const root = resolve(process.env.RUNNER_TEMP, 'grovedom');
mkdirSync(root, { recursive: true });
const dependency = JSON.parse(readFileSync('native/dependency.json'));
const toolchain = JSON.parse(readFileSync('native/toolchain.json'));
function download(url, file, sha256) {
  execFileSync('curl', ['--fail', '--location', '--silent', '--show-error', '--retry', '3', url, '--output', file], { stdio: 'inherit' });
  if (sha256) assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), sha256, 'Download checksum');
  execFileSync('tar', ['-xzf', file, '-C', root], { stdio: 'inherit' });
}
download(dependency.archive, join(root, 'lexbor.tar.gz'));
const source = join(root, `lexbor-${dependency.revision}`);
assert.equal(sourceFingerprint(source), dependency.sourceTreeSha256, 'Lexbor source fingerprint');
const values = {
  TMPDIR: root, TMP: root, TEMP: root,
  GROVEDOM_LEXBOR_SOURCE: source,
  GROVEDOM_BUILD_DIR: join(root, 'native'),
  GROVEDOM_WASM_BUILD_DIR: join(root, 'wasm'),
  GROVEDOM_FAULT_BUILD_DIR: join(root, 'faults'),
};
if (target === 'wasm') {
  const wasi = toolchain.wasiSdk;
  const release = `https://github.com/WebAssembly/wasi-sdk/releases/download/${wasi.release}/`;
  download(release + wasi.sysroot.archive, join(root, 'wasi.tar.gz'), wasi.sysroot.sha256);
  download(release + wasi.builtins.archive, join(root, 'builtins.tar.gz'), wasi.builtins.sha256);
  values.GROVEDOM_WASI_SYSROOT = join(root, `wasi-sysroot-${wasi.version}`);
  values.GROVEDOM_WASM_BUILTINS = join(root, `libclang_rt.builtins-wasm32-wasi-${wasi.version}/libclang_rt.builtins-wasm32.a`);
}
appendFileSync(process.env.GITHUB_ENV, Object.entries(values).map(([key, value]) => `${key}=${value}\n`).join(''));
