import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareDependency } from './prepare-dependency.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let source = process.env.GROVEDOM_LEXBOR_SOURCE;
const sysroot = process.env.GROVEDOM_WASI_SYSROOT;
const builtins = process.env.GROVEDOM_WASM_BUILTINS;
const build = resolve(process.env.GROVEDOM_WASM_BUILD_DIR ?? join(root, 'build/wasm'));
const compiler = process.env.CC ?? 'clang';
const profileGrowth = process.env.GROVEDOM_WASM_PROFILE_GROWTH === '1';
const profile = process.env.GROVEDOM_PROFILE === '1';
const profileStack = process.env.GROVEDOM_WASM_PROFILE_STACK === '1';
const stripDebug = !profile && !profileGrowth && !profileStack;
const optimize = process.env.GROVEDOM_OPT_LEVEL ?? '3';
const lto = process.env.GROVEDOM_LTO ?? 'thin';
const jobs = process.env.GROVEDOM_BUILD_JOBS ?? '2';
if (!/^[1-9][0-9]*$/.test(jobs)) throw new Error('Expected a positive build job count.');
if (!['2', '3', 's'].includes(optimize) || !['off', 'thin', 'full'].includes(lto)) throw new Error('Expected optimization level 2, 3, or s and LTO off, thin, or full.');
const flags = lto === 'off' ? [] : [`-flto=${lto}`];
const features = [...new Set((process.env.GROVEDOM_WASM_FEATURES ?? '').split(',').map(value => value.trim()).filter(Boolean))];
const supportedFeatures = new Set(['bulk-memory', 'simd128', 'relaxed-simd', 'tail-call', 'nontrapping-fptoint']);
if (features.some(feature => !supportedFeatures.has(feature))) throw new Error('Unsupported Wasm feature; expected bulk-memory, simd128, relaxed-simd, tail-call, or nontrapping-fptoint.');
const initialPages = Number(process.env.GROVEDOM_WASM_INITIAL_PAGES ?? 16);
const stackBytes = Number(process.env.GROVEDOM_WASM_STACK_BYTES ?? 32768);
if (!Number.isSafeInteger(stackBytes) || stackBytes < 16384 || stackBytes % 16 !== 0) throw new Error('Wasm stack bytes must be at least 16384 and aligned to 16.');
if (!Number.isInteger(initialPages) || initialPages < 1 || initialPages > 32768 || stackBytes >= initialPages * 65536) throw new Error('Initial Wasm pages must fit the stack and be between 1 and 32768.');
const dependency = JSON.parse(readFileSync(join(root, 'native/dependency.json'), 'utf8'));
if (!process.env.TMPDIR) throw new Error('Set TMPDIR to a disk-backed temporary directory.');
source = prepareDependency(source, build, join(root, 'native/dependency.json'));
if (!sysroot || !existsSync(sysroot) || !builtins || !existsSync(builtins)) throw new Error('Set GROVEDOM_WASI_SYSROOT and GROVEDOM_WASM_BUILTINS to existing Wasm runtime libraries. No toolchain is installed by this script.');
mkdirSync(build, { recursive: true });
function run(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit', env: process.env });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed (${result.status ?? result.signal}).`);
}
function compilerTool(name) {
  const result = spawnSync(compiler, [`--print-prog-name=${name}`], { encoding: 'utf8' });
  if (result.error || result.status !== 0 || !result.stdout.trim()) throw new Error(`Cannot resolve ${name} from the compiler.`);
  return result.stdout.trim();
}
const lexborBuild = join(build, 'lexbor');
// Apply target features to Lexbor as well as the kernel and LTO link. A feature
// advertised by a prebuilt libc does not enable code generation in our sources.
const target = ['--target=wasm32-wasi', `--sysroot=${resolve(sysroot)}`, ...features.map(feature => `-m${feature}`)];
run('cmake', ['-S', resolve(source), '-B', lexborBuild, '-G', 'Ninja',
  ...(lto !== 'off' ? [`-DCMAKE_AR=${compilerTool('llvm-ar')}`, `-DCMAKE_RANLIB=${compilerTool('llvm-ranlib')}`] : []),
  '-DCMAKE_SYSTEM_NAME=Generic', '-DCMAKE_SYSTEM_PROCESSOR=wasm32', '-DCMAKE_TRY_COMPILE_TARGET_TYPE=STATIC_LIBRARY',
  `-DCMAKE_C_COMPILER=${compiler}`, '-DCMAKE_BUILD_TYPE=Release',
  `-DCMAKE_C_FLAGS=${[...target, ...flags, '-fvisibility=hidden'].join(' ')}`, '-DCMAKE_C_FLAGS_RELEASE=-O3 -DNDEBUG',
  '-DLEXBOR_BUILD_SHARED=OFF', '-DLEXBOR_BUILD_STATIC=ON', '-DLEXBOR_WITHOUT_THREADS=ON',
  '-DLEXBOR_BUILD_TESTS=OFF', '-DLEXBOR_BUILD_EXAMPLES=OFF', '-DLEXBOR_BUILD_UTILS=OFF', '-DLEXBOR_BUILD_BENCHMARKS=OFF']);
