import { AsyncLocalStorage } from 'node:async_hooks';

// Offline replay helper. Keep nested $.load() documents in the same scope
// through serialization; concurrent resource callbacks need separate owners.
export function createEngineAdapter(loadDocument) {
  const scopes = new AsyncLocalStorage();
  function load(...args) {
    const scope = scopes.getStore();
    if (!scope || scope.closed) throw new Error('DOM load requires an active engine document scope');
    const $ = loadDocument(...args);
    scope.documents.add($);
    $.load = load;
    return $;
  }
  async function run(callback) {
    const scope = { documents: new Set(), closed: false };
    return scopes.run(scope, async () => {
      try { return await callback(); }
      finally {
        scope.closed = true;
        try { for (const $ of scope.documents) $.dispose?.(); }
        finally { scope.documents.clear(); }
      }
    });
  }
  return { load, run };
}
