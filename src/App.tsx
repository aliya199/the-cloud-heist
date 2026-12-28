import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import confetti from 'canvas-confetti'
import { motion, useReducedMotion } from 'motion/react'
import {
  ArrowRight,
  Check,
  Cloud,
  Copy,
  Crown,
  LockKeyhole,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Timer,
  Trophy,
  UsersRound,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import {
  BrowserRouter,
  Link,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import {
  createSquad,
  demoMode,
  gameStages,
  getEventStage,
  getMySquad,
  getHostSnapshot,
  getMyPlayer,
  getVault,
  joinGame,
  joinSquad,
  playerTokenKey,
  resetLocalDemo,
  resetSquadVault,
  setHostStage,
  stageLabels,
  submitVaultCode,
  type Agent,
  type GameStage,
  type HostSnapshot,
  type PlayerProfile,
  type Squad,
  type VaultState,
} from './lib/game'
import { playSoundEffect, setSoundEffectsEnabled } from './lib/sound-effects'
import './App.css'

const story =
  'The Golden Cloud vanished ten minutes ago. It is locked in a vault with a 4-digit code. Four agents can crack it, only together. One of them cannot stop lying.'

const stageStories: Record<GameStage, { title: string; story: string; task: string }> = {
  lobby: {
    title: 'Cloud City sleeps...',
    story: 'The city is quiet. The heist is about to begin.',
    task: 'Join by name.',
  },
  story: {
    title: 'The case begins',
    story,
    task: 'Listen close. The host will reveal your agent next.',
  },
  agents: {
    title: 'Open your mystery box',
    story: 'Your agent, player ID, catchphrase, and clue are inside.',
    task: 'Reveal your character and remember your ID and catchphrase.',
  },
  clans: {
    title: 'Twin Clans',
    story: 'Find your own kind.',
    task: 'Make a clan name, a war cry, and choose a pose.',
  },
  squad_hunt: {
    title: 'THE HEIST BEGINS!',
    story: 'A squad needs one of each agent to crack the vault.',
    task: 'Find one Nova, Pixel, Mischief, and Luna; join by squad code.',
  },
  vault: {
    title: 'The vault',
    story: 'Mischief always lies.',
    task: 'Say your own secret line aloud; do not show your screen. Your squad has 3 tries. A wrong try freezes the vault for 30 seconds.',
  },
  court: {
    title: 'Crazy court',
    story: 'The court wants answers.',
    task: 'Perform your squad’s card for the room.',
  },
  awards: {
    title: 'The Golden Cloud returns!',
    story: 'The agents saved Cloud City. Celebrate your heist!',
    task: 'Take a bow and enjoy the confetti.',
  },
}

function StageTitleCard({ stage }: { stage: GameStage }) {
  const reduceMotion = useReducedMotion()
  const content = stageStories[stage]
  return (
    <motion.section
      className="mb-5 rounded-2xl border-[3px] border-[#201b26] bg-white p-4 text-center shadow-[4px_4px_0_#201b26] sm:p-5"
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={reduceMotion ? undefined : { opacity: 1 }}
      transition={{ duration: 0.35 }}
    >
      <p className="text-xs font-black uppercase tracking-[0.18em]">Live stage · {stageLabels[stage]}</p>
      <h1 className="headline-sticker mt-2 text-3xl font-black sm:text-4xl">{content.title}</h1>
      <p className="mx-auto mt-3 max-w-2xl text-base font-bold leading-relaxed">{content.story}</p>
      <p className="mt-3 rounded-xl bg-[#e7dcff] p-3 text-sm font-black">
        Your move: {content.task}
      </p>
    </motion.section>
  )
}

type AgentPortraitState = 'idle' | 'question' | 'error' | 'shocked' | 'completed'

function agentPortrait(agent: Agent, state: AgentPortraitState) {
  return `/agents/${agent.toLowerCase()}-${state}.webp`
}

function playerToken() {
  let token = localStorage.getItem(playerTokenKey)
  if (!token) {
    token = crypto.randomUUID()
    localStorage.setItem(playerTokenKey, token)
  }
  return token
}

function readPlayerToken() {
  return localStorage.getItem(playerTokenKey)
}

function AppFrame({ children }: { children: ReactNode }) {
  const [soundEnabled, setSoundEnabled] = useState(
    () => localStorage.getItem('cloud-heist-sound-effects') === 'true',
  )

  function toggleSound() {
    const enabled = !soundEnabled
    setSoundEnabled(enabled)
    setSoundEffectsEnabled(enabled)
    localStorage.setItem('cloud-heist-sound-effects', String(enabled))
    if (enabled) playSoundEffect('join')
  }

  useEffect(() => {
    setSoundEffectsEnabled(soundEnabled)
  }, [soundEnabled])

  return (
    <div className="app-shell min-h-svh bg-transparent text-[#201b26]">
      <header className="site-header">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-3 sm:px-7">
        <Link to="/" className="brand-link flex items-center gap-2 font-black tracking-tight">
          <span className="brand-mark grid size-10 place-items-center rounded-xl border-[3px] border-[#201b26] bg-[#ffcf4a]">
            <Cloud size={23} strokeWidth={3} />
          </span>
          <span className="text-[0.98rem] sm:text-lg">The Cloud Heist</span>
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundEnabled ? 'Turn sound effects off' : 'Turn sound effects on'}
            aria-pressed={soundEnabled}
            className="button-sticker size-10 min-h-10 shrink-0 border-[3px] border-[#201b2b] bg-[#d7c6fb] text-[#211b2b] shadow-[0_3px_0_#211b2b]"
          >
            {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          {demoMode && (
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#201b26] bg-[#c4f1d0] px-2.5 py-1 text-[10px] font-black uppercase tracking-wide sm:px-3 sm:text-xs">
              <span className="size-2 rounded-full bg-[#1f8d53]" />
              Demo mode
            </span>
          )}
        </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 pb-12 sm:px-7">
        {children}
      </main>
      {demoMode && (
        <footer className="mx-auto max-w-6xl px-4 pb-6 text-center text-xs font-semibold text-[#6c6372] sm:px-7">
          Local demo data is saved in this browser only. Demo answers are for
          testing, not live play.
        </footer>
      )}
    </div>
  )
}

function Panel({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={`panel p-5 sm:p-7 ${className}`}
    >
      {children}
    </section>
  )
}

function Button({
  children,
  disabled,
  onClick,
  type = 'button',
  tone = 'yellow',
}: {
  children: ReactNode
  disabled?: boolean
  onClick?: () => void
  type?: 'button' | 'submit'
  tone?: 'yellow' | 'pink' | 'mint' | 'white'
}) {
  const reduceMotion = useReducedMotion()
  const tones = {
    yellow: 'bg-[#ffcf4a]',
    pink: 'bg-[#ffb8d2]',
    mint: 'bg-[#bdeecb]',
    white: 'bg-white',
  }
  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={onClick}
      whileHover={reduceMotion ? undefined : { scale: 1.015 }}
      whileTap={reduceMotion ? undefined : { scale: 0.97, y: 2 }}
      className={`button-sticker min-h-12 border-[3px] border-[#201b26] px-5 py-3 font-black shadow-[4px_4px_0_#201b26] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[2px_2px_0_#201b26] disabled:cursor-not-allowed disabled:opacity-50 ${tones[tone]}`}
    >
      {children}
    </motion.button>
  )
}

function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <p
      role="alert"
      className="mt-4 rounded-xl border-2 border-[#aa184d] bg-[#fff0f4] p-3 text-sm font-bold text-[#7d123b]"
    >
      {children}
    </p>
  )
}

