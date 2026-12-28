import type {
  Agent,
  GameApi,
  GameStage,
  HostSnapshot,
  Player,
  PlayerProfile,
  Squad,
  Teammate,
  VaultState,
} from './game'
import { playerTokenKey } from './game'

const storageKey = 'cloud-heist-demo-v1'
export const demoHostPin = '2468'
const demoVaultCode = '7230'
const agents: Agent[] = ['NOVA', 'PIXEL', 'MISCHIEF', 'LUNA']
const cards: Record<Agent, Omit<PlayerProfile, 'playerId' | 'displayName'>> = {
  NOVA: {
    agent: 'NOVA',
    puzzle: 'How many vowels are in the word CLOUD?',
    secretLine: 'The 2 goes in slot 2.',
    catchphrase: 'Follow me. I have a plan. Mostly.',
  },
  PIXEL: {
    agent: 'PIXEL',
    puzzle: '0111 is 4 + 2 + 1. What number is that?',
    secretLine: 'The 7 goes first.',
    catchphrase: 'It works on my machine.',
  },
  MISCHIEF: {
    agent: 'MISCHIEF',
    puzzle: 'How many words in “Simple Storage Service” start with S?',
    secretLine: 'The vowel digit (2) goes last.',
    catchphrase: 'Would I ever lie? (Yes.)',
  },
  LUNA: {
    agent: 'LUNA',
    puzzle: 'What is the middle digit in 404?',
    secretLine: 'The 0 comes right after the 3.',
    catchphrase: 'Someone here is acting sus.',
  },
}

interface DemoPlayer extends Player {
  token: string
}

interface DemoSquad {
  code: string
  members: Teammate[]
  triesUsed: number
  frozenUntil: number | null
  solvedAt: string | null
  points: number
}

interface DemoState {
  players: DemoPlayer[]
  squads: DemoSquad[]
  stage: GameStage
  stageChangedAt: string
  nextId: Record<Agent, number>
}

function readState(): DemoState {
  const raw = localStorage.getItem(storageKey)
  if (!raw) {
    return {
      players: [],
      squads: [],
      stage: 'lobby',
      stageChangedAt: new Date().toISOString(),
      nextId: { NOVA: 1, PIXEL: 1, MISCHIEF: 1, LUNA: 1 },
    }
  }
  const state: DemoState = JSON.parse(raw)
  if (!Array.isArray(state.players) || !Array.isArray(state.squads)) {
    throw new Error('Demo save is invalid. Use the reset demo button and try again.')
  }
  return state
}

function saveState(state: DemoState) {
  localStorage.setItem(storageKey, JSON.stringify(state))
}

function findPlayer(state: DemoState, token: string): DemoPlayer {
  const player = state.players.find((item) => item.token === token)
  if (!player) {
    throw new Error('Player session was not found. Return home and join again.')
  }
  return player
}

function getTokenPlayer(token: string): DemoPlayer {
  return findPlayer(readState(), token)
}

function getPlayerProfile(player: DemoPlayer): PlayerProfile {
  return {
    playerId: player.playerId,
    displayName: player.displayName,
    ...cards[player.agent],
  }
}

function makeSquadCode(state: DemoState): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const code = Array.from({ length: 4 }, () =>
      chars[Math.floor(Math.random() * chars.length)],
    ).join('')
    if (!state.squads.some((squad) => squad.code === code)) return code
  }
  throw new Error('Could not generate a squad code. Please try again.')
}

function nextSquadState(player: DemoPlayer, squad: DemoSquad): Squad {
  const isMember = squad.members.some(
    (member) => member.playerId === player.playerId,
  )
  const teammates = isMember
    ? squad.members
    : [
        ...squad.members,
        {
          playerId: player.playerId,
          displayName: player.displayName,
          agent: player.agent,
          isFake: false,
        },
      ]
  const memberAgents = new Set(teammates.map((member) => member.agent))
  return {
    code: squad.code,
    teammates,
    memberCount: teammates.length,
    neededAgents: agents.filter((agent) => !memberAgents.has(agent)),
  }
}

