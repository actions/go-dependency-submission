import type { Snapshot } from '@github/dependency-submission-toolkit'

const mockSubmitSnapshot = jest.fn()

jest.mock('@actions/github', () => ({
  context: {
    sha: 'context-sha',
    ref: 'refs/heads/main',
    eventName: 'push',
    payload: {},
    job: 'test',
    runId: 1
  }
}))

jest.mock('@github/dependency-submission-toolkit', () => ({
  ...jest.requireActual('@github/dependency-submission-toolkit'),
  submitSnapshot: mockSubmitSnapshot
}))

jest.mock('./process', () => ({
  processGoDirectDependencies: jest.fn().mockResolvedValue([]),
  processGoIndirectDependencies: jest.fn().mockResolvedValue([]),
  processGoGraph: jest.fn().mockResolvedValue({})
}))

const originalEnv = process.env

const runAction = async (inputs: Record<string, string>): Promise<Snapshot> => {
  for (const [name, value] of Object.entries(inputs)) {
    process.env[`INPUT_${name.toUpperCase()}`] = value
  }

  const submitted = new Promise<Snapshot>((resolve) => {
    mockSubmitSnapshot.mockImplementation((snapshot: Snapshot) => {
      resolve(snapshot)
      return Promise.resolve()
    })
  })

  jest.isolateModules(() => {
    require('./index')
  })

  return submitted
}

describe('snapshot inputs', () => {
  beforeEach(() => {
    process.env = { ...originalEnv }
    for (const name of [
      'SNAPSHOT-SHA',
      'SNAPSHOT-REF',
      'SHA',
      'REF',
      'DETECTOR-NAME',
      'DETECTOR-URL',
      'DETECTOR-VERSION'
    ]) {
      delete process.env[`INPUT_${name}`]
    }
    process.env['INPUT_GO-MOD-PATH'] = 'go-example/go.mod'
    process.env['INPUT_GO-BUILD-TARGET'] = 'all'
    mockSubmitSnapshot.mockReset()
  })

  afterEach(() => {
    process.env = originalEnv
  })

  test('uses the declared inputs in preference to legacy names', async () => {
    const snapshot = await runAction({
      'snapshot-sha': 'snapshot-sha',
      'snapshot-ref': 'refs/heads/snapshot',
      sha: 'legacy-sha',
      ref: 'refs/heads/legacy'
    })

    expect(snapshot.sha).toBe('snapshot-sha')
    expect(snapshot.ref).toBe('refs/heads/snapshot')
  })

  test.each([
    [{ 'snapshot-sha': 'snapshot-sha' }, 'snapshot-sha', 'refs/heads/main'],
    [
      { 'snapshot-ref': 'refs/heads/snapshot' },
      'context-sha',
      'refs/heads/snapshot'
    ]
  ])(
    'keeps the context value for an omitted input',
    async (inputs, sha, ref) => {
      const snapshot = await runAction(inputs)

      expect(snapshot.sha).toBe(sha)
      expect(snapshot.ref).toBe(ref)
    }
  )

  test('uses the workflow context when no overrides are provided', async () => {
    const snapshot = await runAction({})

    expect(snapshot.sha).toBe('context-sha')
    expect(snapshot.ref).toBe('refs/heads/main')
  })

  test('continues to accept the legacy input names', async () => {
    const snapshot = await runAction({
      sha: 'legacy-sha',
      ref: 'refs/heads/legacy'
    })

    expect(snapshot.sha).toBe('legacy-sha')
    expect(snapshot.ref).toBe('refs/heads/legacy')
  })
})