function HomePage() {
  const navigate = useNavigate()
  const reduceMotion = useReducedMotion()
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function startGame(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await joinGame(name, playerToken())
      playSoundEffect('join')
      navigate('/lobby')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not join the game.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto grid min-h-[78svh] max-w-5xl items-center gap-7 py-5 lg:grid-cols-[1.05fr_0.95fr]">
      <div className="text-center lg:text-left">
        <StageTitleCard stage="lobby" />
        <p className="mx-auto mt-3 max-w-xl text-sm font-black text-[#c4cfca] lg:mx-0">
          A live, host-guided Cloud City mystery.
        </p>
      </div>

      <Panel className="mx-auto w-full max-w-md rotate-[0.5deg]">
        <motion.div
          aria-hidden="true"
          className="mx-auto mb-5 grid size-32 rotate-3 place-items-center rounded-[2rem] border-[5px] border-[#201b26] bg-[#ffcf4a] text-6xl shadow-[7px_7px_0_#201b26]"
          initial={reduceMotion ? false : { opacity: 0, scale: 0.85 }}
          animate={
            reduceMotion
              ? undefined
              : { opacity: 1, scale: 1, x: [0, -4, 4, -3, 3, 0] }
          }
          transition={{ duration: 0.55, ease: 'easeOut' }}
        >
          <span className="hero-box-float">📦</span>
        </motion.div>
        <h2 className="text-center text-2xl font-black">        <span className="inline-flex items-center justify-center gap-2">
          <Sparkles size={20} strokeWidth={2.7} /> Open the mystery box
        </span></h2>
        <p className="mt-2 text-center text-sm font-semibold text-[#625a67]">
          Pick your name. The box picks your agent.
        </p>
        <form className="mt-5 space-y-3" onSubmit={startGame}>
          <label className="block text-left text-sm font-black" htmlFor="player-name">
            Your name
          </label>
          <input
            id="player-name"
            autoComplete="nickname"
            maxLength={30}
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Sky"
            className="min-h-12 w-full rounded-xl border-[3px] border-[#201b26] bg-[#fffaf0] px-4 font-bold outline-none focus:ring-4 focus:ring-[#ffcf4a]/60"
          />
          <Button type="submit" disabled={busy}>
            {busy ? 'Shaking the box…' : <><Sparkles size={18} /> Open my box <ArrowRight size={18} /></>}
          </Button>
        </form>
        <ErrorNote>{error}</ErrorNote>
        {!demoMode && (
          <p className="mt-4 text-xs font-semibold text-[#6c6372]">
            Supabase mode is active. If joining fails, verify the base schema and live RPC SQL are installed.
          </p>
        )}
      </Panel>
    </div>
  )
}

function useProfile() {
  const [profile, setProfile] = useState<PlayerProfile | null>(null)
  const [error, setError] = useState('')
  const token = readPlayerToken()

  useEffect(() => {
    if (!token) return
    let active = true
    getMyPlayer(token)
      .then((value) => {
        if (active) setProfile(value)
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Could not load agent.')
      })
    return () => {
      active = false
    }
  }, [token])

  return {
    profile,
    error: !token && !profile ? 'Join the game first to reveal your agent.' : error,
  }
}

function AgentPage() {
  const { profile, error } = useProfile()
  const reduceMotion = useReducedMotion()
  if (!profile) {
    return (
      <Panel className="mx-auto mt-10 max-w-xl text-center">
        <p className="text-lg font-black">{error || 'Revealing your agent…'}</p>
        {error && <Link className="mt-3 inline-block font-black underline" to="/">Go to the story</Link>}
      </Panel>
    )
  }
  return (
    <div className="mx-auto max-w-3xl py-8">
      <StageTitleCard stage="agents" />
      <motion.section
        className="mt-4 grid items-center gap-6 rounded-[1.7rem] border-[3px] border-[#201b26] bg-white p-5 shadow-[6px_6px_0_#201b26] sm:grid-cols-[0.85fr_1.15fr] sm:p-7"
        initial={reduceMotion ? false : { opacity: 0, rotateY: -70, y: 12 }}
        animate={reduceMotion ? undefined : { opacity: 1, rotateY: 0, y: 0 }}
        transition={{ duration: 0.55, ease: 'easeOut' }}
      >
        <div className="agent-portrait-frame relative mx-auto w-full max-w-[20rem] overflow-hidden rounded-[1.5rem] border-[3px] border-[#201b26] bg-[#fff6d8]">
          <motion.div
            className="aspect-square w-full p-4"
            initial={reduceMotion ? false : agentStartPose(profile.agent)}
            animate={reduceMotion ? undefined : agentEndPose(profile.agent)}
            transition={{
              duration: profile.agent === 'LUNA' ? 1.8 : 0.6,
              ease: 'easeOut',
            }}
          >
            <img
              src={agentPortrait(profile.agent, 'idle')}
              alt={`${profile.agent} agent`}
              className="size-full object-contain"
            />
          </motion.div>
          {profile.agent === 'LUNA' && !reduceMotion && (
            <motion.div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-5 w-7 rounded-full bg-white/50 blur-sm"
              initial={{ x: -40, opacity: 0 }}
              animate={{ x: 280, opacity: [0, 0.9, 0] }}
              transition={{ duration: 1.6, delay: 0.2, ease: 'easeInOut' }}
            />
          )}
        </div>
        <div>
          <p className="text-sm font-black uppercase tracking-widest text-[#675f6b]">Your agent</p>
          <h1 className="mt-1 text-5xl font-black tracking-tight">{profile.agent}</h1>
          <p className="art-accent-soft mt-3 flex items-center gap-2 rounded-xl border-2 border-[#201b26] bg-[#ffcf4a] p-3 font-black">
            <Sparkles className="shrink-0" size={18} />
            {profile.catchphrase}
          </p>
          <p className="mt-4 text-xs font-black uppercase tracking-widest text-[#675f6b]">Player ID</p>
          <p className="mt-1 inline-block rounded-lg border-2 border-[#201b26] bg-white px-3 py-1 font-mono text-lg font-black">
            {profile.playerId}
          </p>
          <p className="mt-4 text-sm font-bold text-[#625a67]">
            Your clue is yours to share. Keep this page open; the host will move everyone together.
          </p>
          <div className="agent-clue-card mt-5">
            <p className="text-xs font-black uppercase tracking-widest">Your clue question</p>
            <p className="mt-1 text-lg font-black">{profile.puzzle}</p>
            <details className="mt-3">
              <summary className="agent-clue-reveal">Tap to reveal your secret line</summary>
              <p className="mt-2 rounded-xl border-2 border-[#8b6ac8] bg-[#e7dcff] p-3 font-bold">
                {profile.secretLine}
              </p>
            </details>
          </div>
          <p className="mt-5 rounded-xl bg-[#e7dcff] p-3 text-sm font-black">
            Next: the host will send everyone to Twin Clans.
          </p>
        </div>
      </motion.section>
    </div>
  )
}

