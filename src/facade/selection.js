import { alive, unsupported, empty, boolAttributes, singleMemberId } from './common.js';
import { parseStyle } from './style.js';
const readOnlyProperties = new Set(['type', 'nodeType', 'children', 'childNodes', 'parent', 'parentNode',
    'next', 'prev', 'nextSibling', 'previousSibling', 'firstChild', 'lastChild']);
const rawProperties = new Set(['name', 'data', 'attribs', ...readOnlyProperties]);
const derivedProperties = new Set(['nodeName', 'innerHTML', 'textContent', 'innerText']);
const urlSourceTags = new Set(['img', 'iframe', 'audio', 'video', 'source']);
const invalidAttributeName = /[\x20\t\r\n\f\0"'<>/=]/;
const whitespace = /\s/;
const whitespaceRun = /\s+/;
const excludedHTMLControl = /^(?:submit|image|reset|file)$/i;
const excludedXMLControl = /^(?:submit|image|reset|file)$/;
const checkableHTMLControl = /^(?:checkbox|radio)$/i;
const checkableXMLControl = /^(?:checkbox|radio)$/;
const lineBreak = /\r?\n/g;
const encodedSpace = /%20/g;
function filterIds(ids, wanted, include) {
    // Count first so a small retained result does not keep a full-size buffer.
    // IDs and the private set cannot change between these two passes.
    const length = ids.length;
    let count = 0;
    for (let i = 0; i < length; i++) if (wanted.has(ids[i]) === include) count++;
    if (!count) return empty;
    if (count === length) return ids;
    const result = new Uint32Array(count);
    for (let i = 0, next = 0; i < length; i++)
        if (wanted.has(ids[i]) === include) result[next++] = ids[i];
    return result;
}
// Only these setters need per-node closures. Keep scalar reads and writes
// from capturing their arguments on every call.
function setObjectAttribute(target, state, name, value) {
    return target.each(function () {
        if (this.nodeType === 1) state.api(this).attr(name, String(value));
    });
}
function htmlCallback(target, state, value) {
    return target.each(function (i, node) {
        const type = node.nodeType;
        if (type !== 1 && type !== 9 && type !== 11) return;
        const one = state.api(node);
        one.html(value.call(node, i, one.html()));
    });
}
// Methods retain selection snapshots. Helpers are bound once per facade.
export function createSelection(context) {
    const { kernel, entry, wrap, selection, inputIds, arrayInputIds, nodeIds, query, matches, flush, edit, NodeHandle, isSelection, attributes, attributeValue, enqueue, read, attributeCallback, textCallback, mapped, until, traverseUntil, classes, toggledClass, content, wrapping, data, removeData } = context;
    function extractItem(state, id, value, key, result) {
        if (typeof value === 'function') return value(wrap(state, id), key, result);
        const one = selection(state, Uint32Array.of(id));
        return typeof value === 'object' ? one.extract(value) : one.prop(value);
    }
    function extractStrings(state, ids, value) {
        let operation;
        if (value === 'textContent') operation = 17;
        else if (value === 'innerText') operation = 18;
        else {
            // Only batch properties whose getter is a plain attribute read.
            if (!value || invalidAttributeName.test(value) || value === 'value' ||
                value === 'tagName' || value === 'style' || value === 'outerHTML' ||
                rawProperties.has(value) || derivedProperties.has(value) ||
                (!state.xml && boolAttributes.has(value.toLowerCase())) ||
                (state.baseURI && (value === 'href' || value === 'src')) ||
                Object.getOwnPropertyDescriptor(Selection.prototype, 'prop')?.value !== prop ||
                Object.getOwnPropertyDescriptor(Selection.prototype, 'attr')?.value !== attr) return;
            operation = 16;
        }
        const output = [];
        for (let start = 0; start < ids.length; start += 256) {
            const end = Math.min(start + 256, ids.length);
            const batch = end - start === ids.length ? ids
                : new Uint32Array(ids.buffer, ids.byteOffset + start * Uint32Array.BYTES_PER_ELEMENT, end - start);
            const packed = read(state, batch, operation, value);
            if (packed === undefined) {
                // An embedded NUL or a large result affects only this chunk.
                const scalar = operation === 16 ? 1 : operation === 17 ? 2 : 9;
                for (let i = start; i < end; i++) {
                    const item = read(state, ids[i], scalar, value);
                    if (item !== undefined) output.push(item);
                }
            } else {
                // A final separator distinguishes one empty value from no values.
                const items = packed.split('\0');
                for (let i = 0; i < items.length - 1; i++) output.push(items[i]);
            }
        }
        return output;
    }
    // The first tag determines the getter. Cheerio reads text and searches
    // for options across the selection, but attributes come from its first node.
    function controlValue(state, ids, tag) {
        if (tag === 'textarea') return read(state, ids, 2);
        if (tag === 'select') {
            const roots = typeof ids === 'number' ? Uint32Array.of(ids) : ids;
            const selected = query(state, 'option:selected', roots);
            if (attributeValue(state, ids, 'multiple')) {
                const length = selected.length, values = new Array(length);
                for (let i = 0; i < length; i++) values[i] = read(state, selected[i], 2);
                return values;
            }
            return attributeValue(state, selected, 'value');
        }
        return tag === 'input' || tag === 'button' || tag === 'option' ? attributeValue(state, ids, 'value') : undefined;
    }
    function appendControl(state, id, tag, result) {
        if (tag !== 'input' && tag !== 'select' && tag !== 'textarea' && tag !== 'keygen') return;
        // Cheerio's :enabled ignores disabled on keygen and :button only
        // matches inputs among these four controls.
        if (tag !== 'keygen' && read(state, id, 1, 'disabled') !== undefined) return;
        const name = read(state, id, 1, 'name');
        if (!name) return;
        const type = read(state, id, 1, 'type');
        if (type) {
            if ((state.xml ? excludedXMLControl : excludedHTMLControl).test(type)) return;
            if (tag === 'input' && (state.xml ? type === 'button' : /^button$/i.test(type))) return;
            const checkable = state.xml ? checkableXMLControl : checkableHTMLControl;
            if (checkable.test(type) && read(state, id, 1, 'checked') === undefined) return;
        }
        const value = controlValue(state, id, tag) ?? '';
        if (Array.isArray(value)) {
            for (const item of value) result.push({ name, value: item.replace(lineBreak, '\r\n') });
        } else result.push({ name, value: value.replace(lineBreak, '\r\n') });
    }
    function setProperty(source, name, value) {
        const { state, ids } = entry(source);
        if (name === 'namespace')
            unsupported('Changing node namespaces is not supported.');
        if (readOnlyProperties.has(name))
            unsupported('Direct changes to node types or relations are not supported; use DOM mutation methods.');
        if (name === 'attribs')
            return source.each(function () {
                const record = this._state, one = nodeIds(record);
                // Reassigning the element's own live view is a no-op. Clearing
                // it first would also erase the replacement's source values.
                if (value && value === record.attribs) return;
                // Stored names can contain Unicode whitespace. removeAttr takes
                // a whitespace-delimited list; replacement deletes exact keys.
                for (const key of Object.keys(attributes(state, one) ?? {}))
                    enqueue(state, one, 2, key);
                if (value) state.api(this).attr(value);
            });
        if (name === 'tagName' || name === 'nodeName' || name === 'name') {
            edit(state, 11, ids, empty, String(value));
            return source;
        }
        if (name === 'innerHTML') return source.html(value);
        if (name === 'textContent' || name === 'innerText') return source.text(value);
        if (name === 'data')
            return source.each(function () {
                if (this.nodeType !== 1) return;
                const id = this._state.id;
                // Cheerio uses an attribute until a raw data property exists.
                // Replacements keep object identity, including explicit resets.
                if (state.data.has(id)) state.data.set(id, value);
                else state.api(this).attr(name, String(value));
            });
        // Ordinary properties use string values, including null/undefined from
        // callbacks. Boolean properties retain presence semantics.
        return source.attr(name, !state.xml && boolAttributes.has(name.toLowerCase()) ? value ? '' : null
            : value == null || typeof value === 'function' ? String(value) : value);
    }
    function setStyle(state, node, name, value, index, cache) {
        const one = state.api(node), current = one.attr('style');
        // A map getter may have replaced the attribute since the previous key.
        const style = cache && cache.text === current ? cache.style : parseStyle(current);
        // Inherited accessors can expose this object to a later map getter.
        let reusable = !(cache && !Object.hasOwn(style, name) && name in style);
        const next = typeof value === 'function' ? value.call(node, index, style[name]) : value;
        if (next === '') delete style[name];
        else if (next != null) {
            if (cache) {
                const item = String(next);
                // Coercion can install a setter after the first check.
                if (!Object.hasOwn(style, name) && name in style) reusable = false;
                style[name] = item;
            } else style[name] = String(next);
        }
        let text = '';
        for (const key in style) if (Object.hasOwn(style, key)) {
            const item = style[key];
            text += (text ? ' ' : '') + `${key}: ${item};`;
            // Reparse declarations whose serialized form can change their keys
            // or values. Ordinary declarations round-trip without another parse.
            if (cache && (!key || key.trim() !== key || key.includes(':') || key.includes(';') ||
                typeof item !== 'string' || !item || item.trim() !== item || item.includes(';'))) reusable = false;
        }
        one.attr('style', text);
        if (cache) { cache.text = reusable ? text : null; cache.style = style; }
    }
    class Selection {
        // Direct, unsupported internals; no compatibility promise between releases.
        constructor(state) { this._state = state; }
        get cheerio() { return '[cheerio object]'; }
        get length() { return entry(this).ids.length; }
        get(index) {
            if (index === undefined)
                return this.toArray();
            const { state, ids } = entry(this);
            if (!Number.isInteger(index))
                return undefined;
            if (index < 0)
                index += ids.length;
            return index >= 0 && index < ids.length ? wrap(state, ids[index]) : undefined;
        }
        toArray() {
            const { state, ids } = entry(this), length = ids.length;
            const result = new Array(length);
            for (let i = 0; i < length; i++) result[i] = wrap(state, ids[i]);
            return result;
        }
        *[Symbol.iterator]() {
            const { state, ids } = entry(this);
            for (let i = 0, length = ids.length; i < length; i++) {
                // A yield lets the caller dispose the document before resuming.
                alive(state);
                yield wrap(state, ids[i]);
            }
        }
        eq(index) {
            const { state, ids } = entry(this);
            index = Number(index);
            if (!Number.isInteger(index))
                return selection(state, empty, this);
            if (index < 0)
                index += ids.length;
            if (index < 0 || index >= ids.length) return selection(state, empty, this);
            return selection(state, state.fast ? ids[index] : ids.subarray(index, index + 1), this);
        }
        first() { return this.eq(0); }
        last() { return this.eq(-1); }
        slice(start, end) { const { state, ids } = entry(this); return selection(state, ids.subarray(start, end), this); }
        splice(start, deleteCount, ...items) {
            const record = entry(this);
            if (!arguments.length)
                return [];
            const ids = Array.from(record.ids);
            const removed = arguments.length === 1 ? ids.splice(start) : ids.splice(start, deleteCount, ...inputIds(record.state, items));
            alive(record.state);
            record.ids = Uint32Array.from(ids);
            for (let i = 0, length = removed.length; i < length; i++) removed[i] = wrap(record.state, removed[i]);
            return removed;
        }
        find(selector) {
            const { state, ids } = entry(this);
            if (!selector)
                return selection(state, empty, this);
            if (typeof selector !== 'string') {
                const roots = this.toArray();
                const result = state.api(selector).filter((i, node) => {
                    for (let j = 0, length = roots.length; j < length; j++)
                        if (state.api.contains(roots[j], node)) return true;
                    return false;
                });
                entry(result).previous = this;
                return result;
            }
            return selection(state, query(state, selector, ids), this);
        }
        children(selector) { return this._traverse(1, selector); }
        parent(selector) { return this._traverse(2, selector); }
        contents() { return this._traverse(3); }
        _traverse(axis, selector) {
            const { state, ids } = this._state;
            flush(state);
            // Contents and immediate siblings keep each input occurrence.
            // Other axes deduplicate only after a filter has seen all visits.
            const unique = axis !== 3 && axis !== 4 && axis !== 5;
            let resultIds = kernel.traverse(state.owner, ids, axis | (ids.length > 1 && (selector || !unique) ? 256 : 0));
            if (selector) {
                resultIds = entry(selection(state, resultIds).filter(selector)).ids;
                if (unique && ids.length > 1) resultIds = Uint32Array.from(new Set(resultIds));
            }
            if ((axis === 8 || axis === 9) && ids.length > 1) {
                resultIds = edit(state, 13, resultIds);
                if (axis === 9)
                    resultIds.reverse();
            }
            return selection(state, resultIds, this);
        }
        each(callback) {
            if (typeof callback !== 'function')
                throw new TypeError('Expected a callback');
            const { state, ids } = entry(this);
            for (let i = 0, length = ids.length; i < length; i++) {
                // The callback receives a snapshot identity. Its first DOM read flushes
                // pending writes, so callback entry itself need not cross the binding.
                alive(state);
                const node = wrap(state, ids[i]);
                if (callback.call(node, i, node) === false)
                    break;
            }
            return this;
        }
        filter(selector) {
            const { state, ids } = entry(this);
            if (!selector)
                return selection(state, empty, this);
            if (typeof selector === 'string')
                return selection(state, query(state, selector, ids, true), this);
            if (typeof selector !== 'function') {
                const wanted = new Set(inputIds(state, selector));
                return selection(state, filterIds(ids, wanted, true), this);
            }
            if (ids.length >= 64) {
                let result = null, length = 0;
                this.each(function (i, node) {
                    if (selector.call(node, i, node)) {
                        result ??= new Uint32Array(ids.length);
                        result[length++] = ids[i];
                    }
                });
                // Sparse retained results should not keep an input-sized buffer.
                const kept = !result ? empty : length * 4 <= ids.length
                    ? result.slice(0, length) : result.subarray(0, length);
                return selection(state, kept, this);
            }
            const result = new Uint32Array(ids.length);
            let length = 0;
            this.each(function (i, node) { if (selector.call(node, i, node))
                result[length++] = ids[i]; });
            return selection(state, result.subarray(0, length), this);
        }
        is(selector) {
            if (typeof selector === 'string') {
                const { state, ids } = entry(this);
                return selector.length > 0 && matches(state, selector, ids);
            }
            if (typeof selector !== 'function') {
                const { state, ids } = entry(this);
                if (!selector) return false;
                const wanted = inputIds(state, selector);
                if (wanted.length === 1) return ids.includes(wanted[0]);
                const set = new Set(wanted);
                for (let i = 0, length = ids.length; i < length; i++) if (set.has(ids[i])) return true;
                return false;
            }
            const { state, ids } = this._state, wrappers = state.wrappers;
            if (state.owner === null) alive(state);
            for (let i = 0, length = ids.length; i < length; i++) {
                if (state.owner === null) alive(state);
                const id = ids[i];
                let node = wrappers.get(id);
                if (!node) {
                    node = Object.freeze(new NodeHandle(state, id));
                    wrappers.set(id, node);
                }
                if (selector.call(node, i, node)) return true;
            }
            return false;
        }
        attr(name, value) {
            const record = this._state, { state } = record;
            if (!arguments.length) return attributes(state, record.ids);
            if (name && typeof name === 'object') {
                const ids = record.ids;
                alive(state);
                for (let i = 0, length = ids.length; i < length; i++) {
                    const id = ids[i];
                    if (read(state, id, 6) !== 1) continue;
                    // Enumerate per node: earlier getters can change the map.
                    const keys = Object.keys(name);
                    for (let k = 0, count = keys.length; k < count; k++) {
                        const key = keys[k], value = name[key];
                        const text = value === null ? '' : String(value);
                        if (!key || invalidAttributeName.test(key)) {
                            alive(state);
                            throw new TypeError('Invalid attribute name');
                        }
                        // Getters and coercion can borrow the callback IDs or dispose.
                        if (state.owner === null) alive(state);
                        const one = state.callbackIds ??= new Uint32Array(1);
                        one[0] = id;
                        enqueue(state, one, value === null ? 2 : 1, key, text);
                    }
                }
                return this;
            }
            if (typeof name !== 'string') {
                alive(state);
                unsupported('attr currently requires an attribute name.');
            }
            // HTML whitespace is ASCII; NBSP and other Unicode spaces can be
            // part of an attribute name and must survive reads and writes.
            if (!name || invalidAttributeName.test(name)) {
                alive(state);
                throw new TypeError('Invalid attribute name');
            }
            if (arguments.length === 1)
                return attributeValue(state, record[singleMemberId] || record.ids, name);
            if (value === undefined) {
                alive(state);
                return this;
            }
            if (typeof value === 'function') {
                return attributeCallback(this, state, name, value);
            }
            if (value !== null && typeof value === 'object')
                return setObjectAttribute(this, state, name, value);
            enqueue(state, record.ids, value === null ? 2 : 1, name, value === null ? '' : String(value));
            return this;
        }
        removeAttr(names) {
            if (typeof names !== 'string')
                throw new TypeError('Expected attribute names');
            const { state, ids } = entry(this);
            for (const name of names.split(whitespaceRun))
                if (name)
                    enqueue(state, ids, 2, name);
            return this;
        }
        text(value) {
            const { state, ids } = this._state;
            if (value === undefined)
                return read(state, ids, 2);
            if (typeof value === 'function')
                return textCallback(this, state, value);
            // Preserve validation before coercion as well as enqueue's check after it.
            alive(state);
            enqueue(state, ids, 3, String(value));
            return this;
        }
        end() {
            const record = entry(this);
            if (record.previous instanceof Uint32Array)
                record.previous = selection(record.state, record.previous);
            return record.previous ?? selection(record.state, empty);
        }
        map(callback) { return mapped(this, callback); }
        toString() { const { state, ids } = this._state; return read(state, ids, 10); }
        next(selector) { return this._traverse(4, selector); }
        prev(selector) { return this._traverse(5, selector); }
        nextAll(selector) { return this._traverse(6, selector); }
        prevAll(selector) { return this._traverse(7, selector); }
        siblings(selector) { return this._traverse(8, selector); }
        parents(selector) { return this._traverse(9, selector); }
        nextUntil(stop, selector) { return until(this, 6, stop, selector); }
        prevUntil(stop, selector) { return until(this, 7, stop, selector); }
        parentsUntil(stop, selector) { return until(this, 9, stop, selector); }
        closest(selector, context) {
            const { state, ids } = entry(this);
            const stop = context instanceof NodeHandle && context._state.state === state ? context._state.id : 0;
            if (typeof selector === 'string' && selector && ids.length) {
                // A context equal to every origin stops before even a type read.
                if (stop && ids.every(id => id === stop)) return selection(state, empty, this);
                const found = traverseUntil(state, ids, 10, selector, stop ? Uint32Array.of(stop) : empty);
                if (found !== null) return selection(state, found, this);
            }
            const result = [], one = new Uint32Array(1);
            const stable = selector instanceof NodeHandle || isSelection(selector);
            const stableState = stable ? selector._state.state : null;
            const stableWanted = stable && ids.length && stableState === state ? inputIds(state, selector) : null;
            const stableSet = stableWanted && stableWanted.length > 1 ? new Set(stableWanted) : null;
            let seen;
            if (selector) for (let i = 0, length = ids.length; i < length; i++) {
                let id = ids[i];
                while (id && id !== stop) {
                    const type = read(state, id, 6);
                    if (type === 9 || type === 11) break;
                    one[0] = id;
                    let found;
                    if (stableWanted !== null) {
                        if (!stableWanted.length) found = false;
                        else if (stableWanted.length === 1) found = id === stableWanted[0];
                        else found = stableSet.has(id);
                    }
                    else if (typeof selector === 'string') found = matches(state, selector, one);
                    else found = state.api(wrap(state, id)).is(selector);
                    if (found) {
                        if (!(seen ? seen.has(id) : result.includes(id))) {
                            result.push(id);
                            if (seen) seen.add(id);
                            else if (result.length === 64) seen = new Set(result);
                        }
                        break;
                    }
                    // A predicate may have changed the current live parent.
                    one[0] = id;
                    flush(state);
                    const parents = kernel.traverse(state.owner, one, 10);
                    id = parents.length ? parents[0] : 0;
                }
            }
            return selection(state, Uint32Array.from(result), this);
        }
        not(selector) {
            if (typeof selector === 'function')
                return this.filter(function (i, node) { return !selector.call(this, i, node); });
            const { state, ids } = entry(this);
            const excluded = new Set(!selector ? empty : typeof selector === 'string'
                ? query(state, selector, ids, true) : inputIds(state, selector));
            return selection(state, filterIds(ids, excluded, false), this);
        }
        has(selector) {
            const { state, ids } = entry(this);
            if (typeof selector === 'string') {
                if (!selector) return selection(state, empty, this);
                const result = new Uint32Array(ids.length), one = new Uint32Array(1);
                let count = 0;
                for (let i = 0, length = ids.length; i < length; i++) {
                    one[0] = ids[i];
                    if (query(state, selector, one).length) result[count++] = ids[i];
                }
                return selection(state, result.subarray(0, count), this);
            }
            const result = new Uint32Array(ids.length), pair = new Uint32Array(2);
            // Node handles and selection IDs stay stable during this synchronous
            // loop. Resolve them once while retaining per-root resolution for
            // arrays whose getters can run.
            const stable = selector instanceof NodeHandle || isSelection(selector);
            // Empty roots never inspect the input, including cross-document inputs.
            const stableWanted = stable && ids.length ? state.api(selector)._state.ids : null;
            let count = 0;
            for (let i = 0, length = ids.length; i < length; i++) {
                if (!selector) continue;
                // Resolve per root, preserving array getters and selection snapshots.
                const wanted = stableWanted ?? state.api(selector)._state.ids;
                if (state.owner === null) alive(state);
                pair[0] = ids[i];
                for (let j = 0, size = wanted.length; j < size; j++) {
                    pair[1] = wanted[j];
                    if (read(state, pair, 15)) {
                        result[count++] = ids[i];
                        break;
                    }
                }
            }
            return selection(state, result.subarray(0, count), this);
        }
        add(other, context) {
            const { state, ids } = entry(this), next = inputIds(state, state.api(other, context));
            const joined = new Uint32Array(ids.length + next.length);
            joined.set(ids);
            joined.set(next, ids.length);
            return selection(state, edit(state, 13, joined), this);
        }
        addBack(selector) { if (!entry(this).previous)
            return this; const previous = this.end(); return this.add(selector ? previous.filter(selector) : previous); }
        index(value) {
            const { state, ids } = entry(this);
            if (!ids.length)
                return -1;
            if (value === undefined) {
                flush(state);
                const parent = kernel.traverse(state.owner, ids.subarray(0, 1), 2);
                return kernel.traverse(state.owner, parent, 1).indexOf(ids[0]);
            }
            if (typeof value === 'string')
                return state.api(value)._state.ids.indexOf(ids[0]);
            if (isSelection(value)) {
                const wanted = inputIds(state, value);
                return wanted.length ? ids.indexOf(wanted[0]) : -1;
            }
            if (Array.isArray(value)) {
                alive(state);
                const inputLength = value.length;
                const canScanArrayDirectly = typeof inputLength === 'number' && inputLength >= 0 &&
                    inputLength <= 4096 && inputLength % 1 === 0;
                // Index needs only the first ID, but still validates every array entry.
                if (canScanArrayDirectly) {
                    let first = 0; // Node IDs start at one.
                    for (let i = 0; i < value.length; i++) {
                        const node = value[i];
                        if (!(node instanceof NodeHandle) || node._state.state !== state)
                            throw new TypeError('Expected nodes from this document');
                        const id = node._state.id;
                        if (i === 0 && inputLength) first = id;
                    }
                    alive(state);
                    return first ? ids.indexOf(first) : -1;
                }
                // Preserve typed-array length coercion for larger and unusual arrays.
                const wanted = arrayInputIds(state, value, inputLength);
                alive(state);
                return wanted.length ? ids.indexOf(wanted[0]) : -1;
            }
            const node = value instanceof NodeHandle ? value : state.api(value).get(0);
            const record = node?._state;
            return record?.state === state ? ids.indexOf(record.id) : -1;
        }
        hasClass(name) {
            if (typeof name !== 'string' || !name) return false;
            const { state, ids } = entry(this);
            for (let i = 0, length = ids.length; i < length; i++) {
                const value = read(state, ids[i], 1, 'class') ?? '';
                for (let index = value.indexOf(name); index >= 0; index = value.indexOf(name, index + 1)) {
                    const end = index + name.length;
                    if ((!index || whitespace.test(value[index - 1])) && (end === value.length || whitespace.test(value[end]))) return true;
                }
            }
            return false;
        }
        addClass(value) { return classes(this, 'add', value, undefined, arguments.length); }
        removeClass(value) { return classes(this, 'remove', value, undefined, arguments.length); }
        toggleClass(value, force) {
            if (value !== undefined && typeof value !== 'boolean')
                return classes(this, 'toggle', value, force, arguments.length);
            const { state, ids } = entry(this), one = state.callbackIds ??= new Uint32Array(1);
            for (let i = 0, length = ids.length; i < length; i++) {
                const id = ids[i];
                if (read(state, id, 6) !== 1) continue;
                const old = read(state, id, 1, 'class') ?? '';
                const next = toggledClass(wrap(state, id)._state, old, value);
                one[0] = id;
                enqueue(state, one, 1, 'class', next);
            }
            return this;
        }
        append(...values) { return content(this, 0, values); }
        prepend(...values) { return content(this, 1, values); }
        before(...values) { return content(this, 2, values); }
        after(...values) { return content(this, 3, values); }
        appendTo(target) { const { state, ids } = entry(this); return selection(state, edit(state, 3 | 256, state.api(target)._state.ids, ids), this); }
        prependTo(target) { const { state, ids } = entry(this); return selection(state, edit(state, 4 | 256, state.api(target)._state.ids, ids), this); }
        insertBefore(target) { const { state, ids } = entry(this); return selection(state, edit(state, 14 | 256, state.api(target)._state.ids, ids), this); }
        insertAfter(target) { const { state, ids } = entry(this); return selection(state, edit(state, 15 | 256, state.api(target)._state.ids, ids), this); }
        clone() { const { state, ids } = this._state; return selection(state, edit(state, 2, ids), this); }
        empty() { const { state, ids } = this._state; enqueue(state, ids, 7); return this; }
        remove(selector) { const { state, ids } = (selector ? this.filter(selector) : this)._state; enqueue(state, ids, 6); return this; }
        detach(selector) { return this.remove(selector); }
        replaceWith(value) {
            const { state, ids } = entry(this);
            if (typeof value === 'function')
                return this.each(function (i, node) { state.api(node).replaceWith(value.call(node, i, node)); });
            if (typeof value === 'string') {
                this.before(value);
                this.remove();
            }
            else
                edit(state, 7, ids, value == null ? empty : inputIds(state, value));
            return this;
        }
        html(value) {
            const { state, ids } = this._state;
            if (value === undefined)
                return read(state, ids, 3);
            if (typeof value === 'function')
                return htmlCallback(this, state, value);
            if (typeof value === 'string' || value === null)
                enqueue(state, ids, 4, value ?? '');
            else {
                alive(state);
                const contentIds = inputIds(state, value);
                this.empty();
                edit(state, 3, ids, contentIds);
            }
            return this;
        }
        wrapAll(wrapper) {
            const { state, ids } = entry(this);
            if (!ids.length)
                return this;
            if (typeof wrapper === 'function') {
                const node = wrap(state, ids[0]);
                wrapper = wrapper.call(node, 0, node);
            }
            const inserted = state.api(wrapper).insertBefore(this.first());
            let inner = inserted.filter(function () {
                if (this.nodeType !== 1) return false;
                const name = this.name;
                return name !== 'script' && name !== 'style';
            }).last();
            while (inner.length) {
                let next;
                // Cheerio's wrapper clones give lowercase script/style their
                // distinct types in both modes. children() yields only elements.
                for (const child of inner.children()) {
                    const name = child.name;
                    if (name !== 'script' && name !== 'style') { next = child; break; }
                }
                if (!next) break;
                inner = state.api(next);
            }
            if (inner.length)
                inner.append(this);
            return this;
        }
        wrap(wrapper) {
            if (typeof wrapper !== 'string') return wrapping(this, wrapper, false);
            const { state, ids } = entry(this);
            const one = new Uint32Array(1), root = new Uint32Array(1), inner = new Uint32Array(1);
            const reusable = wrapper.trimStart().startsWith('<') && wrapper.trimEnd().endsWith('>');
            // Earlier occurrences receive clones, leaving this template detached.
            // Selector wrappers must keep observing the tree after each move.
            let template;
            for (let i = 0, length = ids.length; i < length; i++) {
                const id = ids[i], type = read(state, id, 6);
                if (type === 9 || type === 11) continue;
                const roots = reusable ? (template ??= state.api(wrapper)._state.ids) : state.api(wrapper)._state.ids;
                let rootId = roots[0];
                if (!rootId || read(state, rootId, 6) !== 1 || rootId === id) continue;
                root[0] = rootId;
                if (i + 1 < length || !wrapper.trimStart().startsWith('<'))
                    rootId = edit(state, 2, root)[0];
                root[0] = rootId;
                let innerId = rootId;
                for (;;) {
                    inner[0] = innerId;
                    flush(state);
                    const children = kernel.traverse(state.owner, inner, 1);
                    if (!children.length) break;
                    innerId = children[0];
                }
                one[0] = id;
                edit(state, 5, one, root);
                enqueue(state, inner, 7);
                edit(state, 3, inner, one);
            }
            return this;
        }
        wrapInner(wrapper) { return wrapping(this, wrapper, true); }
        unwrap(selector) {
            const { state } = entry(this);
            this.parent(selector).not('body').each(function () { const one = state.api(this); one.replaceWith(one.contents()); });
            return this;
        }
        prop(name, value) {
            const { state, ids } = entry(this);
            if (name && typeof name === 'object') {
                for (let i = 0, length = ids.length; i < length; i++) {
                    const id = ids[i];
                    if (read(state, id, 6) !== 1) continue;
                    const keys = Object.keys(name);
                    let special;
                    for (let k = 0, count = keys.length; k < count; k++) {
                        const key = keys[k], next = name[key];
                        // setProperty validates lifetime before coercing a value.
                        if (state.owner === null) alive(state);
                        if (rawProperties.has(key) || derivedProperties.has(key) || key === 'namespace' || key === 'tagName') {
                            special ??= selection(state, Uint32Array.of(id));
                            setProperty(special, key, next);
                            continue;
                        }
                        const value = !state.xml && boolAttributes.has(key.toLowerCase()) ? next ? '' : null
                            : next == null || typeof next === 'function' ? String(next) : next;
                        if (!key || invalidAttributeName.test(key)) {
                            alive(state);
                            throw new TypeError('Invalid attribute name');
                        }
                        const text = value === null ? '' : String(value);
                        if (state.owner === null) alive(state);
                        const one = state.callbackIds ??= new Uint32Array(1);
                        one[0] = id;
                        enqueue(state, one, value === null ? 2 : 1, key, text);
                    }
                }
                return this;
            }
            if (value !== undefined) {
                if (typeof value === 'function')
                    return this.each(function (i, node) {
                        if (node.nodeType !== 1) return;
                        const one = state.api(node);
                        // Cheerio callbacks read raw properties/attributes, not
                        // formatted tag names, resolved URLs or parsed styles.
                        // GroveDOM's derived setters retain their callback values.
                        const old = name === 'tagName' ? node.name
                            : rawProperties.has(name) || derivedProperties.has(name)
                                || (!state.xml && boolAttributes.has(name.toLowerCase())) ? one.prop(name) : one.attr(name);
                        setProperty(one, name, value.call(node, i, old));
                    });
                return setProperty(this, name, value);
            }
            if (!ids.length || typeof name !== 'string')
                return undefined;
            if (name === 'tagName' || name === 'nodeName')
                return read(state, ids, 5)?.toUpperCase();
            if (name === 'innerHTML')
                return this.html();
            if (name === 'outerHTML')
                return read(state, ids, 4);
            if (name === 'textContent' || name === 'innerText')
                return read(state, ids[0], name === 'innerText' ? 9 : 2);
            if (name === 'style') {
                const values = this.css();
                if (!values)
                    return undefined;
                const keys = Object.keys(values);
                return Object.assign(values, keys, { length: keys.length });
            }
            if (!state.xml && boolAttributes.has(name.toLowerCase()))
                return this.attr(name) !== undefined;
            if (name === 'data' && !state.data.has(ids[0]) && read(state, ids[0], 6) === 1)
                return this.attr(name);
            if (rawProperties.has(name))
                return wrap(state, ids[0])[name];
            const result = this.attr(name);
            if (result !== undefined && (name === 'href' || name === 'src') && state.baseURI) {
                const tag = read(state, ids, 5);
                if (name === 'href' ? tag === 'a' || tag === 'link' : urlSourceTags.has(tag)) {
                    try {
                        return new URL(result, state.baseURI).href;
                    }
                    catch { }
                }
            }
            return result;
        }
        css(name, value) {
            const { state, ids } = entry(this);
            if (name && typeof name === 'object' && !Array.isArray(name)) {
                return this.each(function () {
                    if (this.nodeType !== 1) return;
                    const keys = Object.keys(name), cache = { text: null, style: null };
                    // Preserve a visible write after every key and a fresh cache
                    // for each node, including duplicate selection occurrences.
                    for (let i = 0, length = keys.length; i < length; i++) setStyle(state, this, keys[i], name[keys[i]], i, cache);
                });
            }
            if (!ids.length)
                return value === undefined ? undefined : this;
            if (value === undefined) {
                if (read(state, ids[0], 6) !== 1) return undefined;
                const style = parseStyle(this.attr('style'));
                if (name === undefined) return style;
                if (!Array.isArray(name)) return style[name];
                // Snapshot accepted keys before reading values. Array getters may
                // change later keys or inherited style values during this pass.
                const keys = [];
                for (let i = 0, length = name.length; i < length; i++) if (i in name) {
                    const key = name[i];
                    if (key in style) keys.push(key);
                }
                const result = {};
                for (let i = 0, length = keys.length; i < length; i++) {
                    const key = keys[i];
                    Object.defineProperty(result, key, { value: style[key], enumerable: true, configurable: true, writable: true });
                }
                return result;
            }
            return this.each(function (i, node) {
                if (node.nodeType !== 1) return;
                setStyle(state, node, name, value, i);
            });
        }
        data(name, value) { return data(this, name, value); }
        removeData(name) {
            if (name !== undefined) return removeData(this, name);
            const { state, ids } = this._state, data = state.data;
            if (state.owner === null) alive(state);
            // No caller code runs during the native Map.delete loop.
            for (let i = 0, length = ids.length; i < length; i++) data.delete(ids[i]);
            return this;
        }
        val(value) {
            const { state, ids } = entry(this);
            if (value === undefined)
                return ids.length ? controlValue(state, ids, read(state, ids[0], 5)) : undefined;
            if (typeof value === 'function')
                return this.each(function (i, node) { const one = state.api(node); one.val(value.call(node, i, one.val())); });
            if (!ids.length) return this;
            const node = wrap(state, ids[0]);
            if (node.nodeType !== 1) return this;
            const name = node.name;
            if (name === 'textarea') return this.text(value);
            if (name === 'select') {
                if (typeof value === 'object' && this.attr('multiple') === undefined) return this;
                // Preserve map's length snapshot, sparse slots and coercion order.
                let values;
                if (Array.isArray(value)) {
                    const length = value.length;
                    values = new Array(length);
                    for (let i = 0; i < length; i++) if (i in value) values[i] = String(value[i]);
                } else values = [String(value)];
                // Conversion can change this selection and the option tree.
                const options = query(state, 'option', entry(this).ids), one = new Uint32Array(1);
                const wanted = values.length >= 32 && options.length >= 64 ? new Set(values) : null;
                for (let i = 0, length = options.length; i < length; i++) {
                    const id = options[i], value = read(state, id, 1, 'value');
                    const selected = wanted ? wanted.has(value) : values.includes(value);
                    one[0] = id;
                    enqueue(state, one, selected ? 1 : 2, 'selected');
                }
                return this;
            }
            return name === 'input' || name === 'button' || name === 'option' ? this.attr('value', value) : undefined;
        }
        serializeArray() {
            const { state, ids } = entry(this), result = [];
            // Expand each form in place to keep duplicates and original field order.
            for (let i = 0; i < ids.length; i++) {
                const id = ids[i], tag = read(state, id, 5);
                if (tag === 'form') {
                    const fields = query(state, 'input,select,textarea,keygen', Uint32Array.of(id));
                    for (let j = 0; j < fields.length; j++) {
                        const field = fields[j];
                        appendControl(state, field, read(state, field, 5), result);
                    }
                } else appendControl(state, id, tag, result);
            }
            return result;
        }
        serialize() {
            const fields = this.serializeArray();
            let result = '';
            for (let i = 0, length = fields.length; i < length; i++) {
                const { name, value } = fields[i];
                result += (i ? '&' : '') + encodeURIComponent(name) + '=' + encodeURIComponent(value);
            }
            return result.replace(encodedSpace, '+');
        }
        extract(map) {
            const record = entry(this), { state } = record, result = {};
            let lastSelector, lastRoots, lastIds, version;
            for (const key in map) {
                const item = map[key];
                const array = Array.isArray(item), descriptor = array ? item[0] : item;
                const config = typeof descriptor === 'string' ? { selector: descriptor, value: 'textContent' } : descriptor;
                // Descriptor getters run once, before selection, even with no
                // matches. Callbacks may change the descriptor for a later extract.
                const selector = config.selector, value = config.value ?? 'textContent';
                // Never inspect later descriptors early. A getter or callback can
                // edit the tree, replace the roots, override find or dispose.
                const search = this.find;
                let ids;
                if (search === find && selector && typeof selector === 'string') {
                    if (selector !== lastSelector || record.ids !== lastRoots || state.mutationVersion !== version) {
                        lastRoots = record.ids;
                        lastIds = query(state, selector, lastRoots);
                        lastSelector = selector;
                        version = state.mutationVersion;
                    } else alive(state);
                    ids = lastIds;
                } else ids = search.call(this, selector)._state.ids;
                if (!array) {
                    result[key] = ids.length ? extractItem(state, ids[0], value, key, result) : undefined;
                    continue;
                }
                if (ids.length >= 8 && typeof value === 'string') {
                    const values = extractStrings(state, ids, value);
                    if (values) {
                        result[key] = values;
                        continue;
                    }
                }
                const output = [];
                for (let i = 0, length = ids.length; i < length; i++) {
                    alive(state);
                    const extracted = value === 'textContent' || value === 'innerText'
                        ? read(state, ids[i], value === 'innerText' ? 9 : 2)
                        : extractItem(state, ids[i], value, key, result);
                    if (Array.isArray(extracted)) {
                        for (const item of extracted) output.push(item);
                    } else if (extracted != null) output.push(extracted);
                }
                result[key] = output;
            }
            return result;
        }
    }
    const { prop, attr, find } = Selection.prototype;
    return Selection;
}
