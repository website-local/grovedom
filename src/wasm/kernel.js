import { createEncoder } from '../encoding.js';
import { buildConfig } from '../build-config.js';
// Portable transport. The host supplies byte decoding and optional diagnostic imports.
export function createWasmKernel(module, { heap = 'pool', poolSize = 8, poolMaxBytes = 16 * 1024 * 1024 } = {}, platform, inspect) {
    if (heap !== 'global' && heap !== 'document' && heap !== 'pool')
        throw new TypeError('Expected global, document, or pool Wasm heap.');
    const perDocument = heap !== 'global';
    const pooled = heap === 'pool';
    if (!Number.isSafeInteger(poolSize) || poolSize < 0 || !Number.isSafeInteger(poolMaxBytes) || poolMaxBytes < 0)
        throw new Error('Wasm pool limits must be nonnegative integers.');
    const pool = [];
    let poolBytes = 0;
    const encoder = createEncoder(), decoder = new TextDecoder();
    const empty = new Uint32Array();
    const ownerScope = {};
    let observer;
    function fail(code, message) { const error = new Error(message); error.code = code; throw error; }
    function instance() {
        const runtime = new WebAssembly.Instance(module, platform.imports).exports;
        platform.runtimeCreated?.(runtime);
        runtime.gk_init();
        return { ...runtime, scratch: runtime.gk_scratch() };
    }
    const shared = perDocument ? null : instance();
    function acquire() {
        if (!pool.length)
            return instance();
        const runtime = pool.pop();
        poolBytes -= runtime.memory.buffer.byteLength;
        return runtime;
    }
    function release(runtime) {
        const bytes = runtime.memory.buffer.byteLength;
        if (pooled && pool.length < poolSize && bytes <= poolMaxBytes - poolBytes) {
            pool.push(runtime);
            poolBytes += bytes;
        }
        else
            observer?.retire(runtime);
    }
    const registry = typeof FinalizationRegistry === "function" ? new FinalizationRegistry(held => {
        if (held.runtime) {
            held.runtime.gk_delete(held.pointer);
            if (pooled)
                release(held.runtime);
        }
        observer?.collected(held.observation);
    }) : null;
    function owner(value, allowClosed = false) {
        const state = value?._state;
        if (!state || state.scope !== ownerScope || state.handle !== value)
            fail('ERR_GROVEDOM_HANDLE', 'Invalid document owner');
        if (!state.pointer && !allowClosed)
            fail('ERR_GROVEDOM_DISPOSED', 'Document has been disposed');
        return state;
    }
    function cstring(runtime, pointer) {
        const bytes = new Uint8Array(runtime.memory.buffer);
        const end = bytes.indexOf(0, pointer);
        return decoder.decode(bytes.subarray(pointer, end < 0 ? bytes.length : end));
    }
    function check(state, result) {
        if (!result)
            fail(cstring(state.runtime, state.runtime.gk_error_code(state.pointer)), cstring(state.runtime, state.runtime.gk_error_message(state.pointer)));
        return result;
    }
    function views(state) {
        // Non-shared Wasm growth detaches the old buffer, making its view length zero.
        // This also detects growth by another document in the global heap. Borrowed
        // views never escape to callers; read memory.buffer only when refreshing them.
        if (!state.bytes?.length) {
            const buffer = state.runtime.memory.buffer;
            state.bytes = platform.bytes(buffer);
            state.words = new Uint32Array(buffer);
        }
    }
    // Callers reserve three bytes per UTF-16 code unit before taking views.
    function writeOperand(state, pointer, value) {
        if (value.length <= 128) {
            let i = 0;
            for (; i < value.length; i++) {
                const code = value.charCodeAt(i);
                if (code > 127) break;
                state.bytes[pointer + i] = code;
            }
            if (i === value.length) return i;
        }
        const destination = new Uint8Array(state.bytes.buffer, pointer, value.length * 3);
        return encoder.encodeInto(value, destination).written;
    }
    function input(state, value) {
        if (typeof value !== 'string')
            fail('ERR_GROVEDOM_ARGUMENT', 'Expected a UTF-8 encodable string');
        const runtime = state.runtime;
        const pointer = check(state, runtime.gk_input(state.pointer, value.length * 3));
        if (!value.length)
            return;
        views(state);
        runtime.gk_input(state.pointer, writeOperand(state, pointer, value));
    }
    function ids(state, value) {
        if (!(value instanceof Uint32Array) || !(value.buffer instanceof ArrayBuffer))
            fail('ERR_GROVEDOM_ARGUMENT', 'Expected an ordinary Uint32Array');
        const pointer = transfer(state, value.byteLength);
        views(state);
        state.words.set(value, pointer >>> 2);
        return pointer;
    }
    function transfer(state, length) {
        // Shared within one instance, only during a synchronous kernel call. Large
        // operations retain the existing document-owned, geometrically grown buffer.
        if (length > 0x7fffffff)
            fail('ERR_GROVEDOM_MEMORY', 'Transfer exceeds the Wasm memory limit');
        return length <= 16384 ? state.runtime.scratch : check(state, state.runtime.gk_transfer(state.pointer, length));
    }
    function result(state, pointer) {
        check(state, pointer);
        views(state);
        // Private wasm32 gd_result layout: kind, data pointer, length, scalar.
        const fields = state.words, offset = pointer >>> 2;
        const data = fields[offset + 1], length = fields[offset + 2];
        switch (fields[offset]) {
            case 0: return undefined;
            case 1: return platform.decode(state.bytes, data, length);
            case 2: return fields[offset + 3];
            case 3: return length ? fields.slice(data >>> 2, (data >>> 2) + length) : empty;
            case 4: return null;
            default: throw new Error('Invalid kernel result');
        }
    }
    const kernel = {
        configuration: { heap, initialPages: buildConfig.initialPages, stackBytes: buildConfig.stackBytes },
        createXML(html, flags) { return this.create(html, true, false, flags); },
        create(html, scripting, fragment, xmlFlags) {
            if (typeof scripting !== 'boolean' || typeof fragment !== 'boolean')
                fail('ERR_GROVEDOM_ARGUMENT', 'Expected parser flags');
            const runtime = shared ?? acquire(), pointer = runtime.gk_new();
            if (!pointer)
                fail('ERR_GROVEDOM_MEMORY', 'Owner allocation failed');
            // Establish mutable lifecycle fields before reads become hot. Clearing
            // one owner must not invalidate optimized reads on other live owners.
            const state = { runtime: null, pointer: 0, bytes: null, words: null, scope: ownerScope, handle: null };
            state.runtime = runtime;
            state.pointer = pointer;
            try {
                input(state, html);
                check(state, xmlFlags === undefined ? runtime.gk_parse(pointer, Number(scripting), Number(fragment)) : runtime.gk_parse_xml(pointer, xmlFlags));
            }
            catch (error) {
                runtime.gk_delete(pointer);
                if (perDocument)
                    release(runtime);
                throw error;
            }
            // Internal and unstable, including across patch releases. Retaining this
            // state retains its owner; mutation is outside the supported contract.
            const handle = Object.freeze({ _state: state });
            state.handle = handle;
            if (heap !== 'document' || observer) {
                const held = heap === 'document' ? {} : { runtime, pointer };
                if (observer)
                    held.observation = observer.create(handle, runtime);
                registry?.register(handle, held, handle);
            }
            return handle;
        },
        dispose(handle) {
            const state = owner(handle, true);
            if (!state.pointer)
                return;
            registry?.unregister(handle);
            observer?.dispose(handle);
            state.runtime.gk_delete(state.pointer);
            if (perDocument)
                release(state.runtime);
            state.pointer = 0;
            state.runtime = null;
            state.bytes = state.words = null;
        },
        query(handle, selector, roots, match) {
            const state = owner(handle);
            if (typeof match !== 'boolean')
                fail('ERR_GROVEDOM_ARGUMENT', 'Expected matching flag');
            input(state, selector);
            const pointer = ids(state, roots);
            return result(state, state.runtime.gk_query(state.pointer, pointer, roots.length, Number(match)));
        },
        matches(handle, selector, nodes) {
            const state = owner(handle);
            input(state, selector);
            let pointer, count;
            if (typeof nodes === 'number') {
                if (!Number.isInteger(nodes) || nodes < 0 || nodes > 0xffffffff)
                    fail('ERR_GROVEDOM_ARGUMENT', 'Expected a node ID');
                pointer = transfer(state, 4);
                views(state);
                state.words[pointer >>> 2] = nodes;
                count = 1;
            }
            else { pointer = ids(state, nodes); count = nodes.length; }
            return result(state, state.runtime.gk_query(state.pointer, pointer, count, 2));
        },
        read(handle, operation, nodes, name) {
            const state = owner(handle);
            if (!Number.isInteger(operation))
                fail('ERR_GROVEDOM_ARGUMENT', 'Expected read operation');
            if (operation === 1 || operation === 16)
                input(state, name);
            let pointer, count;
            if (typeof nodes === 'number') {
                if (!Number.isInteger(nodes) || nodes < 0 || nodes > 0xffffffff)
                    fail('ERR_GROVEDOM_ARGUMENT', 'Expected a node ID');
                pointer = transfer(state, 4);
                views(state);
                state.words[pointer >>> 2] = nodes;
                count = 1;
            }
            else {
                pointer = ids(state, nodes);
                count = nodes.length;
            }
            return result(state, state.runtime.gk_read(state.pointer, operation, pointer, count));
        },
        observe(handle, operation, nodes, name, words, payload) {
            const state = owner(handle);
            if (!(words instanceof Uint32Array) || !(words.buffer instanceof ArrayBuffer) ||
                !(payload instanceof Uint8Array) || !(payload.buffer instanceof ArrayBuffer))
                fail('ERR_GROVEDOM_ARGUMENT', 'Expected ordinary command and payload arrays');
            if (!Number.isInteger(operation))
                fail('ERR_GROVEDOM_ARGUMENT', 'Expected read operation');
            const scalar = typeof nodes === 'number';
            if (scalar ? !Number.isInteger(nodes) || nodes < 0 || nodes > 0xffffffff
                : !(nodes instanceof Uint32Array) || !(nodes.buffer instanceof ArrayBuffer))
                fail('ERR_GROVEDOM_ARGUMENT', 'Expected node IDs');
            if (operation !== 1 && operation !== 16)
                name = '';
            if (typeof name !== 'string')
                fail('ERR_GROVEDOM_ARGUMENT', 'Expected a UTF-8 encodable string');
            const count = scalar ? 1 : nodes.length;
            const pointer = transfer(state, words.byteLength + count * 4 + payload.byteLength + name.length * 3);
            const nodePointer = pointer + words.byteLength, payloadPointer = nodePointer + count * 4;
            const namePointer = payloadPointer + payload.byteLength;
            views(state);
            state.words.set(words, pointer >>> 2);
            if (scalar)
                state.words[nodePointer >>> 2] = nodes;
            else
                state.words.set(nodes, nodePointer >>> 2);
            state.bytes.set(payload, payloadPointer);
            const written = name.length ? writeOperand(state, namePointer, name) : 0;
            return result(state, state.runtime.gk_observe(state.pointer, pointer, words.length, payloadPointer, payload.byteLength, operation, nodePointer, count, namePointer, written));
        },
        observeAttribute(handle, previous, value, current, name) {
            const state = owner(handle);
            if (!Number.isInteger(previous) || previous < 0 || previous > 0xffffffff ||
                !Number.isInteger(current) || current < 0 || current > 0xffffffff)
                fail('ERR_GROVEDOM_ARGUMENT', 'Expected node IDs');
            if (typeof name !== 'string' || (value !== null && typeof value !== 'string'))
                fail('ERR_GROVEDOM_ARGUMENT', 'Expected an attribute name and string or null');
            // One six-word command header, its target and the next read ID.
            // The read borrows the same name bytes as the set/remove command.
            const pointer = transfer(state, 32 + (name.length + (value?.length ?? 0)) * 3);
            views(state);
            const words = state.words, offset = pointer >>> 2, payload = pointer + 32;
            const keyLength = writeOperand(state, payload, name);
            const valueLength = value === null ? 0 : writeOperand(state, payload + keyLength, value);
            words[offset] = value === null ? 2 : 1;
            words[offset + 1] = 1;
            words[offset + 2] = 0;
            words[offset + 3] = keyLength;
            words[offset + 4] = keyLength;
            words[offset + 5] = valueLength;
            words[offset + 6] = previous;
            words[offset + 7] = current;
            return result(state, state.runtime.gk_observe(state.pointer, pointer, 7, payload,
                keyLength + valueLength, 1, pointer + 28, 1, payload, keyLength));
        },
        traverse(handle, nodes, axis) {
            const state = owner(handle);
            if (!Number.isInteger(axis))
                fail('ERR_GROVEDOM_ARGUMENT', 'Expected traversal axis');
            const pointer = ids(state, nodes);
            return result(state, state.runtime.gk_traverse(state.pointer, pointer, nodes.length, axis));
        },
        traverseNode(handle, node, axis) {
            const state = owner(handle);
            if (!Number.isInteger(axis) || axis < 0 || axis > 0xffffffff)
                fail('ERR_GROVEDOM_ARGUMENT', 'Expected traversal axis');
            if (!Number.isInteger(node) || node < 0 || node > 0xffffffff)
                fail('ERR_GROVEDOM_ARGUMENT', 'Expected a node ID');
            const pointer = transfer(state, 4);
            views(state);
            state.words[pointer >>> 2] = node;
            return result(state, state.runtime.gk_traverse(state.pointer, pointer, 1, axis));
        },
        until(handle, nodes, axis, selector, stops) {
            const state = owner(handle);
            if (!Number.isInteger(axis))
                fail('ERR_GROVEDOM_ARGUMENT', 'Expected until axis');
            if (!(nodes instanceof Uint32Array) || !(nodes.buffer instanceof ArrayBuffer) ||
                !(stops instanceof Uint32Array) || !(stops.buffer instanceof ArrayBuffer))
                fail('ERR_GROVEDOM_ARGUMENT', 'Expected ordinary node arrays');
            input(state, selector);
            const pointer = transfer(state, nodes.byteLength + stops.byteLength);
            views(state);
            state.words.set(nodes, pointer >>> 2);
            state.words.set(stops, (pointer + nodes.byteLength) >>> 2);
            return result(state, state.runtime.gk_until(state.pointer, pointer, nodes.length, axis,
                pointer + nodes.byteLength, stops.length));
        },
        execute(handle, words, payload) {
            const state = owner(handle);
            if (!(words instanceof Uint32Array) || !(words.buffer instanceof ArrayBuffer) ||
                !(payload instanceof Uint8Array) || !(payload.buffer instanceof ArrayBuffer))
                fail('ERR_GROVEDOM_ARGUMENT', 'Expected ordinary command and payload arrays');
            const pointer = transfer(state, words.byteLength + payload.byteLength);
            views(state);
            state.words.set(words, pointer >>> 2);
            state.bytes.set(payload, pointer + words.byteLength);
            check(state, state.runtime.gk_execute(state.pointer, pointer, words.length, pointer + words.byteLength, payload.byteLength));
        },
        edit(handle, operation, nodes, other, text) {
            const state = owner(handle);
            if (!(nodes instanceof Uint32Array) || !(nodes.buffer instanceof ArrayBuffer) ||
                !(other instanceof Uint32Array) || !(other.buffer instanceof ArrayBuffer))
                fail('ERR_GROVEDOM_ARGUMENT', 'Expected ordinary node arrays');
            // Existing-node edits and sorting do not consume the input buffer.
            // Text edits still reset it, including when their new text is empty.
            const kind = operation & ~256;
            if (kind === 16 || kind === 17) {
                input(state, text);
                if (operation === kind && !other.length) {
                    // Class edits have one ID list and no return value.
                    const pointer = transfer(state, nodes.byteLength);
                    views(state);
                    if (nodes.length === 1) state.words[pointer >>> 2] = nodes[0];
                    else state.words.set(nodes, pointer >>> 2);
                    check(state, state.runtime.gk_edit(state.pointer, operation, pointer, nodes.length, 0, 0));
                    return;
                }
            } else if (kind === 1 || (kind >= 8 && kind <= 12))
                input(state, text);
            else if (typeof text !== 'string')
                fail('ERR_GROVEDOM_ARGUMENT', 'Expected a UTF-8 encodable string');
            const pointer = transfer(state, nodes.byteLength + other.byteLength);
            views(state);
            state.words.set(nodes, pointer >>> 2);
            state.words.set(other, (pointer + nodes.byteLength) >>> 2);
            return result(state, state.runtime.gk_edit(state.pointer, operation, pointer, nodes.length, pointer + nodes.byteLength, other.length));
        },
        trim() {
            for (const runtime of pool)
                observer?.retire(runtime);
            pool.length = 0;
            poolBytes = 0;
        },
    };
    observer = inspect?.({ kernel, shared, acquire, release, input, check, fail, heap, perDocument, pool, cstring,
        get poolBytes() { return poolBytes; } });
    return kernel;
}