function LobbyPage() {
  return (
    <div className="mx-auto max-w-2xl py-10">
      <StageTitleCard stage="lobby" />
      <Panel className="text-center">
        <p className="text-2xl font-black">You’re in. Stay close.</p>
        <p className="mt-4 text-base font-bold">
          The host controls the game. Keep this page open; your phone follows each stage automatically.
        </p>
        <div className="art-accent-soft mx-auto mt-6 inline-flex items-center gap-2 border-2 px-4 py-2 font-black">
          <UsersRound size={18} />
          Waiting for the host
        </div>
      </Panel>
    </div>
  )
}

function StoryStagePage() {
  return (
    <div className="mx-auto max-w-3xl py-10">
      <StageTitleCard stage="story" />
    </div>
  )
}

function agentStartPose(agent: PlayerProfile['agent']) {
  switch (agent) {
    case 'NOVA':
      return { opacity: 0, y: 28 }
    case 'PIXEL':
      return { opacity: 0, y: -8, scale: 0.96 }
    case 'MISCHIEF':
      return { opacity: 0, rotate: -9 }
    case 'LUNA':
      return { opacity: 0, y: 14 }
  }
}

function agentEndPose(agent: PlayerProfile['agent']) {
  switch (agent) {
    case 'NOVA':
      return { opacity: 1, y: 0 }
    case 'PIXEL':
      return {
        opacity: [1, 0.72, 1, 0.88, 1],
        y: [0, -4, 0, -2, 0],
        x: [0, -2, 2, -1, 0],
        scale: [1, 1.03, 1],
      }
    case 'MISCHIEF':
      return { opacity: 1, rotate: [0, 4, -3, 2, 0] }
    case 'LUNA':
      return { opacity: 1, y: [0, -5, 0] }
  }
}

