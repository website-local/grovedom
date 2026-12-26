# Architecture

GroveDOM keeps the application-independent DOM API separate from downloader
resource policy, host loading, transport, and the DOM kernel. Wasm on Node is the
primary target; native and browser entries instantiate independent facades.

## ESM modules

| Module | Responsibility |
|---|---|
| `src/index.js` | Node/Wasm initialization and public functions |
| `src/browser.js` | Async fetch/compile, then synchronous public functions |
| `src/native.js` | Independent Node-API package initialization |
| `src/initialize.js` | Initialization option validation |
| `src/build-config.js` | Constants replaced by the selected build during packaging |
| `src/facade/document.js` | Document ownership, callable `$`, selections and disposal |
| `src/facade/selection.js` | Cheerio-shaped collection methods and selection snapshots |
| `src/facade/nodes.js` | Stable wrappers, raw node properties, XML callbacks |
| `src/facade/operations.js` | Buffered commands, flush/read boundaries and queries |
| `src/facade/collection-helpers.js` | Mapping, classes, insertion and wrapping helpers |
| `src/facade/data.js`, `style.js` | Per-key data caching and inline style parsing |
| `src/facade/options.js` | Parser/serializer option translation |
| `src/wasm/kernel.js` | Portable Wasm transport and instance lifecycle |
| `src/wasm/node.js`, `browser.js` | Host-specific byte loading/decoding |
| `diagnostics/` | Statistics, profiling and developer environment configuration |

Factories bind helpers once per package entry, not per document. Node and browser
share algorithms; Node uses ordinary Buffer decoding. The browser graph imports
no Node modules or globals. Release entries never import diagnostics. No runtime
package/build JSON checks or environment-variable configuration remain.

## Selection modes

`load()` and `loadFast()` share one facade, Selection class and kernel. Each
document records its mode. Selection construction returns either a numeric-index
Proxy for `load()` or the plain Selection for `loadFast()`. DOM algorithms are
maintained once; there are no generated copies, subclasses or delegate methods.
Both modes may be used in one process, and nested `$.load()` retains its mode.

A nonempty fast `eq()` selection captures one node ID. A named attribute
getter reads that ID directly; collection operations materialize the list on
demand. Membership edits replace the list, and the original selection stays
available through `end()`. See the [saved-link comparison](history/fast-selection.md).

