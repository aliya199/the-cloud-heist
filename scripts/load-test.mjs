import { randomUUID } from 'node:crypto'
import process from 'node:process'
import { createClient } from '@supabase/supabase-js'

const required = [
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'CLOUD_HEIST_HOST_PIN',
]

for (const name of required) {
  if (!process.env[name]) {
    throw new Error(`Missing ${name}. Set it in the shell before running the load test.`)
  }
}

const url = process.env.VITE_SUPABASE_URL
const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const playerCount = Number(process.env.CLOUD_HEIST_LOAD_TEST_PLAYERS ?? 100)
if (!Number.isInteger(playerCount) || playerCount < 1 || playerCount > 100) {
  throw new Error('CLOUD_HEIST_LOAD_TEST_PLAYERS must be an integer from 1 to 100.')
}
const testRunId = randomUUID()
const serviceClient = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})
const publicClient = createClient(url, publishableKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

console.log(`Starting concurrent ${playerCount}-player load test (${testRunId}).`)

let created = []
let failure

try {
  const results = await Promise.allSettled(
    Array.from({ length: playerCount }, (_, index) =>
      serviceClient.rpc('create_test_player', {
        p_display_name: `Load test ${String(index + 1).padStart(3, '0')}`,
        p_player_token: randomUUID(),
        p_test_run_id: testRunId,
      }),
    ),
  )

  const rejected = results.filter((result) => result.status === 'rejected')
  const rpcErrors = results
    .filter((result) => result.status === 'fulfilled' && result.value.error)
    .map((result) => result.value.error.message)
  if (rejected.length || rpcErrors.length) {
    throw new Error(
      `Player creation failed: ${[...rpcErrors, ...rejected.map((result) => result.reason.message)].join('; ')}`,
    )
  }

  created = results.map((result) => result.value.data)
  const ids = created.map((player) => player.playerId)
  const agents = created.map((player) => player.agent)
  const counts = Object.fromEntries(
    ['NOVA', 'PIXEL', 'MISCHIEF', 'LUNA'].map((agent) => [
      agent,
      agents.filter((assigned) => assigned === agent).length,
    ]),
  )

  if (ids.some((id) => !/^(NOVA|PIXEL|MISCHIEF|LUNA)-\d{3,}$/.test(id))) {
    throw new Error('One or more generated player IDs do not match the required format.')
  }
  if (new Set(ids).size !== playerCount) {
    throw new Error('Player IDs are not unique.')
  }
  if (Math.max(...Object.values(counts)) - Math.min(...Object.values(counts)) > 1) {
    throw new Error(`Agent assignment is not balanced: ${JSON.stringify(counts)}`)
  }

  console.log(`PASS: ${playerCount} unique player IDs; agent distribution differs by at most one.`)
  console.log(`Agent counts: ${JSON.stringify(counts)}`)
} catch (error) {
  failure = error
} finally {
  const { data: reset, error: resetError } = await publicClient.rpc(
    'reset_test_data',
    {
      p_host_pin: process.env.CLOUD_HEIST_HOST_PIN,
      p_test_run_id: testRunId,
    },
  )

  if (resetError) {
    failure = new Error(
      `${failure ? `${failure.message}; ` : ''}Test cleanup failed: ${resetError.message}`,
    )
  } else if (!reset?.ok) {
    failure = new Error(
      `${failure ? `${failure.message}; ` : ''}Test cleanup failed: ${reset?.error ?? 'unknown error'}`,
    )
  } else {
    console.log(`Cleaned up ${reset.deleted} fake players.`)
  }
}

if (failure) {
  console.error(failure.message)
  process.exitCode = 1
}
