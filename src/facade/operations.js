import { createEncoder } from '../encoding.js';
import { expandSelector } from '../selectors.js';
import { alive, unsupported, empty, boolAttributes } from './common.js';
const positional = /:(first|last|even|odd)$|:(eq|nth|lt|gt)\((-?\d+)\)$/;
const relativeList = /(?:^|,)\s*(?:[>+~]|:scope\b|\/\*)/;
const simpleTag = /^[a-zA-Z][a-zA-Z0-9_-]*$/;
const scalarCompound = /^(?:[a-zA-Z][a-zA-Z0-9_-]*|\*|[.#][a-zA-Z_][a-zA-Z0-9_-]*|\[[a-zA-Z_][a-zA-Z0-9_-]*\])(?:[.#][a-zA-Z_][a-zA-Z0-9_-]*|\[[a-zA-Z_][a-zA-Z0-9_-]*\])*$/;
const relativeStart = /^(?:[>+~]|:scope\b)/;
const childStart = /^(?:>|:scope\b)/;
const siblingStart = /^[+~]/;
const hexDigit = /[0-9a-f]/i;
const cssSpace = /[\t\n\f\r ]/;
const leadingCSSSpace = /^[\t\n\f\r ]+/;
// One set of closures per facade; no per-document dispatch object.
export function createOperations(kernel) {
    const encoder = createEncoder();
    function commandViews(state, length, bytes) {
        // Repeated scalar callbacks usually submit the same command/value lengths.
        // Keep one view per buffer, refreshing after growth or a changed used range.
        if (!state.usedWords || state.usedWords.buffer !== state.words.buffer || state.usedWords.length !== length)
            state.usedWords = state.words.subarray(0, length);
        if (!state.usedPayload || state.usedPayload.buffer !== state.payload.buffer || state.usedPayload.length !== bytes)
            state.usedPayload = state.payload.subarray(0, bytes);
    }
    function flush(state) {
        alive(state);
        if (!state.wordLength)
            return;
        const length = state.wordLength, bytes = state.byteLength;
        // A failure discards unexecuted commands. Never retry already applied writes.
        state.wordLength = state.byteLength = 0;
        commandViews(state, length, bytes);
        kernel.execute(state.owner, state.usedWords, state.usedPayload);
    }
    function grow(buffer, required) {
        if (required > 0xffffffff)
            throw new RangeError('Command buffer exceeds the prototype limit');
        if (required <= buffer.length)
            return buffer;
        let size = buffer.length < 256 ? 256 : buffer.length;
        while (size < required)
            size = size <= 0x7fffffff ? (size << 1) >>> 0 : 0xffffffff;
        const next = new buffer.constructor(size);
        next.set(buffer);
        return next;
    }
    function encode(value, payload, offset) {
        // Names and short attribute values usually fit this path. Avoid allocating a
        // view and TextEncoder result object for every small ASCII operand.
        if (value.length <= 64) {
            let i = 0;
            for (; i < value.length; i++) {
                const code = value.charCodeAt(i);
                if (code > 0x7f)
                    break;
                payload[offset + i] = code;
            }
            if (i === value.length)
                return i;
        }
        return encoder.encodeInto(value, payload.subarray(offset)).written;
    }
    function enqueue(state, ids, op, a = '', b = '') {
        alive(state);
        const count = ids.length;
        if (!count)
            return;
        state.attributeSnapshot = null;
        if (op >= 3) state.treeVersion++;
        // Bound retained batching storage. One large command can exceed this threshold.
        const neededBytes = 3 * (a.length + b.length);
        if (state.wordLength + count + 6 > 16384 || state.byteLength + neededBytes > 65536)
            flush(state);
        const offset = state.wordLength, end = offset + 6 + count;
        const ao = state.byteLength;
        if (end > state.words.length) state.words = grow(state.words, end);
        if (ao + neededBytes > state.payload.length) state.payload = grow(state.payload, ao + neededBytes);
        const words = state.words, payload = state.payload;
        const al = encode(a, payload, ao);
        const bo = ao + al;
        const bl = b.length ? encode(b, payload, bo) : 0;
        words[offset] = op;
        words[offset + 1] = count;
        words[offset + 2] = ao;
        words[offset + 3] = al;
        words[offset + 4] = bo;
        words[offset + 5] = bl;
        // Callback writes usually have one ID; preserve the bulk copy for collections.
        if (count === 1) words[offset + 6] = ids[0];
        else words.set(ids, offset + 6);
        state.wordLength = end;
        state.byteLength = bo + bl;
        if (state.direct)
            flush(state);
    }
    function read(state, ids, operation, name = '') {
        alive(state);
        let nodes = ids;
        if (typeof ids !== 'number') {
            if (ids.length === 1) nodes = ids[0];
            else if (ids.length) {
                // These reads consume only the first node. Keep aggregate text,
                // serialization and two-node containment operands intact.
                switch (operation) {
                    case 1: case 3: case 4: case 5: case 6: case 7: case 8: case 13: case 14:
                        nodes = ids[0];
                }
            }
        }
        if (state.wordLength) {
            const length = state.wordLength, bytes = state.byteLength;
            // observe applies the queue before reading. Clear its lengths first:
            // even on failure, earlier commands may already have taken effect.
            state.wordLength = state.byteLength = 0;
            commandViews(state, length, bytes);
            return kernel.observe(state.owner, operation, nodes, name, state.usedWords, state.usedPayload);
        }
        return kernel.read(state.owner, operation, nodes, name);
    }
    function escaped(selector, index) {
        let start = index;
        while (start > 0 && selector[start - 1] === '\\') start--;
        return (index - start) % 2 !== 0;
    }
    function query(state, selector, roots, match = false) {
        if (typeof selector !== 'string')
            unsupported('Only string CSS selectors are supported here.');
        flush(state);
        // Keep ordinary CSS on the direct kernel path. These common Cheerio suffixes
        // apply to the matched selection, rather than to sibling position in the DOM.
        if (selector.includes(':')) {
            const suffix = positional.exec(selector);
            if (suffix && !escaped(selector, suffix.index)) {
                if (selectorBoundary(selector, ',') < selector.length)
                    unsupported('Positional selector lists are not supported.');
                const filters = [suffix];
                let end = suffix.index;
                // Consume each suffix once, backwards. Recursing over the full
                // remaining selector rescans O(n²) characters and exhausts the
                // JS stack on long, otherwise valid positional chains.
                while (end) {
                    const colon = selector.lastIndexOf(':', end - 1);
                    if (colon < 0 || escaped(selector, colon)) break;
                    const next = positional.exec(selector.slice(colon, end));
                    if (!next) break;
                    filters.push(next);
                    end = colon;
                }
                let ids = query(state, selector.slice(0, end) || '*', roots, match);
                for (let i = filters.length - 1; i >= 0; i--) {
                    const filter = filters[i], kind = filter[1] ?? filter[2];
                    let index = Number(filter[3]);
                    if (index < 0) index += ids.length;
                    if (kind === 'first') ids = ids.slice(0, 1);
                    else if (kind === 'last') ids = ids.slice(-1);
                    else if (kind === 'eq' || kind === 'nth')
                        ids = index >= 0 && index < ids.length ? ids.slice(index, index + 1) : empty;
                    else if (kind === 'lt') ids = ids.slice(0, index > 0 ? index : 0);
                    else if (kind === 'gt') ids = ids.slice(index >= 0 ? index + 1 : 0);
                    else {
                        const start = kind === 'odd' ? 1 : 0, length = ids.length;
                        // Kernel counts are uint32. Shift before adding the odd
                        // remainder so length + 1 cannot wrap at the boundary.
                        const result = new Uint32Array((length >>> 1) + (start ? 0 : length & 1));
                        for (let j = start, next = 0; j < length; j += 2) result[next++] = ids[j];
                        ids = result;
                    }
                }
                return ids;
            }
            let expanded = state.selectorAliases?.get(selector);
            if (expanded === undefined) {
                expanded = expandSelector(selector);
                state.selectorAliases ??= new Map();
                if (state.selectorAliases.size === 32)
                    state.selectorAliases.clear();
                state.selectorAliases.set(selector, expanded);
            }
            selector = expanded;
        }
        // A relative clause can occur anywhere in a list. Only inspect possible
        // relative lists; ordinary absolute selectors still use one kernel query.
        if (selector.includes(',') && relativeList.test(selector)) {
            const relative = relativeListQuery(state, selector, roots, match);
            if (relative !== null)
                return relative;
        }
        const first = selector.charCodeAt(0);
        if (first === 62 || first === 43 || first === 126 || selector.startsWith(':scope') || first <= 32 || selector.startsWith('/*')) {
            const relative = relativeQuery(state, selectorStart(selector), roots, match);
            if (relative !== null)
                return relative;
        }
        return kernel.query(state.owner, selector, roots, match);
    }
    function matches(state, selector, ids) {
        // Simple compounds need one boolean, not a complete matching snapshot.
        // Positional selectors, aliases and relative selectors keep query semantics.
        if (!simpleTag.test(selector) && !scalarCompound.test(selector))
            return query(state, selector, ids, true).length > 0;
        flush(state);
        return Boolean(kernel.matches(state.owner, selector, ids.length === 1 ? ids[0] : ids));
    }
    function traverseUntil(state, roots, axis, selector, stops) {
        // Only simple compounds use the private multi-root has() operation.
        // Complex selectors keep the established per-root query behavior.
        if (axis === 13 && !scalarCompound.test(selector)) return null;
        // Positional suffixes apply to each singleton stop test, and relative
        // selectors need the ordinary query path's validation. Keep that path.
        if (selector.includes(':')) {
            const suffix = positional.exec(selector);
            if (suffix && !escaped(selector, suffix.index)) return null;
            try { selector = expandSelector(selector); }
            catch { return null; } // An empty traversal must not evaluate it.
        }
        if (relativeStart.test(selectorStart(selector)) ||
            (selector.includes(',') && relativeList.test(selector))) return null;
        flush(state);
        return kernel.until(state.owner, roots, axis, selector, stops);
    }
    // Brackets, arguments, comments, quotes and CSS escapes keep embedded commas
    // and combinators from becoming clause or traversal boundaries.
    function selectorBoundary(selector, separators, start = 0) {
        let depth = 0, quote = '';
        for (let i = start; i < selector.length; i++) {
            const char = selector[i];
            if (char === '\\') {
                i++;
                let digits = 0;
                while (digits < 6 && hexDigit.test(selector[i] ?? '')) { i++; digits++; }
                if (digits && !cssSpace.test(selector[i] ?? '')) i--;
                else if (selector[i] === '\r' && selector[i + 1] === '\n') i++;
                continue;
            }
            if (quote) {
                if (char === quote || char === '\n' || char === '\r' || char === '\f')
                    quote = '';
                continue;
            }
            if (char === '/' && selector[i + 1] === '*') {
                const end = selector.indexOf('*/', i + 2);
                if (end < 0) return selector.length;
                i = end + 1;
                continue;
            }
            if (char === '"' || char === "'") {
                quote = char;
                continue;
            }
            if (char === '(' || char === '[')
                depth++;
            else if (char === ')' || char === ']')
                depth--;
            else if (!depth && separators.includes(char))
                return i;
        }
        return selector.length;
    }
    function selectorStart(selector) {
        selector = selector.replace(leadingCSSSpace, '');
        while (selector.startsWith('/*')) {
            const end = selector.indexOf('*/', 2);
            if (end < 0) break;
            selector = selector.slice(end + 2).replace(leadingCSSSpace, '');
        }
        return selector;
    }
    function relativeListQuery(state, selector, roots, match) {
        const clauses = [];
        let kinds = 0, start = 0;
        for (;;) {
            const end = selectorBoundary(selector, ',', start);
            const clause = selectorStart(selector.slice(start, end));
            clauses.push(clause);
            kinds |= siblingStart.test(clause) ? 2 : childStart.test(clause) ? 1 : 0;
            if (end === selector.length) break;
            start = end + 1;
        }
        if (!kinds || clauses.length === 1) return null;
        if (match) unsupported('Relative selectors in filter/is are not supported.');
        if (kinds === 3) unsupported('Mixed child/sibling relative selector lists are not supported.');
        for (const clause of clauses) {
            if (!clause.trim()) unsupported('Empty CSS selector list entries are not supported.');
            const suffix = positional.exec(clause.trimEnd());
            if (suffix && !escaped(clause, suffix.index))
                unsupported('Positional selector lists are not supported.');
        }
        const found = new Set();
        // Use the original roots for every clause, including document and
        // fragment roots. Iteration keeps flat lists off the JS call stack.
        for (const clause of clauses)
            for (const id of query(state, clause, roots)) found.add(id);
        if (!found.size) return empty;
        // Order only the matches. Querying every descendant just to sort them
        // would expose unrelated handles and retain their removed subtrees.
        return edit(state, 13, Uint32Array.from(found), kinds & 2 ? empty : roots);
    }
    function relativeQuery(state, selector, roots, match) {
        if (!relativeStart.test(selector))
            return null;
        if (match)
            unsupported('Relative selectors in filter/is are not supported.');
        roots = kernel.query(state.owner, '*', roots, true);
        let candidates, rest;
        if (selector.startsWith(':scope')) {
            candidates = roots;
            rest = selector.slice(6);
            const end = selectorBoundary(rest, ' >+~\t\r\n\f');
            if (end) {
                candidates = query(state, rest.slice(0, end), candidates, true);
                rest = rest.slice(end);
            }
        }
        else {
            const axis = selector[0] === '>' ? 1 : selector[0] === '+' ? 4 : 6;
            candidates = kernel.traverse(state.owner, roots, axis);
            rest = selector.slice(1).trimStart();
            const end = selectorBoundary(rest, ' >+~\t\r\n\f');
            candidates = query(state, rest.slice(0, end) || '*', candidates, true);
            rest = rest.slice(end);
        }
        rest = rest.trimStart();
        return rest ? query(state, rest, candidates) : candidates;
    }
    function edit(state, operation, ids = empty, other = empty, text = '') {
        state.attributeSnapshot = null;
        if ((operation & ~256) !== 13 && (operation & ~256) !== 12) state.treeVersion++;
        flush(state);
        return kernel.edit(state.owner, operation, ids, other, text);
    }
    function attributes(state, ids) { const value = read(state, ids, 7); return value === undefined ? undefined : JSON.parse(value); }
    function attributeValue(state, ids, name) {
        const result = read(state, ids, 1, name);
        if (result === undefined && name === 'value' && (typeof ids === 'number' || ids.length)) {
            const tag = read(state, ids, 5);
            if (tag === 'option')
                return read(state, typeof ids === 'number' ? ids : ids[0], 2);
            if (tag === 'input') {
                const type = read(state, ids, 1, 'type');
                if (type === 'checkbox' || type === 'radio') return 'on';
            }
        }
        return !state.xml && result !== undefined && boolAttributes.has(name.toLowerCase()) ? name : result;
    }
    return { flush, enqueue, read, query, matches, traverseUntil, edit, attributes, attributeValue };
}
