import { alive, unsupported, empty, singleMemberId } from './common.js';
import { xmlFlags, snapshotXMLOptions, serializerOptions } from './options.js';
import { createOperations } from './operations.js';
import { createNodes } from './nodes.js';
import { createSelection } from './selection.js';
import { createCollectionHelpers } from './collection-helpers.js';
import { createDataMethods } from './data.js';
const numericKey = /^(?:0|[1-9][0-9]*)$/;
const loadOptionNames = ['scriptingEnabled', 'execution', 'baseURI', 'xml', 'xmlMode'];
const executionModes = ['buffered', 'direct'];
// Each package owns an independent facade, kernel and handle brand.
export function createFacade(kernel, decodeInput) {
    const operations = createOperations(kernel);
    const { flush, read, query, edit } = operations;
    const nodeAPI = createNodes(kernel, operations, isSelection, selection);
    const { NodeHandle, inputIds } = nodeAPI;
    const context = { kernel, isSelection, selection, entry, ...operations, ...nodeAPI };
    const Selection = createSelection({ ...context, ...createCollectionHelpers(context), ...createDataMethods(context) });
    function isSelection(value) { return value instanceof Selection; }
    const selectionProxy = {
        get(target, key, receiver) {
            // Internal records need neither index parsing nor receiver forwarding.
            if (key === '_state') return target._state;
            // Ordinary method names start after ASCII '9'. Validate possible indices.
            if (typeof key === 'string' && key.charCodeAt(0) <= 57 && numericKey.test(key))
                return target.get(Number(key));
            return Reflect.get(target, key, receiver);
        },
        set(target, key, value, receiver) {
            if (typeof key === 'string' && numericKey.test(key)) {
                const data = entry(target), ids = inputIds(data.state, value);
                if (Number(key) >= data.ids.length || ids.length !== 1)
                    throw new TypeError('Expected an existing selection index and one node');
                if (data.ids[Number(key)] === ids[0]) return true;
                // Selections created by slice/eq can share storage until explicitly edited.
                data.ids = data.ids.slice();
                data.ids[Number(key)] = ids[0];
                return true;
            }
            return Reflect.set(target, key, value, receiver);
        },
        has(target, key) { return typeof key === 'string' && numericKey.test(key) ? Number(key) < entry(target).ids.length : Reflect.has(target, key); },
        ownKeys(target) {
            const length = entry(target).ids.length, own = Reflect.ownKeys(target);
            const keys = new Array(length + own.length);
            for (let i = 0; i < length; i++) keys[i] = String(i);
            for (let i = 0, count = own.length; i < count; i++) keys[length + i] = own[i];
            return keys;
        },
        getOwnPropertyDescriptor(target, key) {
            if (typeof key === 'string' && numericKey.test(key) && Number(key) < entry(target).ids.length)
                return { configurable: true, enumerable: true, value: target.get(Number(key)) };
            return Reflect.getOwnPropertyDescriptor(target, key);
        },
    };
    function entry(selection) {
        const value = selection._state;
        alive(value.state);
        return value;
    }
    class SingleMember {
        // Own fields let fast eq() work even with read-only names on Object.prototype.
        state;
        [singleMemberId];
        previous;
        #list;
        constructor(state, id, previous) {
            this.state = state;
            this[singleMemberId] = id;
            this.previous = previous;
        }
        // Reads can use the captured ID until splice/merge replaces membership.
        // Zero is never a node ID; it tells attr(name) to read the replacement list.
        get ids() { return this.#list ??= Uint32Array.of(this[singleMemberId]); }
        set ids(list) { this.#list = list; this[singleMemberId] = 0; }
    }
    function selection(state, ids, previous) {
        if (typeof ids === 'number') return new Selection(new SingleMember(state, ids, previous));
        const value = { state, ids, previous };
        const target = new Selection(value);
        return state.fast ? target : new Proxy(target, selectionProxy);
    }
    function load(content, options = {}, isDocument = true, fast = false) {
        content = decodeInput(content);
        if (typeof content !== 'string')
            unsupported('load accepts HTML strings or UTF-8 byte arrays.');
        options ??= {};
        if (typeof options !== 'object' || Array.isArray(options))
            throw new TypeError('Expected parser options');
        for (const key of Object.keys(options))
            if (!loadOptionNames.includes(key))
                unsupported(`Unsupported parser option: ${key}`);
        const scriptingEnabled = options.scriptingEnabled;
        if (scriptingEnabled !== undefined && typeof scriptingEnabled !== 'boolean')
            throw new TypeError('Expected scriptingEnabled boolean');
        if (typeof isDocument !== 'boolean')
            throw new TypeError('Expected isDocument boolean');
        const execution = options.execution;
        if (execution !== undefined && !executionModes.includes(execution))
            throw new TypeError('Expected buffered or direct execution');
        const xmlMode = options.xmlMode;
        if (xmlMode !== undefined && typeof xmlMode !== 'boolean')
            throw new TypeError('Expected xmlMode boolean');
        const xmlOption = options.xml;
        if (xmlOption !== undefined && typeof xmlOption !== 'boolean' && (!xmlOption || typeof xmlOption !== 'object' || Array.isArray(xmlOption)))
            throw new TypeError('Expected xml boolean or options');
        const xml = Boolean(xmlOption || xmlMode), serialization = snapshotXMLOptions(xmlOption);
        const flags = xml ? xmlFlags(serialization) : 0, baseURI = options.baseURI;
        const state = {
            owner: null, xml, serialization, fast,
            direct: execution === 'direct', wrappers: new Map(), data: new Map(), baseURI,
            words: null, payload: null, wordLength: 0, byteLength: 0,
            usedWords: null, usedPayload: null, callbackIds: null,
            containsIds: null, attributeSnapshot: null, treeVersion: 0, mutationVersion: 0,
            selectorAliases: null, api: $,
        };
        // Resource fields are mutable from construction, including the null value
        // used at disposal. The owner alone records whether the document is live.
        // A six-word header and one ID fit a scalar command exactly. The first
        // write can use the whole array without allocating a subarray.
        state.words = state.usedWords = new Uint32Array(7);
        state.payload = new Uint8Array(64);
        const rootIds = Uint32Array.of(1);
        function $(input, context) {
            alive(state);
            if (!input)
                return selection(state, empty);
            if (typeof input !== 'string') {
                if (context !== undefined)
                    unsupported('Node inputs with a context are not supported.');
                return selection(state, inputIds(state, input));
            }
            if (input.trimStart().startsWith('<') && input.trimEnd().endsWith('>')) {
                const result = selection(state, edit(state, 1, empty, empty, input));
                if (context && typeof context === 'object' && !(context instanceof NodeHandle) && !isSelection(context) && !Array.isArray(context))
                    for (const [key, value] of Object.entries(context))
                        typeof result[key] === 'function' ? result[key](value) : result.attr(key, value);
                return result;
            }
            if (context !== undefined && typeof context !== 'string') {
                const contextState = isSelection(context) || context instanceof NodeHandle ? context._state.state : undefined;
                if (contextState && contextState !== state)
                    return contextState.api(context).find(input);
            }
            let roots;
            if (typeof context === 'string' && context.trimStart().startsWith('<')) {
                const fragment = $(context);
                roots = fragment.length ? inputIds(state, fragment.get(0).parent) : empty;
            }
            else
                roots = context === undefined ? rootIds : typeof context === 'string' ? $(context)._state.ids : inputIds(state, context);
            // Query selections retain their context for end()/addBack(). Bare
            // node contexts stay as IDs until that previous selection is used.
            const previous = context === undefined || typeof context === 'string' ? rootIds
                : isSelection(context) ? context : roots;
            return selection(state, query(state, input, roots), previous);
        }
        $.prototype = Selection.prototype;
        $.root = () => { alive(state); return selection(state, rootIds); };
        $.html = (input, options) => {
            if (input && typeof input === 'object' && !(input instanceof NodeHandle) && !isSelection(input) && !Array.isArray(input)) {
                options = input;
                input = undefined;
            }
            if (options !== undefined) {
                const flags = serializerOptions(state, options);
                if (isSelection(input))
                    return input.toString();
                if (flags !== null)
                    return read(state, input == null ? rootIds : $(input)._state.ids, 12 | (flags << 8));
            }
            return input === undefined ? read(state, rootIds, 3) : read(state, $(input)._state.ids, 10);
        };
        $.xml = input => {
            alive(state);
            return isSelection(input) ? input.toString() : read(state, input === undefined ? rootIds : $(input)._state.ids, 11);
        };
        $.text = input => read(state, input === undefined ? rootIds : $(input)._state.ids, 2);
        $.contains = (container, contained) => {
            alive(state);
            return contains(container, contained);
        };
        $.parseHTML = (html, context, keepScripts) => {
            if (typeof html !== 'string' || !html)
                return null;
            const parsed = selection(state, edit(state, 1, empty, empty, html));
            if (keepScripts ?? (typeof context === 'boolean' ? context : false))
                return parsed.get();
            parsed.find('script').remove();
            return parsed.not('script').get();
        };
        $.extract = map => $.root().extract(map);
        $.merge = merge;
        $.load = fast ? loadFast : load;
        $.flush = () => flush(state);
        $.dispose = () => {
            if (state.owner === null)
                return;
            kernel.dispose(state.owner);
            state.owner = null;
            // Releasing the buffers discards the queue. Resetting untouched
            // lengths can deoptimize V8 reads on other live documents.
            state.words = state.payload = null;
            state.usedWords = state.usedPayload = null;
            state.callbackIds = null;
            state.containsIds = state.attributeSnapshot = null;
            state.wrappers.clear();
            state.data.clear();
            state.selectorAliases?.clear();
        };
        // Finish all JavaScript construction before allocating an owner. A
        // throwing getter or construction failure cannot strand a document.
        state.owner = xml ? kernel.createXML(content, flags) : kernel.create(content, scriptingEnabled ?? true, !isDocument);
        return $;
    }
    function contains(container, contained) {
        if (!(container instanceof NodeHandle) || !(contained instanceof NodeHandle))
            throw new TypeError('Expected GroveDOM node handles');
        const a = container._state, b = contained._state;
        if (a.state !== b.state) {
            alive(a.state);
            alive(b.state);
            return false;
        }
        // The read validates the shared owner before touching the kernel.
        const ids = a.state.containsIds ??= new Uint32Array(2);
        ids[0] = a.id;
        ids[1] = b.id;
        return Boolean(read(a.state, ids, 15));
    }
    function arrayLike(value) {
        if (Array.isArray(value) || isSelection(value))
            return true;
        if (value === null || typeof value !== 'object' || !Number.isSafeInteger(value.length) || value.length < 0)
            return false;
        for (let i = 0; i < value.length; i++)
            if (!(i in value))
                return false;
        return true;
    }
    function merge(first, second) {
        if (!arrayLike(first) || !arrayLike(second))
            return undefined;
        if (isSelection(first)) {
            const record = entry(first), added = inputIds(record.state, isSelection(second) ? second : Array.from(second));
            const ids = new Uint32Array(record.ids.length + added.length);
            ids.set(record.ids);
            ids.set(added, record.ids.length);
            record.ids = ids;
        }
        else {
            let length = first.length;
            const count = second.length;
            if (isSelection(second)) {
                for (let i = 0; i < count; i++) first[length++] = second.get(i);
            } else {
                for (let i = 0; i < count; i++) first[length++] = second[i];
            }
            first.length = length;
        }
        return first;
    }
    function loadFast(content, options, isDocument) { return load(content, options, isDocument, true); }
    return { load, loadFast, contains, merge };
}
