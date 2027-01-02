export const empty = new Uint32Array();
export const singleMemberId = Symbol('singleMemberId');
export const boolAttributes = new Set('autofocus autoplay async checked controls defer disabled hidden loop multiple open readonly required scoped selected'.split(' '));
export function unsupported(message) {
    const error = new Error(message);
    error.code = 'ERR_GROVEDOM_UNSUPPORTED';
    throw error;
}
// Selectors and live attributes must see every queued or immediate change.
export function invalidateReads(state) {
    state.attributeSnapshot = null;
    state.mutationVersion++;
}
export function alive(state) {
    if (state.owner === null) {
        const error = new Error('Document has been disposed');
        error.code = 'ERR_GROVEDOM_DISPOSED';
        throw error;
    }
}