Internal operations use IDs and records rather than numeric selection indexing.
Array-first `merge()` reads selection members through `.get()` as each destination
write occurs, retaining mutation and disposal observations from setters. Generic
mapped value collections keep their own numeric indexing. Shared declaration
method lists preserve mode-specific chains without duplicating the API surface.
See [compatibility](compatibility.md#selection-modes) for foreign-context rules
and the [saved-page comparisons](history/fast-selection.md) for performance limits.

## Internal JavaScript state

Use direct properties for library-owned state, including `Selection`,
`NodeHandle` and future classes. Their `_state` records and other undocumented
fields are explicitly unsupported: names, layouts, mutability and enumeration
have **no compatibility promise, even between patch releases**. They are not
included in the public declarations. Applications must not mutate them.

Do not add private fields, WeakMap records or accessor methods merely to hide
state. Any exception needs a visible, measured performance improvement on the
relevant workload. The fast `eq()` record uses an `ids` accessor to materialize
its list on demand; its private `#list` field is independent of host prototype
properties. The shipped runtime does not use WeakMaps.
Developer timing instrumentation separately tracks caller-owned functions and
prototypes weakly, without modifying or retaining those external objects.

Read known handle records directly. Reuse IDs, lengths and node wrappers already
available at a call site; preserve observations that can change across callbacks,
getters, coercion or mutation. Lifetime checks belong at boundaries that need
them, rather than at every helper in a synchronous call chain. In particular,
`wrap` requires a validated live document: reads/traversals validate before
wrapping, while callbacks and iterators recheck when user code can have disposed
the document. Cached attribute observations remain valid only until a write or
disposal clears the snapshot.

The nullable document owner is also the liveness marker. Resource fields start
null and receive their live values before use, so V8 learns that disposal can
change them. Disposal releases queue buffers; it need not rewrite unused queue
lengths and invalidate optimized reads on other documents. Numeric selection
Proxies return `_state` directly and skip index parsing for ordinary method
names. Other property reads preserve their receiver.

## Native C layout

`kernel.h` defines the private binding contract and opaque document type.
`document.h` owns internal document layout; `internal.h` joins private headers.

| Translation unit | Responsibility |
|---|---|
| `kernel.c` | Document creation, parsing, input/transfer buffers and disposal |
| `memory.c` / `.h` | Thread-local allocator accounting and reusable buffers |
| `nodes.c` / `.h` | Node IDs, snapshots, traversal and subtree lifetime |
| `query.c` / `.h` | Selector plans, matching and template traversal |
| `selectors.c` / `.h` | Selector guards and compatibility matching |
| `selector-values.c` / `.h` | ASCII token matching and isolated Unicode selector comparisons |
| `html-select.c` / `.h` | Cheerio/parse5 select insertion modes reached through pinned hooks |
| `serialize.c` / `.h` | Text, HTML serialization and observations |
| `attributes.c` / `.h` | Attribute names, foreign-namespace compatibility and mutation metadata |
| `mutate.c` / `.h` | Fragment edits and ordered mutation dispatch |
| `xml.c` / `.h` | Iterative XML parsing, names and serialization |
| `addon.c` | Thin Node-API binding |
| `wasm-memory.c` | Small Wasm memory helpers |
| `profile.c` / `.h`, `wasm-growth.c` | Macro-guarded native diagnostics |

Lexbor remains pinned, with [reviewed patches](../native/patches/README.md) applied
to verified build-local source copies. ThinLTO permits cross-file optimization.
Helpers stay hidden; the binary operation protocol is private and ships with its
matching JS. There is no protocol version negotiation or plugin framework.

## Commands and reads

Each buffered mutation starts with six unsigned 32-bit words: operation,
target count, then offset and length for each of two UTF-8 operands. The target
IDs follow the header; offsets are relative to the submitted byte view.
The dispatcher checks the header, both ranges and all target IDs before applying
that command. A later error can leave earlier effects in place. The facade clears
the submitted lengths before execution so it cannot replay those effects.

The initial seven-word array holds one header and one target. The byte
buffer starts at 64 bytes. The queue grows each buffer independently and
drops its cached submission view when that buffer changes. A one-node
attribute callback can submit its original ID array even if the callback
or value conversion replaces the selection's membership.

Wasm remembers two interned HTML attribute names per document, one for
even byte lengths and one for odd lengths. A hit requires the same length
and exact UTF-8 spelling. Each new attribute still gets its own value and
namespace restoration. The entries belong to the document's intern table.
XML continues to use its own name table.

When a read follows buffered writes, Wasm transfers command words, read
IDs, payload and the optional attribute name in that order. Fragment edits
can replace the document input buffer, so the kernel copies the name into
that buffer only after applying the writes. Ordinary named reads use the
input buffer directly. The native binding also reads the name after applying
pending commands. Both bindings use the same result kinds. On wasm32 the
result occupies four words for the kind, data pointer, length and scalar.

In a buffered `attr(name, callback)` loop, the next node reads the same
attribute that the preceding callback just set or removed. Wasm can pack
that single command and the next ID directly into transfer scratch and
use the command's name bytes for both operations. The combined name and
value must fit 128 UTF-16 code units. A callback or string conversion that
leaves other commands pending uses the ordinary queue. The last write also
follows the ordinary path, preserving the next observation boundary.

See the [transport review](history/transport-review.md) for the measured
costs and the reasons to keep the command format and flush boundaries.

## Invariants

- One ordered queue per document. Reads execute preceding writes; callbacks see
  mutations in issue order. Errors preserve earlier effects, not transactions.
- Selections snapshot IDs. Wrappers preserve node identity; retained detached
  nodes remain valid until explicit disposal.
- Namespace restoration histories belong to nodes independently of public IDs;
  they transfer on rename and are freed with destroyed unobserved subtrees.
- The parser instance, document, selections and node handles stay in the thread
  that parsed the input. Caller-managed workers own independent documents and
  exchange markup or extracted values. GroveDOM creates no threads or
  shared-document API; cloning or posting handles to another worker is unsupported.
- Release kernel calls do not invoke application callbacks. Shared transfer
  scratch is borrowed only during a synchronous call. Returned strings and
  arrays own their data.
- Disposal discards pending commands and invalidates retained handles. GC cleanup
  is a fallback, not a promptness guarantee.
- Loading snapshots options and finishes JavaScript construction before creating
  the kernel owner. Getter or construction failures cannot strand a document.
- Raw first/last-child reads register only the requested child ID. Reading one
  edge does not expose every sibling or keep replaced siblings alive.
- Raw `parent`, `next` and `prev` getters flush pending writes and pass a single
  ID to the same traversal kernel as selections. They preserve non-element
  neighbors and return cached wrappers.
- Unfiltered `nextAll`, `prevAll` and `parents` can stop at a previously
  collected element on a shared path. Consecutive `siblings` walks under the
  same parent can fill the preceding origin's gap. Filters still see every
  visit before deduplication.
- First-element getters transfer only the first ID; aggregate text, serialization
  and containment keep their required operands. Raw child enumeration wraps the
  traversal result directly into a fresh array without intermediate selections.
- Static `until` traversals test stop conditions in the kernel without exposing
  stop-node handles. Callback traversals follow live relations after tree edits;
  returned selections still retain snapshot membership and identity.
- String `closest` uses the same static traversal transport, matching each
  origin and then its ancestors without registering rejected ancestor IDs.
  If every origin equals the exclusive context, it returns before reading
  the DOM or flushing pending writes.
  Positional/relative selectors and callbacks retain their facade paths.
- Fixed-string class additions and small removals use one synchronous edit per
  nonempty selection. It flushes earlier writes before reading the class and
  visits duplicate IDs in order. Ordinary buffered writes keep their own
  dispatcher. Callbacks run in JavaScript and their return values apply to the
  live class, including edits made inside the callback. Returning an empty
  string or an array with no tokens does not trigger a second DOM read;
  tokens from array getters are resolved before reading the class. Arrays,
  strings with surrogate code units, whole-class toggles and large removals
  retain their JavaScript handling.
- For a single HTML selector such as `a[href]`, the kernel checks attribute
  presence on matching tags during the existing descendant walk. Each
  `find` resolves the tag and attribute names once for all query roots.
  The next search resolves them again so cached selectors see insertions
  and edits. Value comparisons, XML, templates and selectors that need
  compatibility matching keep their existing evaluators.
- Selector guards can reject a child-selector branch using a necessary
  atom on its immediate parent. A tag mask can reject candidates only when
  every active branch requires a tag. Exact checks resolve collisions and
  each query reconsiders previously missing tags and attributes.
- A scoped query records whether it indexed its roots. The matcher uses that
  decision and verifies each index against the current root list. Unscoped
  template queries use the same storage for match order.
- Live attribute enumeration retains one internal map per document. Writes clear
  it before observation, and disposal releases it. Missing keys use ordinary
  attribute lookup; returned attribute snapshots remain independent.
- Attribute callbacks visit the original selection in order, including repeated
  elements. A missing value can also mean a non-element. With at least 32
  positions left, the universal filter checks up to 4,096 IDs at once.
  Node types stay fixed through edits. Each value is still read immediately
  before the callback so nested edits and earlier visits remain visible.
- Scalar containment does not register ancestor handles. Node ID arrays are lazy;
  immediate callbacks borrow a document array and reacquire it after user code.
- Wasm instances use non-shared memory. Growth detaches old views; bindings refresh
  them before access. Pooled instances are reused only after document cleanup.

See [compatibility](compatibility.md) for observable behavior and [memory](memory.md)
for what remains allocated after mutation and disposal.
