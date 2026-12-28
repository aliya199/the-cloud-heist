# The Cloud Heist — Build Plan

## Workspace inspection

The workspace contains no application source, package manifest, Supabase files,
or agent artwork. The project will be created from scratch here. The requested
`/agents/*.svg` assets are not present, so the agent feature will need to add
them or provide temporary original SVG artwork as part of implementation.

## Working agreement

- Implement one feature at a time, in the order below.
- After each feature, run the production build, fix any errors, and report how
  to test that feature.
- Stop after each report and wait for the user to say **“next”** before starting
  the following feature.
- Provide the SQL needed to run in Supabase with the database feature.
- Prioritize a working full game over story embellishments; add animation only
  after database, join, squad, vault, and host are working.
- Do not claim deployment is complete without the required Supabase and hosting
  project access/configuration.

## Feature sequence

### 1. Database

- Scaffold the Vite + React + TypeScript project and the agreed UI/runtime
  dependencies: Tailwind CSS v4, Supabase client, React Router, Motion,
  canvas-confetti, Howler, and `qrcode.react`.
- Configure the browser client with `VITE_SUPABASE_URL` and
  `VITE_SUPABASE_PUBLISHABLE_KEY`. The publishable key is public client
  configuration, not a secret; never put the Supabase service-role key in the
  frontend.
- Add a Supabase SQL migration for the game schema and security-definer RPC
  interface. All tables will have RLS enabled and no public table policies;
  player and host operations will go through RPCs only.
- Keep the vault code, host PIN, and secret lines in server-side database
  configuration/data, never in frontend source or client-visible config.
- Support up to 100 players with database-generated unique IDs in the format
  `NOVA-001` through `LUNA-025` (the numeric suffix is the player's sequence
  within their assigned agent).
- Implement balanced agent assignment under concurrent joins using database
  locking, so a full 100-player load assigns exactly 25 players to each agent.
- Ensure player reads return only that player's secret line; keep puzzle and
  line content server-side.
- Add a PIN-protected reset RPC that removes only explicitly marked test data,
  not live event records.
- Include a repeatable test script that creates 100 fake players, checks ID
  uniqueness and agent balance, and cleans up its own test records through the
  protected reset. Include the migration SQL and setup/test instructions for
  Supabase.
- Run the production build and report how to verify the database feature.

### 2. Join

- Build `/` with the opening story: “The Golden Cloud, the most precious thing
  in Cloud City, vanished ten minutes ago. It is locked in a vault with a
  4-digit code. Four agents can crack it, but only together. One of them cannot
  stop lying.” Add name entry and mystery-box opening.
- Use a private random player token in localStorage to resume the same player
  after refresh; send it only to the server RPCs that need it.
- Build `/agent` to reveal Nova, Pixel, Mischief, or Luna and that player's
  secret line only. Show the catchphrases: Nova “Follow me. I have a plan.
  Mostly.”; Pixel “It works on my machine.”; Mischief “Would I ever lie?
  (Yes.)”; Luna “Someone here is acting sus.”
- Keep the story flow moving from story to agent reveal to Twin Clans, then
  squad hunt, vault, crazy court, and awards. The host controls the stage and
  each phone follows that stage.
- Run the production build and report how to test the join flow.

### 3. Squad

- Build `/squad` to create or join a squad with a four-character code.
- Enforce server-side that a squad must contain all four distinct agents before
  extra players can join.
- Run the production build and report how to test squad creation, joining, and
  the full-agent requirement.

### 4. Vault

- Build `/vault` with the player's puzzle and line, code entry, squad tries,
  wrong-answer freeze countdown, and solver state.
- Enforce three tries per squad and a 30-second freeze after a wrong try on the
  server; do not expose the vault code to the client.
- Award points server-side: 100 for first, 80 for second, 60 for third, and 40
  for later solvers.
- Run the production build and report how to test success, wrong tries, and
  freeze behavior.

### 5. Host

- Build `/host` with server-validated PIN access, stage buttons for lobby,
  squads, vault, and court, a timer, QR code, court points, and leaderboard.
- Expose host actions and aggregate event data only through protected RPCs.
- Run the production build and report how to test host controls and projected
  display behavior.

### 6. Polish

- Apply the bright sticker visual style, thick dark outlines, large
  touch-friendly buttons, and small-screen readable layouts.
- Make the host view high-contrast and readable at projector scale; add
  accessible labels and resilient loading/error states.
- Ensure player clients check the current stage every three seconds, with
  randomized per-client delay and recovery from weak or interrupted internet.
- Only after the complete game works, add Motion animations using transform and
  opacity only: Nova heroic rise; Pixel typing bounce and pixel glitch;
  Mischief wobble and tilt; Luna slow float and magnifier sweep. Add shared
  mystery-box shake, card flip, button press, jump, and confetti on solve.
- Keep animation smooth on budget phones and respect reduced-motion settings.
- Run the production build and final checks, then report deployment steps and
  any access or configuration needed to publish the app.

## Security and verification constraints

- Never place the vault code, host PIN, or all secret lines in browser code,
  bundled assets, or publicly readable tables.
- Enable RLS on every table; do not add anonymous/public table policies.
- Route application reads and writes through narrowly scoped security-definer
  functions that validate player tokens or host authorization.
- Verify that the player RPC returns only the caller's own line and that game
  limits, scoring, stage transitions, and locks are enforced on the server.
- Keep capacity, uniqueness, test-data reset authorization, and balanced
  concurrent allocation enforced by the database rather than the client.
- Keep real secrets out of Git; use Supabase-side secret configuration and
  document required setup without including actual secret values.
