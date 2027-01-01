import { PackageURL } from 'packageurl-js'

import * as exec from '@actions/exec'
import * as core from '@actions/core'
import { PackageCache } from '@github/dependency-submission-toolkit'

import { parseGoModGraph, parseGoList } from './parse'
import { findMatchingPackage } from './match'

export async function processGoGraph (
  goModDir: string,
  directDependencies: Array<PackageURL>,
  indirectDependencies: Array<PackageURL>
): Promise<PackageCache> {
  console.log(`Running 'go mod graph' in ${goModDir}`)
  const goModGraph = await exec.getExecOutput('go', ['mod', 'graph'], {
    cwd: goModDir
  })
  if (goModGraph.exitCode !== 0) {
    core.error(goModGraph.stderr)
    core.setFailed("'go mod graph' failed!")
    throw new Error("Failed to execute 'go mod graph'")
  }

  /* add all direct and indirect packages to a new PackageCache */
  const cache = new PackageCache()
  directDependencies.forEach((pkg) => {
    cache.package(pkg)
  })
  indirectDependencies.forEach((pkg) => {
    cache.package(pkg)
  })

  const packageAssocList = parseGoModGraph(goModGraph.stdout)
  packageAssocList.forEach(([parentPkg, childPkg]) => {
    /* Look up the parent package in the cache. go mod graph will return
     * multiple versions of packages with the same namespace and name. We
     * select only package versions used in the Go build target. */
    const targetPackage = cache.lookupPackage(parentPkg)
    if (!targetPackage) return

    /* Look up the child package in the cache by namespace+name. The child
     * version specified by go mod graph is not guaranteed to be the one
     * selected when building Go build targets, so we match on
     * namespace+name (which uniquely identifies a Go module). */
    const match = findMatchingPackage(cache, childPkg)
    if (!match) return

    // create the dependency relationship
    targetPackage.dependsOn(match)
  })

  return cache
}

// For a specific Go _build target_, this template lists dependencies used in
// the build target, prefixed with "direct" or "indirect" so a single
// 'go list' run replaces the previous two. It does not provide association
// between the dependencies (i.e. which dependencies depend on which)
// eslint-disable-next-line quotes
// eslint-disable-next-line no-useless-escape
const GO_DEPS_TEMPLATE =
  '{{define "D"}}direct {{.Path}}@{{.Version}}{{end}}{{define "I"}}indirect {{.Path}}@{{.Version}}{{end}}{{with .Module}}{{if not .Main}}{{if .Replace}}{{if .Indirect}}{{template "I" .Replace}}{{else}}{{template "D" .Replace}}{{end}}{{else}}{{if .Indirect}}{{template "I" .}}{{else}}{{template "D" .}}{{end}}{{end}}{{end}}{{end}}'

export async function processGoDependencies (
  goModDir: string,
  goBuildTarget: string
): Promise<{
  directDependencies: Array<PackageURL>
  indirectDependencies: Array<PackageURL>
}> {
  console.log(
    `go package detection in ${goModDir} on build target ${goBuildTarget}`
  )
  const goList = await exec.getExecOutput(
    'go',
    ['list', '-deps', '-f', GO_DEPS_TEMPLATE, goBuildTarget],
    { cwd: goModDir }
  )
  if (goList.exitCode !== 0) {
    core.error(goList.stderr)
    core.setFailed("'go list' failed!")
    throw new Error("Failed to execute 'go list'")
  }

  const direct: string[] = []
  const indirect: string[] = []
  goList.stdout.split('\n').forEach((line) => {
    if (line.startsWith('direct ')) direct.push(line.slice(7))
    else if (line.startsWith('indirect ')) indirect.push(line.slice(9))
  })

  return {
    directDependencies: parseGoList(direct.join('\n')),
    indirectDependencies: parseGoList(indirect.join('\n'))
  }
}