function SquadCard({ squad }: { squad: Squad }) {
  const [copyStatus, setCopyStatus] = useState('')
  const agentColors = ['bg-[#ffcf4a]', 'bg-[#b9d5ff]', 'bg-[#ffb8d2]', 'bg-[#bdeecb]']

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(squad.code)
      setCopyStatus('Squad code copied.')
    } catch {
      setCopyStatus('Copy unavailable here. Share the code shown above.')
    }
  }

  return (
    <Panel className="mt-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-black uppercase tracking-widest">Squad code</p>
          <p className="mt-1 font-mono text-4xl font-black tracking-[0.2em]">{squad.code}</p>
          <button type="button" onClick={copyCode} className="mt-1 inline-flex items-center gap-1 text-xs font-black underline">
            {copyStatus === 'Squad code copied.' ? <Check size={14} /> : <Copy size={14} />}
            {copyStatus === 'Squad code copied.' ? 'Copied' : 'Copy code'}
          </button>
          {copyStatus && <p role="status" className="mt-1 text-xs font-bold">{copyStatus}</p>}
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#201b26] bg-[#bdeecb] px-3 py-1 text-sm font-black">
          <UsersRound size={15} />
          {4 - squad.neededAgents.length}/4 agent types · {squad.memberCount} teammates
        </span>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {squad.teammates.map((member, index) => (
          <div
            key={`${member.playerId}-${member.agent}`}
            className={`agent-tile rounded-2xl border-2 border-[#201b26] p-3 text-center ${agentColors[index % agentColors.length]}`}
          >
            <img
              src={agentPortrait(member.agent, 'idle')}
              alt=""
              className="mx-auto size-16"
            />
            <p className="mt-1 text-xs font-black">{member.agent}</p>
            <p className="truncate text-xs font-bold">{member.displayName}</p>
            {member.isFake && (
              <span className="mt-1 inline-block rounded-full bg-white px-2 py-0.5 text-[9px] font-black uppercase">
                Demo teammate
              </span>
            )}
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm font-bold text-[#625a67]">
        Your team needs one Nova, one Pixel, one Mischief, and one Luna. Once all four are here, anyone can join.
      </p>
      {squad.neededAgents.length > 0 && (
        <p className="mt-2 font-black">Still needed: {squad.neededAgents.join(', ')}</p>
      )}
      <p className="mt-5 rounded-xl bg-[#e7dcff] p-3 text-sm font-black">
        {squad.neededAgents.length
          ? 'Keep sharing this code until all four agent types are here.'
          : 'All agent types are together. Your phone will enter the vault when the host opens it.'}
      </p>
    </Panel>
  )
}

const clanPoses = [
  { id: 'hero', label: 'Hero stance', mark: '✊' },
  { id: 'sneak', label: 'Sneak pose', mark: '◉' },
  { id: 'victory', label: 'Victory pose', mark: '✦' },
] as const
type ClanPose = (typeof clanPoses)[number]['id']

function clanStorageKey(token: string, field: string) {
  return `cloud-heist-clan-${field}-${token}`
}

function ClanPage() {
  const { profile, error: profileError } = useProfile()
  const token = readPlayerToken()
  const [clanName, setClanName] = useState(
    () => token ? localStorage.getItem(clanStorageKey(token, 'name')) ?? '' : '',
  )
  const [warCry, setWarCry] = useState(
    () => token ? localStorage.getItem(clanStorageKey(token, 'war-cry')) ?? '' : '',
  )
  const [pose, setPose] = useState<ClanPose>(() => {
    const saved = token ? localStorage.getItem(clanStorageKey(token, 'pose')) : null
    return clanPoses.find((option) => option.id === saved)?.id ?? 'hero'
  })
  const [error, setError] = useState('')

  function saveClanField(field: string, value: string) {
    if (!token) return
    try {
      localStorage.setItem(clanStorageKey(token, field), value)
      setError('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save your clan details.')
    }
  }

  if (!profile) {
    return <Panel className="mx-auto mt-10 max-w-xl text-center">{profileError || 'Loading agent…'}</Panel>
  }

  return (
    <div className="mx-auto max-w-3xl py-8">
      <StageTitleCard stage="clans" />
      <Panel>
        <div className="flex items-center gap-3">
          <img
            src={agentPortrait(profile.agent, 'idle')}
            alt={`${profile.agent} agent`}
            className="size-16 shrink-0"
          />
          <div>
            <p className="text-xs font-black uppercase tracking-widest">Your kind</p>
            <p className="text-xl font-black">{profile.agent} clan</p>
          </div>
        </div>
        <label htmlFor="clan-name" className="mt-5 block text-sm font-black">Clan name</label>
        <input
          id="clan-name"
          maxLength={24}
          value={clanName}
          onChange={(event) => {
            setClanName(event.target.value)
            saveClanField('name', event.target.value)
          }}
          placeholder="Name your clan"
          className="mt-1 min-h-12 w-full rounded-xl border-[3px] border-[#201b26] bg-[#fffaf0] px-4 font-bold outline-none focus:ring-4 focus:ring-[#ffcf4a]/60"
        />
        <label htmlFor="clan-war-cry" className="mt-4 block text-sm font-black">War cry</label>
        <input
          id="clan-war-cry"
          maxLength={48}
          value={warCry}
          onChange={(event) => {
            setWarCry(event.target.value)
            saveClanField('war-cry', event.target.value)
          }}
          placeholder="What does your clan shout?"
          className="mt-1 min-h-12 w-full rounded-xl border-[3px] border-[#201b26] bg-[#fffaf0] px-4 font-bold outline-none focus:ring-4 focus:ring-[#ffcf4a]/60"
        />
        <p className="mt-4 text-sm font-black">Choose your clan pose</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {clanPoses.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={pose === option.id}
              onClick={() => {
                setPose(option.id)
                saveClanField('pose', option.id)
              }}
              className={`min-h-20 rounded-xl border-[3px] border-[#201b26] p-2 text-center font-black shadow-[3px_3px_0_#201b26] ${pose === option.id ? 'bg-[#d7c6fb]' : 'bg-white'}`}
            >
              <span className="block text-2xl" aria-hidden="true">{option.mark}</span>
              <span className="text-xs">{option.label}</span>
            </button>
          ))}
        </div>
        <div className="mt-5 rounded-xl border-2 border-[#201b26] bg-[#e7dcff] p-4 text-center">
          <p className="text-xs font-black uppercase tracking-widest">Your clan card</p>
          <p className="mt-1 text-xl font-black">{clanName || `${profile.agent} clan`}</p>
          <p className="mt-1 text-sm font-bold">{warCry || 'Add your war cry!'}</p>
          <p className="mt-2 text-3xl" aria-label={clanPoses.find((item) => item.id === pose)?.label}>
            {clanPoses.find((item) => item.id === pose)?.mark}
          </p>
        </div>
        <ErrorNote>{error}</ErrorNote>
        <p className="mt-4 text-xs font-bold text-[#625a67]">Your clan card is saved on this device with your player session.</p>
      </Panel>
    </div>
  )
}

function SquadPage() {
  const { profile, error: profileError } = useProfile()
  const [squad, setSquad] = useState<Squad | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const token = readPlayerToken()

  useEffect(() => {
    if (!token) return
    let active = true
    let timeout = 0
    let failures = 0

    const refresh = async () => {
      try {
        const current = await getMySquad(token)
        if (active && current) {
          setSquad(current)
          setError('')
          failures = 0
        } else {
          failures = 0
        }
      } catch (reason) {
        failures = Math.min(failures + 1, 5)
        if (active) {
          setError(reason instanceof Error ? reason.message : 'Could not refresh squad.')
        }
      } finally {
        if (active) {
          const baseDelay = 2500 + Math.floor(Math.random() * 1001)
          timeout = window.setTimeout(
            refresh,
            Math.min(baseDelay * 2 ** failures, 30_000),
          )
        }
      }
    }

    timeout = window.setTimeout(refresh, 300)
    return () => {
      active = false
      window.clearTimeout(timeout)
    }
  }, [token])

  async function runSquadAction(action: () => Promise<Squad>) {
    setError('')
    setBusy(true)
    try {
      setSquad(await action())
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Squad action failed.')
    } finally {
      setBusy(false)
    }
  }

  if (!profile) {
    return <Panel className="mx-auto mt-10 max-w-xl text-center">{profileError || 'Loading agent…'}</Panel>
  }
  return (
    <div className="mx-auto max-w-3xl py-8">
      <StageTitleCard stage="squad_hunt" />
      <Panel className="mt-5">
        <p className="text-lg font-black">You’re {profile.agent}.</p>
        <p className="mt-1 text-sm font-bold text-[#625a67]">
          Create a squad and share its code, or enter a teammate’s code. Your team needs one of each agent.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button
            disabled={busy || !token}
            onClick={() => runSquadAction(() => createSquad(token!))}
          >
            {busy ? 'Gathering agents…' : 'Create my squad'}
          </Button>
        </div>
        <form
          className="mt-6 flex flex-col gap-3 border-t-2 border-dashed border-[#d4cbd7] pt-5 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault()
            if (token) runSquadAction(() => joinSquad(token, code))
          }}
        >
          <label className="sr-only" htmlFor="squad-code">Four-character squad code</label>
          <input
            id="squad-code"
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase().slice(0, 4))}
            placeholder="4-character code"
            maxLength={4}
            className="min-h-12 flex-1 rounded-xl border-[3px] border-[#201b26] bg-[#fffaf0] px-4 font-mono text-lg font-black uppercase tracking-widest outline-none focus:ring-4 focus:ring-[#ffcf4a]/60"
          />
          <Button type="submit" tone="pink" disabled={busy || code.length !== 4}>
            Join squad
          </Button>
        </form>
        <ErrorNote>{error}</ErrorNote>
      </Panel>
      {squad && <SquadCard squad={squad} />}
    </div>
  )
}

