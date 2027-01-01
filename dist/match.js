"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.findMatchingPackage = exports.indexByModulePath = void 0;
// A null namespace and an undefined one are equivalent
const modulePath = (purl) => { var _a; return `${(_a = purl.namespace) !== null && _a !== void 0 ? _a : ''}/${purl.name}`; };
/**
 * Indexes the cache once by namespace+name (which uniquely identifies a Go
 * module), to avoid scanning the whole cache for every edge of the graph.
 */
function indexByModulePath(cache) {
    const index = new Map();
    for (const pkg of cache.packagesMatching({})) {
        const key = modulePath(pkg.packageURL);
        const entry = index.get(key);
        if (entry)
            entry.push(pkg);
        else
            index.set(key, [pkg]);
    }
    return index;
}
exports.indexByModulePath = indexByModulePath;
function findMatchingPackage(index, childPkg) {
    const matches = index.get(modulePath(childPkg));
    if (!matches)
        return undefined;
    if (matches.length !== 1) {
        throw new Error('assertion failed: expected no more than one package in cache with namespace+name. ' +
            'Found: ' +
            JSON.stringify(matches));
    }
    return matches[0];
}
exports.findMatchingPackage = findMatchingPackage;