run('cmake', ['--build', lexborBuild, '--target', 'lexbor_static', '--parallel', jobs]);
const exports = ['gk_init', 'gk_new', 'gk_dispose', 'gk_delete', 'gk_input', 'gk_transfer', 'gk_scratch', 'gk_parse', 'gk_parse_xml',
  'gk_query', 'gk_read', 'gk_observe', 'gk_traverse', 'gk_until', 'gk_edit', 'gk_execute', 'gk_stats', 'gk_error_code', 'gk_error_message'];
const output = join(build, profileGrowth ? 'grovedom-growth.wasm' : 'grovedom.wasm');
run(compiler, [...target, ...flags, '-std=c11', `-O${optimize}`, '-Wall', '-Wextra', '-fvisibility=hidden', '-nostartfiles', '-nodefaultlibs',
  '-I', join(source, 'source'), join(root, 'native/wasm-memory.c'), ...['kernel', 'memory', 'nodes', 'query', 'serialize', 'attributes', 'mutate', 'selector-values', 'html-select'].map(name => join(root, 'native', name + '.c')), join(root, 'native/xml.c'), join(root, 'native/selectors.c'), join(lexborBuild, 'liblexbor_static.a'),
  ...(profileGrowth ? ['-DGROVEDOM_PROFILE_GROWTH', join(root, 'native/wasm-growth.c'), '-Wl,--wrap=sbrk', '-Wl,--export=gk_parse_profile'] : []),
  ...(profile ? ['-DGROVEDOM_PROFILE', join(root, 'native/profile.c'), ...['snapshot', 'name', 'count', 'reset', 'probe'].map(name => `-Wl,--export=gk_profile_${name}`)] : []),
  `-Wl,--threads=${jobs}`, '-Wl,--gc-sections', ...(stripDebug ? ['-Wl,--strip-debug'] : []), '-Wl,--no-entry', '-Wl,--export-memory', '-Wl,--stack-first', `-Wl,-z,stack-size=${stackBytes}`,
  ...(profileStack ? ['-Wl,--export=__stack_pointer', '-Wl,--export=__stack_low', '-Wl,--export=__stack_high'] : []),
  `-Wl,--initial-memory=${initialPages * 65536}`, '-Wl,--max-memory=2147483648',
  ...exports.map(name => `-Wl,--export=${name}`), '-lc', '-lm', resolve(builtins), '-o', output]);
// Reject accidental libc I/O dependencies instead of supplying syscall stubs.
const allowedImports = new Set([...(profile ? ['profile_now'] : []), ...(profileGrowth ? ['growth_now', 'growth_sample'] : [])]);
const linked = new WebAssembly.Module(readFileSync(output));
const unexpected = WebAssembly.Module.imports(linked)
  .filter(value => value.module !== 'env' || value.kind !== 'function' || !allowedImports.has(value.name));
if (unexpected.length) throw new Error(`Unexpected Wasm imports: ${unexpected.map(value => `${value.module}.${value.name}`).join(', ')}`);
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
// Requested compiler flags do not describe the features of prebuilt libraries.
// Preserve the linked declaration separately; missing metadata means unknown.
const sections = WebAssembly.Module.customSections(linked, 'target_features');
const targetFeatures = sections.length ? [] : null;
for (const section of sections) {
  const bytes = new Uint8Array(section); let offset = 0;
  const unsigned = () => {
    let value = 0, shift = 0, byte;
    do {
      if (offset >= bytes.length || shift > 28) throw new Error('Invalid target_features metadata');
      byte = bytes[offset++]; value |= (byte & 127) << shift; shift += 7;
    } while (byte & 128);
    return value >>> 0;
  };
  const count = unsigned();
  for (let i = 0; i < count; i++) {
    const prefix = String.fromCharCode(bytes[offset++]), length = unsigned();
    if (!['+', '-'].includes(prefix) || length > bytes.length - offset) throw new Error('Invalid target_features metadata');
    targetFeatures.push(prefix + new TextDecoder().decode(bytes.subarray(offset, offset + length)));
    offset += length;
  }
}
writeFileSync(join(build, profileGrowth ? 'growth-build.json' : 'build.json'), JSON.stringify({ packageVersion: pkg.version, kernelRevision: dependency.revision, kernelSourceSha256: dependency.patchedTreeSha256 ?? dependency.sourceTreeSha256, initialPages, stackBytes, profileStack, profile, stripDebug, optimize, lto, features, targetFeatures }) + '\n');
writeFileSync(join(build, 'build-config.js'), `export const buildConfig = Object.freeze(${JSON.stringify({ initialPages, stackBytes, transferBytes: 16384 })});\n`);
console.log('Wasm prototype built. Reuse GROVEDOM_WASM_BUILD_DIR with GROVEDOM_BACKEND=wasm.');
