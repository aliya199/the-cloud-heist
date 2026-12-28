export type Agent = 'NOVA' | 'PIXEL' | 'MISCHIEF' | 'LUNA'

export type GameStage =
  | 'lobby'
  | 'story'
  | 'agents'
  | 'clans'
  | 'squad_hunt'
  | 'vault'
  | 'court'
  | 'awards'

export const playerTokenKey = 'cloud-heist-player-token'

export interface Player {
  playerId: string
  displayName: string
  agent: Agent
}

export interface PlayerProfile extends Player {
  puzzle: string
  secretLine: string
  catchphrase: string
}

export interface Teammate {
  playerId: string
  displayName: string
  agent: Agent
  isFake: boolean
}

export interface Squad {
  code: string
  teammates: Teammate[]
  memberCount: number
  neededAgents: Agent[]
}

export interface VaultState extends Squad {
  puzzle: string
  secretLine: string
  triesLeft: number
  frozenUntil: string | null
  solved: boolean
  points: number
  outcome: 'idle' | 'wrong' | 'frozen' | 'exhausted' | 'solved'
}

export interface HostSnapshot {
  stage: GameStage
  stageChangedAt: string
  playerCount: number
  squads: number
  solvedSquads: number
  leaderboard: Array<{ code: string; points: number; solvedAt: string }>
  squadList: Array<{
    code: string
    memberCount: number
    triesLeft: number
    frozenUntil: string | null
    solved: boolean
  }>
}

export interface GameApi {
  joinGame(displayName: string, playerToken: string): Promise<Player>
  getMyPlayer(playerToken: string): Promise<PlayerProfile>
  getEventStage(): Promise<{ stage: GameStage; stageChangedAt: string }>
  createSquad(playerToken: string): Promise<Squad>
  getMySquad(playerToken: string): Promise<Squad | null>
  joinSquad(playerToken: string, code: string): Promise<Squad>
  getVault(playerToken: string): Promise<VaultState>
  submitVaultCode(playerToken: string, code: string): Promise<VaultState>
  getHostSnapshot(pin: string): Promise<HostSnapshot>
  setHostStage(pin: string, stage: GameStage): Promise<HostSnapshot>
  resetSquadVault(pin: string, code: string): Promise<HostSnapshot>
}

export const gameStages: GameStage[] = [
  'lobby',
  'story',
  'agents',
  'clans',
  'squad_hunt',
  'vault',
  'court',
  'awards',
]

export const stageLabels: Record<GameStage, string> = {
  lobby: 'Lobby',
  story: 'Story',
  agents: 'Agent reveal',
  clans: 'Twin Clans',
  squad_hunt: 'Squad hunt',
  vault: 'Vault',
  court: 'Crazy court',
  awards: 'Awards',
}

export const demoMode =
  import.meta.env.DEV &&
  (import.meta.env.VITE_CLOUD_HEIST_DEMO === 'true' ||
    !import.meta.env.VITE_SUPABASE_URL ||
    !import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)

let apiPromise: Promise<GameApi> | undefined

async function loadGameApi(): Promise<GameApi> {
  if (demoMode) {
    return import('./mock').then((module) => module.mockGameApi)
  }
  const module = await import('./supabase-api')
  return module.supabaseGameApi
}

async function api(): Promise<GameApi> {
  apiPromise ??= loadGameApi()
  return apiPromise
}

export async function joinGame(displayName: string, playerToken: string) {
  return (await api()).joinGame(displayName, playerToken)
}

export async function getMyPlayer(playerToken: string) {
  return (await api()).getMyPlayer(playerToken)
}

export async function getEventStage() {
  return (await api()).getEventStage()
}

export async function createSquad(playerToken: string) {
  return (await api()).createSquad(playerToken)
}

export async function getMySquad(playerToken: string) {
  return (await api()).getMySquad(playerToken)
}

export async function joinSquad(playerToken: string, code: string) {
  return (await api()).joinSquad(playerToken, code)
}

export async function getVault(playerToken: string) {
  return (await api()).getVault(playerToken)
}

export async function submitVaultCode(playerToken: string, code: string) {
  return (await api()).submitVaultCode(playerToken, code)
}

export async function getHostSnapshot(pin: string) {
  return (await api()).getHostSnapshot(pin)
}

export async function setHostStage(pin: string, stage: GameStage) {
  return (await api()).setHostStage(pin, stage)
}

export async function resetSquadVault(pin: string, code: string) {
  return (await api()).resetSquadVault(pin, code)
}

export async function resetLocalDemo(pin: string): Promise<void> {
  if (!demoMode) {
    throw new Error('Local demo reset is only available in development demo mode.')
  }
  const module = await import('./mock')
  await module.resetDemoData(pin)
}
