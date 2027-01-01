import { PackageURL } from 'packageurl-js'
import { Package, PackageCache } from '@github/dependency-submission-toolkit'

// A null namespace and an undefined one are equivalent
const modulePath = (purl: PackageURL): string =>
  `${purl.namespace ?? ''}/${purl.name}`

/**
 * Indexes the cache once by namespace+name (which uniquely identifies a Go
 * module), to avoid scanning the whole cache for every edge of the graph.
 */
export function indexByModulePath (cache: PackageCache): Map<string, Package[]> {
  const index = new Map<string, Package[]>()
  for (const pkg of cache.packagesMatching({})) {
    const key = modulePath(pkg.packageURL)
    const entry = index.get(key)
    if (entry) entry.push(pkg)
    else index.set(key, [pkg])
  }
  return index
}

export function findMatchingPackage (
  index: Map<string, Package[]>,
  childPkg: PackageURL
): Package | undefined {
  const matches = index.get(modulePath(childPkg))
  if (!matches) return undefined

  if (matches.length !== 1) {
    throw new Error(
      'assertion failed: expected no more than one package in cache with namespace+name. ' +
        'Found: ' +
        JSON.stringify(matches)
    )
  }

  return matches[0]
}
