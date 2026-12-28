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
  type GameStage,
  type HostSnapshot,
  type PlayerProfile,
  type Squad,
  type VaultState,
} from './lib/game'
import { playSoundEffect, setSoundEffectsEnabled } from './lib/sound-effects'
import './App.css'

const story =
  'The Golden Cloud, the most precious thing in Cloud City, vanished ten minutes ago. It is locked in a vault with a 4-digit code. Four agents can crack it, but only together. One of them cannot stop lying.'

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
            className="inline-flex size-10 items-center justify-center border-2 border-[#201b26] bg-[#435761] text-[#e7e9dc] shadow-[2px_2px_0_#171a2b]"
          >
            {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          {demoMode && (
            <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#201b26] bg-[#c4f1d0] px-2.5 py-1 text-[10px] font-black uppercase tracking-wide sm:px-3 sm:text-xs">
              <span className="size-2 rounded-full bg-[#1f8d53]" />
              Demo mode
            </span>
          )}
          <Link
            to="/host"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border-2 border-[#201b26] bg-white px-3 py-1.5 text-sm font-bold shadow-[2px_2px_0_#201b26] transition-transform hover:-translate-y-0.5 sm:px-4"
          >
            <Crown size={16} strokeWidth={2.5} />
            <span>Host</span>
          </Link>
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
  const tones = {
    yellow: 'bg-[#ffcf4a]',
    pink: 'bg-[#ffb8d2]',
    mint: 'bg-[#bdeecb]',
    white: 'bg-white',
  }
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`button-sticker min-h-12 border-[3px] border-[#201b26] px-5 py-3 font-black shadow-[4px_4px_0_#201b26] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[2px_2px_0_#201b26] disabled:cursor-not-allowed disabled:opacity-50 ${tones[tone]}`}
    >
      {children}
    </button>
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
      navigate('/agent')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not join the game.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto grid min-h-[78svh] max-w-5xl items-center gap-7 py-5 lg:grid-cols-[1.05fr_0.95fr]">
      <div className="text-center lg:text-left">
        <span className="art-accent inline-flex rotate-[-2deg] rounded-full border-2 border-[#201b26] bg-[#ffb8d2] px-4 py-2 text-sm font-black uppercase tracking-wider shadow-[3px_3px_0_#201b26]">
          A live Cloud City mystery
        </span>
        <h1 className="headline-sticker mt-6 text-5xl font-black leading-[0.93] tracking-[-0.06em] sm:text-7xl">
          The Golden
          <br />
          Cloud is gone!
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-lg font-bold leading-relaxed lg:mx-0">
          {story}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2 lg:justify-start">
          {['STORY', 'AGENTS', 'TWIN CLANS', 'SQUAD HUNT', 'VAULT', 'COURT', 'AWARDS'].map(
            (label, index) => (
              <span
                key={label}
                className={`step-chip rounded-lg border-2 border-[#201b26] px-2.5 py-1 text-[10px] font-black shadow-[2px_2px_0_#201b26] ${
                  index % 2 ? 'bg-[#bdeecb]' : 'bg-[#ffcf4a]'
                }`}
              >
                {label}
              </span>
            ),
          )}
        </div>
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
          📦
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
      <p className="text-center text-sm font-black uppercase tracking-[0.2em]">Mystery box opened</p>
      <motion.section
        className="mt-4 grid items-center gap-6 rounded-[1.7rem] border-[3px] border-[#201b26] bg-white p-5 shadow-[6px_6px_0_#201b26] sm:grid-cols-[0.85fr_1.15fr] sm:p-7"
        initial={reduceMotion ? false : { opacity: 0, rotateY: -70, y: 12 }}
        animate={reduceMotion ? undefined : { opacity: 1, rotateY: 0, y: 0 }}
        transition={{ duration: 0.55, ease: 'easeOut' }}
      >
        <div className="relative mx-auto w-full max-w-64 overflow-hidden rounded-[1.5rem] border-[3px] border-[#201b26] bg-[#fff6d8]">
          <motion.img
            src={`/agents/${profile.agent.toLowerCase()}.svg`}
            alt={`${profile.agent} agent`}
            className="aspect-square w-full p-3"
            initial={reduceMotion ? false : agentStartPose(profile.agent)}
            animate={reduceMotion ? undefined : agentEndPose(profile.agent)}
            transition={{
              duration: profile.agent === 'LUNA' ? 1.8 : 0.6,
              ease: 'easeOut',
            }}
          />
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
            Keep your clue close. Find your squad and solve the vault together.
          </p>
          <Link className="mt-5 inline-block" to="/squad">
            <Button>Find my squad <ArrowRight size={17} /></Button>
          </Link>
        </div>
      </motion.section>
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
          {4 - squad.neededAgents.length}/4 core agents · {squad.memberCount} members
        </span>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {squad.teammates.map((member, index) => (
          <div
            key={`${member.playerId}-${member.agent}`}
            className={`agent-tile rounded-2xl border-2 border-[#201b26] p-3 text-center ${agentColors[index % agentColors.length]}`}
          >
            <img
              src={`/agents/${member.agent.toLowerCase()}.svg`}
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
        Twin Clans rule: the first four members must be different agents. Extra players can join after all four agents arrive.
      </p>
      {squad.neededAgents.length > 0 && (
        <p className="mt-2 font-black">Still needed: {squad.neededAgents.join(', ')}</p>
      )}
      {squad.neededAgents.length ? (
        <div className="mt-5">
          <Button tone="mint" disabled>Waiting for the other agents</Button>
        </div>
      ) : (
        <Link to="/vault" className="mt-5 inline-block">
          <Button tone="mint">Go to the vault <ArrowRight size={17} /></Button>
        </Link>
      )}
    </Panel>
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
      <p className="inline-flex w-full items-center justify-center gap-2 text-center text-sm font-black uppercase tracking-[0.2em]">
        <UsersRound size={17} /> Twin Clans · Squad hunt
      </p>
      <h1 className="mt-2 text-center text-4xl font-black sm:text-5xl">Four agents. One plan.</h1>
      <Panel className="mt-5">
        <p className="text-lg font-black">You’re {profile.agent}.</p>
        <p className="mt-1 text-sm font-bold text-[#625a67]">
          Build a team with Nova, Pixel, Mischief, and Luna. In demo mode, fake teammates make solo testing possible.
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
  const [vault, setVault] = useState<VaultState | null>(null)
  const [code, setCode] = useState('')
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
    colors: ['#839896', '#67817f', '#5f7c5a', '#3e6650', '#e7e9dc'],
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

  return (
    <div className="mx-auto max-w-3xl py-8">
      <p className="text-center text-sm font-black uppercase tracking-[0.2em]">Squad {vault.code}</p>
      <h1 className="mt-2 text-center text-4xl font-black sm:text-5xl">Crack the vault!</h1>
      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <Panel>
          <p className="text-sm font-black uppercase tracking-widest">Your puzzle</p>
          <p className="mt-2 text-2xl font-black">{vault.puzzle}</p>
          <p className="mt-5 text-sm font-black uppercase tracking-widest">Your secret line</p>
          <p className="mt-2 rounded-xl border-2 border-[#201b26] bg-[#b9d5ff] p-3 font-bold">
            {vault.secretLine}
          </p>
          <p className="mt-5 text-sm font-black uppercase tracking-widest">Squad clues</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {vault.teammates.map((member) => (
              <div
                key={member.playerId}
                className="vault-agent-tile flex min-w-24 flex-col items-center border-2 border-[#171a2b] bg-[#435761] p-2 text-center"
                title={`${member.displayName} · ${member.agent}`}
              >
                <img
                  src={`/agents/${member.agent.toLowerCase()}.svg`}
                  alt={`${member.agent} agent`}
                  className="size-16"
                />
                <span className="mt-1 text-xs font-black">{member.agent}</span>
                <span className="max-w-24 truncate text-[10px] font-bold">{member.displayName}</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel className="flex flex-col justify-center">
          <div className="text-center">
            <p className="inline-flex items-center justify-center gap-2 text-sm font-black uppercase tracking-widest">
              <LockKeyhole size={16} /> Tries left
            </p>
            <p className="my-1 text-6xl font-black">{vault.triesLeft}</p>
            <p className="font-bold">Wrong answer freezes the squad for 30 seconds.</p>
          </div>
          {vault.neededAgents.length > 0 && !vault.solved && (
            <div className="mt-5 rounded-2xl border-[3px] border-[#201b26] bg-[#ffcf4a] p-4 text-center">
              <p className="font-black">Gather all four agents before trying the code.</p>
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

function HostPage() {
  const navigate = useNavigate()
  const [pin, setPin] = useState('')
  const [authenticatedPin, setAuthenticatedPin] = useState('')
  const [snapshot, setSnapshot] = useState<HostSnapshot | null>(null)
  const [error, setError] = useState('')
  const [joinUrl, setJoinUrl] = useState(
    () =>
      localStorage.getItem('cloud-heist-join-url') ||
      import.meta.env.VITE_PUBLIC_JOIN_URL ||
      window.location.origin,
  )
  const [joinLinkStatus, setJoinLinkStatus] = useState('')
  const [elapsed, setElapsed] = useState(0)
  const [busy, setBusy] = useState(false)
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
    if (!snapshot) return
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - Date.parse(snapshot.stageChangedAt)) / 1000)))
    tick()
    const interval = window.setInterval(tick, 1000)
    return () => window.clearInterval(interval)
  }, [snapshot])

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    try {
      const current = await getHostSnapshot(pin)
      setAuthenticatedPin(pin)
      setSnapshot(current)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Host sign-in failed.')
    }
  }

  async function changeStage(stage: GameStage) {
    setBusy(true)
    setError('')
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
            <Button type="submit">Unlock host controls</Button>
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
        </div>
      </div>
      <div className="projector-scale mt-5 grid gap-5 lg:grid-cols-[1.4fr_0.6fr]">
          <Panel className="host-panel">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="inline-flex items-center gap-2 text-sm font-black uppercase tracking-widest">
              <Crown size={17} /> Choose live stage
            </p>
            <button type="button" onClick={refreshHost} className="inline-flex items-center gap-1.5 text-sm font-black underline">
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
                {snapshot.stage === stage && <span className="mt-1 block text-[10px] uppercase">● Live</span>}
              </button>
            ))}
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

function StagePage({ stage }: { stage: 'court' | 'awards' }) {
  return (
    <div className="mx-auto max-w-3xl py-10">
      <Panel className="text-center">
        <p className="text-sm font-black uppercase tracking-[0.2em]">Host stage</p>
        <h1 className="mt-2 text-5xl font-black">{stageLabels[stage]}!</h1>
        <p className="mt-4 text-lg font-bold">
          {stage === 'court'
            ? 'The vault solvers take the stand. Host, reveal your verdict!'
            : 'Celebrate the agents who saved the Golden Cloud!'}
        </p>
        <Link to="/vault" className="mt-6 inline-block">
          <Button>Back to your squad</Button>
        </Link>
      </Panel>
    </div>
  )
}

function StageFollower() {
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    const token = localStorage.getItem(playerTokenKey)
    if (!token || location.pathname === '/host') return

    let stopped = false
    let timeout = 0
    let failureCount = 0
    const poll = async () => {
      try {
        const { stage } = await getEventStage()
        failureCount = 0
        if (stopped) return
        const routes: Partial<Record<GameStage, string>> = {
          agents: '/agent',
          clans: '/squad',
          squad_hunt: '/squad',
          vault: '/vault',
          court: '/court',
          awards: '/awards',
        }
        const nextPath = routes[stage]
        if (nextPath && location.pathname !== nextPath) navigate(nextPath)
      } catch {
        failureCount = Math.min(failureCount + 1, 5)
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
  }, [location.pathname, navigate])

  return null
}

function AppRoutes() {
  return (
    <BrowserRouter>
      <StageFollower />
      <AppFrame>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/agent" element={<AgentPage />} />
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
