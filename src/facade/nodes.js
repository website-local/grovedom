import { alive, invalidateReads, empty } from './common.js';
export function createNodes(kernel, operations, isSelection, selection) {
    const { flush, read, edit, enqueue, attributes, attributeValue } = operations;
    const observeAttribute = Object.hasOwn(kernel, 'observeAttribute') ? kernel.observeAttribute : null;
    function nodeIds(record) {
        if (record.ids) return record.ids;
        const ids = new Uint32Array(1);
        ids[0] = record.id;
        return record.ids = ids;
    }
    function rawAxis(node, axis) {
        const record = node._state, { state } = record;
        flush(state);
        const result = kernel.traverseNode(state.owner, record.id, axis);
        return result.length ? wrap(state, result[0]) : null;
    }
    function rawChild(node, operation) {
        const record = node._state, { state } = record;
        const id = read(state, record.id, operation);
        return id ? wrap(state, id) : null;
    }
    // Callers validate liveness before wrapping. Iteration and callbacks recheck
    // after user code; synchronous reads/traversals already validate the owner.
    function wrap(state, id) {
        let node = state.wrappers.get(id);
        if (!node) {
            node = Object.freeze(new NodeHandle(state, id));
            state.wrappers.set(id, node);
        }
        return node;
    }
    // `index()` passes the length it already observed so array getters keep their order.
    function arrayInputIds(state, input, length) {
        const ids = new Uint32Array(length);
        for (let i = 0; i < input.length; i++) {
            const node = input[i];
            if (!(node instanceof NodeHandle) || node._state.state !== state)
                throw new TypeError('Expected nodes from this document');
            ids[i] = node._state.id;
        }
        return ids;
    }
    function inputIds(state, input) {
        if (input instanceof NodeHandle || isSelection(input)) {
            const value = input._state;
            alive(value.state);
            if (value.state !== state)
                throw new TypeError('Nodes belong to another document');
            return nodeIds(value);
        }
        if (Array.isArray(input)) {
            const ids = new Uint32Array(input.length);
            for (let i = 0; i < input.length; i++) {
                const node = input[i];
                if (!(node instanceof NodeHandle) || node._state.state !== state)
                    throw new TypeError('Expected nodes from this document');
                ids[i] = node._state.id;
            }
            return ids;
        }
        throw new TypeError('Expected a selector, node handle, or selection');
    }
    function callbackIds(state, node) {
        const record = node._state;
        alive(state);
        // Borrow this only for the immediate read/enqueue. Reacquire after calling
        // user code (including string coercion), which can reenter another callback.
        const ids = state.callbackIds ??= new Uint32Array(1);
        ids[0] = record.id;
        return ids;
    }
    function attributeCallback(target, state, name, value) {
        alive(state);
        const ids = target._state.ids;
        let elements, nextElement = 0, end = 0;
        let previousId = 0, previousValue;
        for (let i = 0, length = ids.length; i < length; i++) {
            const id = ids[i];
            const old = previousId
                ? observeAttribute(state.owner, previousId, previousValue, id, name)
                : read(state, id, 1, name);
            previousId = 0;
            // Node kinds are fixed, but earlier callbacks can change later values.
            // Filter only after a miss. Up to 4096 IDs fit the Wasm transfer area.
            if (old === undefined && i >= end && length - i >= 32) {
                end = Math.min(i + 4096, length);
                const batch = i === 0 && end === length ? ids
                    : new Uint32Array(ids.buffer, ids.byteOffset + i * Uint32Array.BYTES_PER_ELEMENT, end - i);
                elements = kernel.query(state.owner, '*', batch, true);
                alive(state);
                nextElement = 0;
            }
            if (i < end) {
                // The universal filter preserves order and repeated elements.
                if (elements[nextElement] !== id) continue;
                nextElement++;
            } else if (old === undefined && read(state, id, 6) !== 1)
                continue;
            const node = wrap(state, id);
            const next = value.call(node, i, old);
            const text = next === null ? null : String(next);
            alive(state);
            // Only pair a short write with the next live read when the callback
            // and string conversion left no earlier commands to apply.
            if (observeAttribute && i + 1 < length && !state.direct && !state.wordLength &&
                name.length + (text?.length ?? 0) <= 128) {
                invalidateReads(state);
                previousId = id;
                previousValue = text;
            } else {
                const one = length === 1 ? ids : callbackIds(state, node);
                enqueue(state, one, text === null ? 2 : 1, name, text ?? '');
            }
        }
        return target;
    }
    function textCallback(target, state, value) {
        return target.each(function (i, node) {
            const next = value.call(node, i, read(state, node._state.id, 2));
            alive(state);
            if (typeof next === 'function')
                selection(state, nodeIds(node._state)).text(next);
            else if (next !== undefined) {
                const text = String(next);
                enqueue(state, callbackIds(state, node), 3, text);
            }
        });
    }
    // Share the traps across nodes. Each proxy retains only its node record.
    class AttributeHandler {
        record;
        constructor(record) { this.record = record; }
        get(_, name) {
            const { state, id } = this.record;
            return typeof name === 'string' ? liveAttribute(state, id, name) : undefined;
        }
        set(_, name, value) {
            enqueue(this.record.state, nodeIds(this.record), 1, String(name), String(value));
            return true;
        }
        deleteProperty(_, name) {
            enqueue(this.record.state, nodeIds(this.record), 2, String(name));
            return true;
        }
        has(_, name) {
            const { state, id } = this.record;
            return liveAttribute(state, id, String(name)) !== undefined;
        }
        ownKeys() {
            const { state, id } = this.record;
            const value = attributes(state, id);
            state.attributeSnapshot = { id, value };
            return Object.keys(value);
        }
        getOwnPropertyDescriptor(_, name) {
            const { state, id } = this.record;
            const value = liveAttribute(state, id, String(name));
            return value === undefined ? undefined : { configurable: true, enumerable: true, writable: true, value };
        }
    }
    class NodeHandle {
        // Keep the shared state/ids fields in the same order as selection
        // records. These direct properties are unsupported internals. Materialize
        // a stable array only when an API needs one.
        constructor(state, id) {
            this._state = { state, ids: null, id, dataType: undefined, attribs: null };
        }
        get name() { const { state, id } = this._state; return read(state, id, 5); }
        get type() {
            const { state, id } = this._state;
            const type = read(state, id, 6);
            if (type === 1) {
                if (state.xml)
                    return 'tag';
                const name = read(state, id, 5);
                return name === 'script' || name === 'style' ? name : 'tag';
            }
            switch (type) {
                case 3: return 'text';
                case 4: return 'cdata';
                case 7: case 10: return 'directive';
                case 8: return 'comment';
                case 9: case 11: return 'root';
            }
        }
    }
    const originalName = Object.getOwnPropertyDescriptor(NodeHandle.prototype, 'name').get;
    Object.defineProperties(NodeHandle.prototype, {
        name: { get: originalName, set(value) { const record = this._state; edit(record.state, 11, nodeIds(record), empty, String(value)); } },
        tagName: { get: originalName, set(value) { this.name = value; } },
        nodeType: { get() { const { state, id } = this._state; const type = read(state, id, 6); return type === 11 ? 9 : type; } },
        parent: { get() { return rawAxis(this, 10); } },
        parentNode: { get() { return this.parent; } },
        next: { get() { return rawAxis(this, 11); } },
        nextSibling: { get() { return this.next; } },
        prev: { get() { return rawAxis(this, 12); } },
        previousSibling: { get() { return this.prev; } },
        children: { get() {
            const record = this._state, { state } = record;
            flush(state);
            const ids = kernel.traverse(state.owner, nodeIds(record), 3);
            const length = ids.length, children = new Array(length);
            for (let i = 0; i < length; i++) children[i] = wrap(state, ids[i]);
            return children;
        } },
        childNodes: { get() { return this.children; } },
        firstChild: { get() { return rawChild(this, 13); } },
        lastChild: { get() { return rawChild(this, 14); } },
        data: {
            get() { const { state, id } = this._state; const value = state.data.get(id); return value === undefined ? read(state, id, 8) : value; },
            set(value) {
                const record = this._state, { state } = record, ids = nodeIds(record);
                // Kind is immutable, including across element renames. Learn it
                // only on this path, but preserve the pre-coercion observation.
                if (record.dataType === undefined) record.dataType = read(state, ids, 6);
                else flush(state);
                if (record.dataType === 1) state.data.set(ids[0], value);
                else edit(state, 12, ids, empty, String(value));
            },
        },
        attribs: { get() {
                const data = this._state, { state, id } = data;
                if (read(state, id, 6) !== 1)
                    return undefined;
                if (!data.attribs)
                    data.attribs = new Proxy({}, new AttributeHandler(data));
                return data.attribs;
            } },
    });
    function liveAttribute(state, id, name) {
        // Only one private enumeration snapshot is retained per document. Every
        // queued or immediate mutation invalidates it before any later read.
        // Disposal clears it too, so a miss reaches read's liveness check.
        const snapshot = state.attributeSnapshot;
        if (snapshot?.id === id && Object.hasOwn(snapshot.value, name))
            return snapshot.value[name];
        return read(state, id, 1, name);
    }
    return { NodeHandle, wrap, inputIds, arrayInputIds, nodeIds, attributeCallback, textCallback };
}