function locateSquad(state: DemoState, playerId: string) {
  const squad = state.squads.find((item) =>
    item.members.some((member) => member.playerId === playerId),
  )
  if (!squad) throw new Error('You are not in a squad yet.')
  return squad
}

function squadForPlayer(token: string): Squad | null {
  const state = readState()
  const player = findPlayer(state, token)
  const squad = state.squads.find((item) =>
    item.members.some((member) => member.playerId === player.playerId),
  )
  return squad ? nextSquadState(player, squad) : null
}

function vaultState(player: DemoPlayer): VaultState {
  const state = readState()
  const squad = locateSquad(state, player.playerId)
  const result = nextSquadState(player, squad)
  const isFrozen = squad.frozenUntil !== null && squad.frozenUntil > Date.now()
  return {
    ...result,
    puzzle: cards[player.agent].puzzle,
    secretLine: cards[player.agent].secretLine,
    triesLeft: Math.max(0, 3 - squad.triesUsed),
    frozenUntil: isFrozen ? new Date(squad.frozenUntil!).toISOString() : null,
    solved: squad.solvedAt !== null,
    points: squad.points,
    outcome: isFrozen ? 'frozen' : squad.solvedAt ? 'solved' : 'idle',
  }
}

function hostSnapshot(state: DemoState): HostSnapshot {
  return {
    stage: state.stage,
    stageChangedAt: state.stageChangedAt,
    playerCount: state.players.length,
    squads: state.squads.length,
    solvedSquads: state.squads.filter((squad) => squad.solvedAt).length,
    leaderboard: state.squads
      .filter((squad) => squad.solvedAt)
      .sort((a, b) => a.solvedAt!.localeCompare(b.solvedAt!))
      .map(({ code, points, solvedAt }) => ({
        code,
        points,
        solvedAt: solvedAt!,
      })),
    squadList: state.squads.map((squad) => ({
      code: squad.code,
      memberCount: squad.members.filter((member) => !member.isFake).length,
      triesLeft: Math.max(0, 3 - squad.triesUsed),
      frozenUntil:
        squad.frozenUntil && squad.frozenUntil > Date.now()
          ? new Date(squad.frozenUntil).toISOString()
          : null,
      solved: squad.solvedAt !== null,
    })),
  }
}