function VaultPage() {
  const reduceMotion = useReducedMotion()
  const { profile, error: profileError } = useProfile()
  const [vault, setVault] = useState<VaultState | null>(null)
  const [code, setCode] = useState('')
  const [sharedAgents, setSharedAgents] = useState<Agent[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [clock, setClock] = useState<number | null>(null)
  const token = readPlayerToken()
  const celebratedSquad = useRef<string | null>(null)

  useEffect(() => {
    if (!token) return
    let active = true
    let timeout = 0
    let failures = 0
    const timer = window.setInterval(() => setClock(Date.now()), 500)

    const refresh = async () => {
      try {
        const value = await getVault(token)
        if (active) {
          setVault(value)
          setError('')
          failures = 0
        }
      } catch (reason) {
        failures = Math.min(failures + 1, 5)
        if (active) {
          setError(reason instanceof Error ? reason.message : 'Could not refresh vault.')
        }
      } finally {
        if (active) {
          const baseDelay = 2500 + Math.floor(Math.random() * 1001)
          timeout = window.setTimeout(
            refresh,
            Math.min(baseDelay * 2 ** failures, 30_000),
          )
        }
      }
    }

    timeout = window.setTimeout(refresh, 300)
    return () => {
      active = false
      window.clearInterval(timer)
      window.clearTimeout(timeout)
    }
  }, [token])

  useEffect(() => {
    if (!vault?.solved || celebratedSquad.current === vault.code) return
    celebratedSquad.current = vault.code
    confetti({
      particleCount: 90,
      spread: 75,
      origin: { y: 0.65 },
      colors: ['#7549c8', '#d7c6fb', '#f3cf72', '#fffdf9', '#211b2b'],
      disableForReducedMotion: true,
    })
    playSoundEffect('solve')
  }, [vault?.code, vault?.solved])

  async function tryCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token) return
    setBusy(true)
    setError('')
    try {
      const result = await submitVaultCode(token, code)
      setVault(result)
      setClock(Date.now())
      setCode('')
      if (result.outcome === 'wrong') playSoundEffect('wrong')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not submit code.')
    } finally {
      setBusy(false)
    }
  }

  if (!vault) {
    return (
      <Panel className="mx-auto mt-10 max-w-xl text-center">
        <p className="font-black">
          {error || (!token ? 'Join the game and create a squad before entering the vault.' : 'Checking the vault…')}
        </p>
        {!token && <Link className="mt-3 inline-block font-black underline" to="/">Go to the story</Link>}
      </Panel>
    )
  }

  const secondsLeft = vault.frozenUntil
    ? Math.max(
        0,
        Math.ceil(
          (Date.parse(vault.frozenUntil) -
            (clock ?? Date.parse(vault.frozenUntil) - 1000)) /
            1000,
        ),
      )
    : 0
  const portraitState: AgentPortraitState = vault.solved
    ? 'completed'
    : vault.outcome === 'wrong'
      ? 'error'
      : secondsLeft > 0 || vault.outcome === 'frozen'
        ? 'shocked'
        : vault.triesLeft === 0
          ? 'error'
          : 'question'

  return (
    <div className="mx-auto max-w-3xl py-8">
      <StageTitleCard stage="vault" />
      <p className="text-center text-sm font-black uppercase tracking-[0.2em]">Squad {vault.code}</p>
      <h1 className="mt-2 text-center text-4xl font-black sm:text-5xl">Solve the 4-digit code</h1>
      <p className="mx-auto mt-3 max-w-2xl text-center text-sm font-bold">
        Each agent’s question gives one digit. Share your digit and secret line.
        Put all four digits in order; one secret line is a lie. You have 3 tries.
      </p>
      {profile && (
        <div className={`vault-agent-state mood-${portraitState}`}>
          <img
            src={agentPortrait(profile.agent, portraitState)}
            alt={`${profile.agent} looking ${portraitState}`}
            className="size-28 shrink-0 object-contain sm:size-36"
          />
          <div>
            <p className="text-xs font-black uppercase tracking-widest">
              {profile.agent} · {portraitState}
            </p>
            <p className="mt-1 text-sm font-bold">
              {portraitState === 'question' && 'Share clues and work it out together.'}
              {portraitState === 'error' && 'That guess missed. Compare the clues again.'}
              {portraitState === 'shocked' && `Vault frozen · try again in ${secondsLeft}s.`}
              {portraitState === 'completed' && 'The squad cracked the vault!'}
            </p>
          </div>
        </div>
      )}
      <ErrorNote>{profileError}</ErrorNote>
      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <Panel>
          <p className="text-sm font-black uppercase tracking-widest">Your question</p>
          <p className="mt-2 text-2xl font-black">{vault.puzzle}</p>
          <details className="mt-5">
            <summary className="cursor-pointer rounded-xl border-2 border-[#201b26] bg-[#b9d5ff] p-3 text-sm font-black">
              Reveal your secret line · say it, don’t show it
            </summary>
            <p className="mt-2 rounded-xl border-2 border-[#201b26] bg-[#b9d5ff] p-3 font-bold">
              {vault.secretLine}
            </p>
          </details>
          <p className="mt-5 text-sm font-black uppercase tracking-widest">Your teammates</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {vault.teammates.map((member) => (
              <div
                key={member.playerId}
                className="vault-agent-tile flex min-w-24 flex-col items-center border-2 border-[#171a2b] bg-[#435761] p-2 text-center"
                title={`${member.displayName} · ${member.agent}`}
              >
                <img
                  src={agentPortrait(member.agent, portraitState)}
                  alt={`${member.agent} looking ${portraitState}`}
                  className="size-16"
                />
                <span className="mt-1 text-xs font-black">{member.agent}</span>
                <span className="max-w-24 truncate text-[10px] font-bold">{member.displayName}</span>
              </div>
            ))}
          </div>
          <div className="clue-board mt-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-black uppercase tracking-widest">Clue huddle</p>
              <span className="clue-progress">{sharedAgents.length}/4 shared</span>
            </div>
            <p className="mt-1 text-xs font-semibold">
              Ask each agent to read their own secret line. Tap their card when the team has heard it.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(['NOVA', 'PIXEL', 'MISCHIEF', 'LUNA'] as Agent[]).map((agent) => {
                const shared = sharedAgents.includes(agent)
                return (
                  <button
                    key={agent}
                    type="button"
                    aria-pressed={shared}
                    onClick={() =>
                      setSharedAgents((current) =>
                        shared
                          ? current.filter((item) => item !== agent)
                          : [...current, agent],
                      )
                    }
                    className={`clue-share-card ${shared ? 'is-shared' : ''}`}
                  >
                    <img
                      src={agentPortrait(agent, portraitState)}
                      alt=""
                      className="size-12 shrink-0"
                    />
                    <span className="min-w-0 text-left">
                      <span className="block text-xs font-black">{agent}</span>
                      <span className="block text-[10px] font-bold">
                        {shared ? 'Secret shared ✓' : 'Tap when shared'}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
            {sharedAgents.length === 4 && (
              <p className="mt-3 text-center text-sm font-black">
                All four clues are on the table. Which line sounds like the lie?
              </p>
            )}
          </div>
        </Panel>
        <Panel className="flex flex-col justify-center">
          <div className="text-center">
            <p className="inline-flex items-center justify-center gap-2 text-sm font-black uppercase tracking-widest">
              <LockKeyhole size={16} /> Tries remaining
            </p>
            <p className="my-1 text-6xl font-black">{vault.triesLeft}</p>
            <p className="font-bold">You get 3 tries. A wrong guess pauses your team for 30 seconds.</p>
          </div>
          {vault.neededAgents.length > 0 && !vault.solved && (
            <div className="mt-5 rounded-2xl border-[3px] border-[#201b26] bg-[#ffcf4a] p-4 text-center">
              <p className="font-black">Find all four agent types before entering a code.</p>
              <p className="mt-1 text-sm font-bold">Still needed: {vault.neededAgents.join(', ')}</p>
              <Link to="/squad" className="mt-3 inline-block font-black underline">
                Back to squad hunt
              </Link>
            </div>
          )}
          {vault.solved ? (
            <motion.div
              className="mt-5 rounded-2xl border-[3px] border-[#201b26] bg-[#bdeecb] p-4 text-center"
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={reduceMotion ? undefined : { opacity: 1, y: [0, -8, 0] }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
            >
              <p className="text-2xl font-black">Vault cracked! 🎉</p>
              <p className="mt-1 font-bold">Your squad earned {vault.points} points.</p>
            </motion.div>
          ) : vault.neededAgents.length > 0 ? null : secondsLeft > 0 ? (
            <div className="mt-5 rounded-2xl border-[3px] border-[#201b26] bg-[#ffb8d2] p-4 text-center">
              <p className="inline-flex items-center justify-center gap-2 text-sm font-black uppercase tracking-widest">
                <Timer size={16} /> Frozen
              </p>
              <p className="text-5xl font-black tabular-nums">{secondsLeft}s</p>
            </div>
          ) : vault.triesLeft === 0 ? (
            <div className="mt-5 rounded-2xl border-[3px] border-[#201b26] bg-[#ffb8d2] p-4 text-center font-black">
              No tries left. Wait for the host to reset the vault.
            </div>
          ) : (
            <form className="mt-5 space-y-3" onSubmit={tryCode}>
              <label htmlFor="vault-code" className="block text-sm font-black">4-digit code</label>
              <input
                id="vault-code"
                inputMode="numeric"
                pattern="[0-9]{4}"
                maxLength={4}
                required
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="min-h-14 w-full rounded-xl border-[3px] border-[#201b26] bg-[#fffaf0] text-center font-mono text-3xl font-black tracking-[0.5em] outline-none focus:ring-4 focus:ring-[#ffcf4a]/60"
              />
              <Button type="submit" disabled={busy || vault.triesLeft === 0 || code.length !== 4} tone="yellow">
                {busy ? 'Checking…' : 'Try the code'}
              </Button>
            </form>
          )}
          {vault.outcome === 'wrong' && (
            <motion.p
              key={vault.triesLeft}
              role="status"
              className="mt-3 text-center font-black text-[#aa184d]"
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={reduceMotion ? undefined : { opacity: 1, x: [0, -6, 6, -4, 4, 0] }}
              transition={{ duration: 0.35 }}
            >
              Not quite. Compare clues!
            </motion.p>
          )}
          <ErrorNote>{error}</ErrorNote>
        </Panel>
      </div>
    </div>
  )
}

const demoStages: GameStage[] = gameStages
const stageGuide: Record<GameStage, { minutes: number }> = {
  lobby: { minutes: 3 },
  story: { minutes: 3 },
  agents: { minutes: 4 },
  clans: { minutes: 3 },
  squad_hunt: { minutes: 8 },
  vault: { minutes: 10 },
  court: { minutes: 3 },
  awards: { minutes: 1 },
}
const eventMinutes = Object.values(stageGuide).reduce(
  (total, stage) => total + stage.minutes,
  0,
)

function HostPage() {
  const navigate = useNavigate()
  const [pin, setPin] = useState('')
  const [authenticatedPin, setAuthenticatedPin] = useState('')
  const [snapshot, setSnapshot] = useState<HostSnapshot | null>(null)
  const [error, setError] = useState('')
  const [loggingIn, setLoggingIn] = useState(false)
  const [joinUrl, setJoinUrl] = useState(
    () =>
      localStorage.getItem('cloud-heist-join-url') ||
      import.meta.env.VITE_PUBLIC_JOIN_URL ||
      window.location.origin,
  )
  const [joinLinkStatus, setJoinLinkStatus] = useState('')
  const [elapsed, setElapsed] = useState(0)
  const [busy, setBusy] = useState(false)
  const hostRevision = useRef(0)
  const stageChangedAt = snapshot?.stageChangedAt
  let parsedJoinUrl: URL | null = null
  try {
    parsedJoinUrl = new URL(joinUrl)
  } catch {
    parsedJoinUrl = null
  }
  const isLocalJoinUrl =
    parsedJoinUrl?.hostname === 'localhost' ||
    parsedJoinUrl?.hostname === '127.0.0.1' ||
    parsedJoinUrl?.hostname === '[::1]'

  function updateJoinUrl(value: string) {
    setJoinUrl(value)
    localStorage.setItem('cloud-heist-join-url', value)
    setJoinLinkStatus('')
  }

  async function copyJoinUrl() {
    if (!parsedJoinUrl || !['http:', 'https:'].includes(parsedJoinUrl.protocol)) {
      setJoinLinkStatus('Enter a valid http:// or https:// address first.')
      return
    }
    try {
      await navigator.clipboard.writeText(parsedJoinUrl.toString())
      setJoinLinkStatus('Join link copied.')
    } catch {
      setJoinLinkStatus('Copy is unavailable here. Use the join address shown above.')
    }
  }

  useEffect(() => {
    if (!stageChangedAt) return
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - Date.parse(stageChangedAt)) / 1000)))
    tick()
    const interval = window.setInterval(tick, 1000)
    return () => window.clearInterval(interval)
  }, [stageChangedAt])

  useEffect(() => {
    if (!authenticatedPin) return
    let active = true
    let timeout = 0
    let failures = 0

    const refresh = async () => {
      const revision = hostRevision.current
      try {
        const current = await getHostSnapshot(authenticatedPin)
        if (active && revision === hostRevision.current) {
          setSnapshot(current)
          setError('')
          failures = 0
        }
      } catch {
        failures = Math.min(failures + 1, 5)
        if (active) setError('Host connection interrupted. Retrying automatically…')
      } finally {
        if (active) {
          const baseDelay = 2500 + Math.floor(Math.random() * 1001)
          timeout = window.setTimeout(
            refresh,
            Math.min(baseDelay * 2 ** failures, 30_000),
          )
        }
      }
    }

    timeout = window.setTimeout(refresh, 2500 + Math.floor(Math.random() * 1001))
    return () => {
      active = false
      window.clearTimeout(timeout)
    }
  }, [authenticatedPin])

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setLoggingIn(true)
    try {
      const current = await getHostSnapshot(pin)
      setAuthenticatedPin(pin)
      setSnapshot(current)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Host sign-in failed.')
    } finally {
      setLoggingIn(false)
    }
  }

  async function changeStage(stage: GameStage) {
    setBusy(true)
    setError('')
    hostRevision.current += 1
    try {
      setSnapshot(await setHostStage(authenticatedPin, stage))
      playSoundEffect('stage')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not change stage.')
    } finally {
      setBusy(false)
    }
  }

  async function resetVault(code: string) {
    if (!window.confirm(`Reset remaining tries for squad ${code}?`)) return
    setBusy(true)
    setError('')
    hostRevision.current += 1
    try {
      setSnapshot(await resetSquadVault(authenticatedPin, code))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not reset squad vault.')
    } finally {
      setBusy(false)
    }
  }

  async function refreshHost() {
    setError('')
    hostRevision.current += 1
    try {
      setSnapshot(await getHostSnapshot(authenticatedPin))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not refresh host data.')
    }
  }

  async function resetDemo() {
    if (!window.confirm('Reset all local demo players, squads, stages, and scores?')) {
      return
    }
    setError('')
    try {
      await resetLocalDemo(authenticatedPin)
      navigate('/')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not reset local demo.')
    }
  }

  if (!snapshot) {
    return (
      <div className="mx-auto max-w-xl py-12">
        <Panel>
          <p className="text-sm font-black uppercase tracking-[0.2em]">Event control</p>
          <h1 className="mt-2 text-4xl font-black">Host sign-in</h1>
          <form className="mt-5 space-y-3" onSubmit={login}>
            <label htmlFor="host-pin" className="block text-sm font-black">Host PIN</label>
            <input
              id="host-pin"
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              value={pin}
              onChange={(event) => setPin(event.target.value)}
              className="min-h-12 w-full rounded-xl border-[3px] border-[#201b26] bg-[#fffaf0] px-4 font-mono text-xl font-black tracking-widest outline-none focus:ring-4 focus:ring-[#ffcf4a]/60"
            />
            <Button type="submit" disabled={loggingIn}>
              {loggingIn ? 'Checking PIN…' : 'Unlock host controls'}
            </Button>
          </form>
          {demoMode && (
            <p className="mt-4 rounded-xl border-2 border-[#201b26] bg-[#fff6d8] p-3 text-sm font-bold">
              Use the local demo host PIN documented in README.md.
            </p>
          )}
          {!demoMode && (
            <p className="mt-4 text-sm font-bold text-[#625a67]">The live host PIN is checked by Supabase.</p>
          )}
          <ErrorNote>{error}</ErrorNote>
        </Panel>
      </div>
    )
  }

  return (
    <div className="py-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-black uppercase tracking-[0.2em]">Cloud City control room</p>
          <h1 className="mt-1 text-4xl font-black sm:text-5xl">Host stage</h1>
        </div>
        <div className="rounded-2xl border-[3px] border-[#201b26] bg-[#ffcf4a] px-5 py-3 text-center shadow-[4px_4px_0_#201b26]">
            <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-widest">
              <Timer size={15} /> Stage timer
            </p>
          <p className="font-mono text-3xl font-black tabular-nums">{String(Math.floor(elapsed / 60)).padStart(2, '0')}:{String(elapsed % 60).padStart(2, '0')}</p>
          <p className="text-xs font-black">Target: {stageGuide[snapshot.stage].minutes} min</p>
        </div>
      </div>
      <div className="projector-scale mt-5 grid gap-5 lg:grid-cols-[1.4fr_0.6fr]">
          <Panel className="host-panel">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="inline-flex items-center gap-2 text-sm font-black uppercase tracking-widest">
              <Crown size={17} /> Choose live stage
            </p>
            <button type="button" disabled={busy} onClick={refreshHost} className="inline-flex items-center gap-1.5 text-sm font-black underline disabled:opacity-50">
              <RefreshCw size={14} />
              Refresh event data
            </button>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {demoStages.map((stage, index) => (
              <button
                key={stage}
                disabled={busy}
                onClick={() => changeStage(stage)}
                aria-pressed={snapshot.stage === stage}
                className={`host-stage-button min-h-16 rounded-xl border-[3px] border-[#201b26] px-3 py-2 text-sm font-black shadow-[3px_3px_0_#201b26] disabled:opacity-50 ${
                  snapshot.stage === stage
                    ? 'bg-[#bdeecb]'
                    : ['bg-[#ffcf4a]', 'bg-[#b9d5ff]', 'bg-[#ffb8d2]', 'bg-[#fff]'][index % 4]
                }`}
              >
                {stageLabels[stage]}
                <span className="mt-1 block text-[10px] font-bold">
                  {stageGuide[stage].minutes} min
                </span>
                {snapshot.stage === stage && <span className="mt-1 block text-[10px] uppercase">● Live</span>}
              </button>
            ))}
          </div>
          <div className="mt-4 border-2 border-[#839896] bg-[#304047] p-3">
            <p className="text-xs font-black uppercase tracking-widest">
              {stageStories[snapshot.stage].title} · suggested {eventMinutes}-minute game
            </p>
            <p className="mt-1 text-sm font-bold">
              {stageStories[snapshot.stage].story}
            </p>
            <p className="mt-2 text-sm font-black">
              Player task: {stageStories[snapshot.stage].task}
            </p>
          </div>
          <ErrorNote>{error}</ErrorNote>
          <div className="mt-6 grid grid-cols-3 gap-3">
            <Stat label="Players" value={snapshot.playerCount} />
            <Stat label="Squads" value={snapshot.squads} />
            <Stat label="Solved" value={snapshot.solvedSquads} />
          </div>
          {demoMode && (
            <div className="mt-5">
              <Button tone="pink" onClick={resetDemo}>Reset local demo data</Button>
            </div>
          )}
          <h2 className="mt-7 inline-flex items-center gap-2 text-xl font-black">
            <Trophy size={20} /> Crazy court · leaderboard
          </h2>
          {snapshot.leaderboard.length ? (
            <ol className="mt-3 space-y-2">
              {snapshot.leaderboard.map((entry, index) => (
                <li key={entry.code} className="flex items-center justify-between rounded-xl border-2 border-[#201b26] bg-[#fff6d8] px-4 py-3 font-black">
                  <span>{index + 1}. Squad {entry.code}</span>
                  <span>{entry.points} pts</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-2 rounded-xl bg-[#fff6d8] p-3 text-sm font-bold">Scores appear here as squads solve the vault.</p>
          )}
          <h2 className="mt-7 text-xl font-black">Squad codes</h2>
          {snapshot.squadList.length ? (
            <ul className="mt-3 space-y-2">
              {snapshot.squadList.map((squad) => (
                <li key={squad.code} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-[#201b26] bg-[#fff6d8] px-4 py-3">
                  <div>
                    <p className="font-mono text-lg font-black tracking-widest">{squad.code}</p>
                    <p className="text-xs font-bold">
                      {squad.memberCount} players · {squad.solved ? 'solved' : `${squad.triesLeft} tries left`}
                      {squad.frozenUntil && !squad.solved ? ' · frozen' : ''}
                    </p>
                  </div>
                  {!squad.solved && (
                    <Button
                      disabled={busy}
                      tone="pink"
                      onClick={() => resetVault(squad.code)}
                    >
                      <><RotateCcw size={15} /> Reset tries</>
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 rounded-xl bg-[#fff6d8] p-3 text-sm font-bold">
              Squad codes appear only after a real player has created a squad.
            </p>
          )}
        </Panel>
        <div className="space-y-5">
          <Panel className="host-panel text-center">
            <p className="inline-flex items-center gap-2 text-sm font-black uppercase tracking-widest">
              <Cloud size={16} /> Join the heist
            </p>
            {parsedJoinUrl && ['http:', 'https:'].includes(parsedJoinUrl.protocol) && (
              <div className="qr-surface mx-auto mt-3 inline-block border-2 border-[#201b26] p-3">
                <QRCodeSVG value={parsedJoinUrl.toString()} size={160} />
              </div>
            )}
            <label htmlFor="public-join-url" className="mt-3 block text-left text-xs font-black uppercase">
              Phone-accessible join address
            </label>
            <input
              id="public-join-url"
              type="url"
              value={joinUrl}
              onChange={(event) => updateJoinUrl(event.target.value)}
              placeholder="https://your-event.example"
              className="mt-1 min-h-11 w-full px-3 text-sm"
              aria-describedby="join-url-help"
            />
            <p id="join-url-help" className="mt-2 break-all text-xs font-bold">
              {isLocalJoinUrl
                ? 'This localhost address only works on this device. Use the deployed site URL, or the Vite Network URL shown in the terminal.'
                : 'The QR code opens this address on the player’s phone.'}
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
              <Button tone="mint" disabled={!parsedJoinUrl} onClick={copyJoinUrl}>Copy join link</Button>
              {joinLinkStatus && <span role="status" className="text-xs font-bold">{joinLinkStatus}</span>}
            </div>
          </Panel>
          <Panel className="host-panel">
            <p className="text-sm font-black uppercase tracking-widest">Phones follow the host</p>
            <p className="mt-2 text-2xl font-black">{stageLabels[snapshot.stage]}</p>
            <p className="mt-2 text-sm font-bold text-[#625a67]">Players check for stage changes every few seconds.</p>
          </Panel>
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border-2 border-[#201b26] bg-[#fff6d8] p-3 text-center">
      <p className="text-xs font-black uppercase tracking-widest">{label}</p>
      <p className="text-3xl font-black tabular-nums">{value}</p>
    </div>
  )
}

const courtCards = [
  { title: 'The Grand Theory', task: 'Give your squad’s best explanation of how the Golden Cloud vanished.' },
  { title: 'Suspect Spotlight', task: 'Point out the clue that made your squad suspicious, then defend your pick.' },
  { title: 'The Heist Replay', task: 'Act out your squad’s plan in three dramatic moves.' },
  { title: 'Truth or Mischief', task: 'Share the clue your squad trusted least and explain why.' },
]

function StagePage({ stage }: { stage: 'court' | 'awards' }) {
  const reduceMotion = useReducedMotion()
  const token = readPlayerToken()
  const [squad, setSquad] = useState<Squad | null>(null)
  const [error, setError] = useState('')
  const celebrated = useRef(false)

  useEffect(() => {
    if (stage !== 'court' || !token) return
    let active = true
    getMySquad(token)
      .then((value) => {
        if (active) setSquad(value)
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Could not load your squad card.')
      })
    return () => {
      active = false
    }
  }, [stage, token])

  useEffect(() => {
    if (stage !== 'awards' || celebrated.current || reduceMotion) return
    celebrated.current = true
    confetti({
      particleCount: 110,
      spread: 90,
      origin: { y: 0.65 },
      colors: ['#7549c8', '#d7c6fb', '#f3cf72', '#fffdf9', '#211b2b'],
      disableForReducedMotion: true,
    })
  }, [reduceMotion, stage])

  const squadCardIndex = squad
    ? [...squad.code].reduce((total, char) => total + char.charCodeAt(0), 0) % courtCards.length
    : -1
  const squadCard = squadCardIndex >= 0 ? courtCards[squadCardIndex] : null

  return (
    <div className="mx-auto max-w-3xl py-10">
      <StageTitleCard stage={stage} />
      <Panel className="text-center">
        {stage === 'court' ? (
          <>
            <p className="text-sm font-black uppercase tracking-[0.2em]">Your squad’s performance card</p>
            {squadCard ? (
              <>
                <h2 className="mt-3 text-3xl font-black">{squadCard.title}</h2>
                <p className="mt-3 text-lg font-bold">{squadCard.task}</p>
                <p className="mt-4 rounded-xl bg-[#e7dcff] p-3 text-sm font-black">
                  Squad {squad?.code} · gather your team and perform it for the room.
                </p>
              </>
            ) : (
              <p className="mt-3 text-base font-bold">{error || 'Loading your squad card…'}</p>
            )}
          </>
        ) : (
          <>
            <div className="my-4 text-7xl" aria-hidden="true">☁️</div>
            <p className="text-xl font-black">The Golden Cloud is back in Cloud City!</p>
            <p className="mt-3 text-sm font-bold">Your phone follows the host. Enjoy the finale!</p>
          </>
        )}
        <ErrorNote>{error}</ErrorNote>
      </Panel>
    </div>
  )
}

function StageFollower() {
  const navigate = useNavigate()
  const location = useLocation()
  const [disconnected, setDisconnected] = useState(false)
  const token = readPlayerToken()
  const lastStageChange = useRef<string | null>(null)

  useEffect(() => {
    if (!token || location.pathname === '/host') return

    let stopped = false
    let timeout = 0
    let failureCount = 0
    const poll = async () => {
      try {
        const { stage, stageChangedAt } = await getEventStage()
        if (
          lastStageChange.current !== null &&
          lastStageChange.current !== stageChangedAt
        ) {
          playSoundEffect('stage')
        }
        lastStageChange.current = stageChangedAt
        failureCount = 0
        if (stopped) return
        setDisconnected(false)
        const routes: Partial<Record<GameStage, string>> = {
          lobby: '/lobby',
          story: '/story',
          agents: '/agent',
          clans: '/clans',
          squad_hunt: '/squad',
          vault: '/vault',
          court: '/court',
          awards: '/awards',
        }
        let nextPath = routes[stage]
        if (stage === 'vault') {
          const squad = await getMySquad(token)
          nextPath =
            squad && squad.neededAgents.length === 0 ? '/vault' : '/squad'
        }
        if (!stopped && nextPath && location.pathname !== nextPath) {
          navigate(nextPath)
        }
      } catch {
        failureCount = Math.min(failureCount + 1, 5)
        if (!stopped) setDisconnected(true)
      } finally {
        if (!stopped) {
          const jitter = 2500 + Math.floor(Math.random() * 1001)
          const retryDelay = Math.min(jitter * 2 ** failureCount, 30_000)
          timeout = window.setTimeout(poll, retryDelay)
        }
      }
    }
    timeout = window.setTimeout(poll, 800 + Math.floor(Math.random() * 1000))
    return () => {
      stopped = true
      window.clearTimeout(timeout)
    }
  }, [location.pathname, navigate, token])

  return disconnected && token && location.pathname !== '/host' ? (
    <div className="connection-notice" role="status" aria-live="polite">
      Connection interrupted. Reconnecting…
    </div>
  ) : null
}

function AppRoutes() {
  return (
    <BrowserRouter>
      <StageFollower />
      <AppFrame>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/lobby" element={<LobbyPage />} />
          <Route path="/story" element={<StoryStagePage />} />
          <Route path="/agent" element={<AgentPage />} />
          <Route path="/clans" element={<ClanPage />} />
          <Route path="/squad" element={<SquadPage />} />
          <Route path="/vault" element={<VaultPage />} />
          <Route path="/host" element={<HostPage />} />
          <Route path="/court" element={<StagePage stage="court" />} />
          <Route path="/awards" element={<StagePage stage="awards" />} />
          <Route path="*" element={<HomePage />} />
        </Routes>
      </AppFrame>
    </BrowserRouter>
  )
}

export default AppRoutes