export const mockGameApi: GameApi = {
  async joinGame(displayName, playerToken) {
    const state = readState()
    const existing = state.players.find((player) => player.token === playerToken)
    if (existing) return existing
    const name = displayName.trim()
    if (!name || name.length > 30) {
      throw new Error('Enter a name between 1 and 30 characters.')
    }
    if (state.players.length >= 100) throw new Error('The demo is full.')
    const counts = Object.fromEntries(
      agents.map((agent) => [
        agent,
        state.players.filter((player) => player.agent === agent).length,
      ]),
    ) as Record<Agent, number>
    const agent = [...agents].sort(
      (a, b) => counts[a] - counts[b] || agents.indexOf(a) - agents.indexOf(b),
    )[0]
    const player: DemoPlayer = {
      token: playerToken,
      displayName: name,
      agent,
      playerId: `${agent}-${String(state.nextId[agent]).padStart(3, '0')}`,
    }
    state.nextId[agent] += 1
    state.players.push(player)
    saveState(state)
    return player
  },

  async getMyPlayer(playerToken) {
    return getPlayerProfile(getTokenPlayer(playerToken))
  },

  async getEventStage() {
    const state = readState()
    return { stage: state.stage, stageChangedAt: state.stageChangedAt }
  },

  async createSquad(playerToken) {
    const state = readState()
    const player = findPlayer(state, playerToken)
    const existing = state.squads.find((squad) =>
      squad.members.some((member) => member.playerId === player.playerId),
    )
    if (existing) return nextSquadState(player, existing)

    const members: Teammate[] = [
      {
        playerId: player.playerId,
        displayName: player.displayName,
        agent: player.agent,
        isFake: false,
      },
    ]
    for (const agent of agents) {
      if (agent === player.agent) continue
      members.push({
        playerId: `BOT-${agent}`,
        displayName: `${agent[0]}${agent.slice(1).toLowerCase()} teammate`,
        agent,
        isFake: true,
      })
    }
    const squad: DemoSquad = {
      code: makeSquadCode(state),
      members,
      triesUsed: 0,
      frozenUntil: null,
      solvedAt: null,
      points: 0,
    }
    state.squads.push(squad)
    saveState(state)
    return nextSquadState(player, squad)
  },

  async getMySquad(playerToken) {
    return squadForPlayer(playerToken)
  },

  async joinSquad(playerToken, code) {
    const state = readState()
    const player = findPlayer(state, playerToken)
    const squad = state.squads.find(
      (item) => item.code === code.trim().toUpperCase(),
    )
    if (!squad) throw new Error('No squad found with that code.')
    if (squad.members.some((member) => member.playerId === player.playerId)) {
      return nextSquadState(player, squad)
    }
    if (squad.solvedAt) throw new Error('This squad has already solved the vault.')
    if (squad.triesUsed >= 3) {
      throw new Error('This squad has no tries left. Ask the host to reset it.')
    }
    if (squad.members.length < 4) {
      throw new Error('This squad still needs all four agents.')
    }
    if (squad.members.some((member) => member.agent === player.agent)) {
      throw new Error('This squad already has your agent. Find another squad.')
    }
    squad.members = squad.members.filter((member) => !member.isFake)
    squad.members.push({
      playerId: player.playerId,
      displayName: player.displayName,
      agent: player.agent,
      isFake: false,
    })
    saveState(state)
    return nextSquadState(player, squad)
  },

  async getVault(playerToken) {
    return vaultState(getTokenPlayer(playerToken))
  },

  async submitVaultCode(playerToken, code) {
    const player = getTokenPlayer(playerToken)
    const state = readState()
    const squad = locateSquad(state, player.playerId)
    if (squad.solvedAt) return vaultState(player)
    if (squad.frozenUntil && squad.frozenUntil > Date.now()) {
      return { ...(await mockGameApi.getVault(playerToken)), outcome: 'frozen' }
    }
    if (!/^\d{4}$/.test(code)) throw new Error('Enter a 4-digit code.')

    if (code === demoVaultCode) {
      const solvedSquads = state.squads
        .filter((item) => item.solvedAt)
        .sort((a, b) => a.solvedAt!.localeCompare(b.solvedAt!)).length
      squad.solvedAt = new Date().toISOString()
      squad.points = [100, 80, 60][solvedSquads] ?? 40
      saveState(state)
      return { ...(await mockGameApi.getVault(playerToken)), outcome: 'solved' }
    }

    squad.triesUsed += 1
    squad.frozenUntil = Date.now() + 30_000
    saveState(state)
    return {
      ...(await mockGameApi.getVault(playerToken)),
      outcome: squad.triesUsed >= 3 ? 'frozen' : 'wrong',
    }
  },

  async getHostSnapshot(pin) {
    if (pin !== demoHostPin) throw new Error('Incorrect demo host PIN.')
    return hostSnapshot(readState())
  },

  async setHostStage(pin, stage) {
    if (pin !== demoHostPin) throw new Error('Incorrect demo host PIN.')
    const state = readState()
    state.stage = stage
    state.stageChangedAt = new Date().toISOString()
    saveState(state)
    return hostSnapshot(state)
  },

  async resetSquadVault(pin, code) {
    if (pin !== demoHostPin) throw new Error('Incorrect demo host PIN.')
    const state = readState()
    const squad = state.squads.find(
      (item) => item.code === code.trim().toUpperCase(),
    )
    if (!squad) throw new Error('No squad exists with that code.')
    if (squad.solvedAt) throw new Error('A solved squad cannot be reset.')
    squad.triesUsed = 0
    squad.frozenUntil = null
    saveState(state)
    return hostSnapshot(state)
  },
}

export async function resetDemoData(pin: string): Promise<void> {
  if (pin !== demoHostPin) {
    throw new Error('Incorrect demo host PIN.')
  }
  localStorage.removeItem(storageKey)
  localStorage.removeItem(playerTokenKey)
}
