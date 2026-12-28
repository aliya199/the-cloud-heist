# The Cloud Heist

## Run the local demo

1. Install Node.js 20.19+ or 22.12+.
2. In this folder, run `npm install`.
3. Run `npm run dev`.
4. Open the local URL Vite prints (usually `http://localhost:5173`).

When `.env.local` is missing the Supabase URL or publishable key, development
uses the local demo adapter and displays a **Demo mode** badge. Demo players,
squads, stage, and scores are saved in this browser's localStorage. Fake squad
teammates are supplied so one person can click through the flow. Demo host PIN
for local testing is `2468`; demo vault code for testing is `7230`. Neither value
is included in the production bundle.

To explicitly run the mock while Supabase credentials are present, set
`VITE_CLOUD_HEIST_DEMO=true` in the shell before starting Vite. This override is
development-only and has no effect on production builds.

The local game flow is story and name entry, mystery box, agent reveal, squad
creation/joining, vault attempts and freeze countdown, followed by host stage
controls, QR code, timer, and leaderboard. The host can move player screens
through stages; player clients check the stage about every three seconds.
After a player joins, the host's Lobby and Story stages have dedicated waiting
and briefing screens. Players are kept in squad hunt during the Vault stage
until all four core agents are present.
The host page includes an easy activity for each stage and a suggested
35-minute schedule (3 + 3 + 4 + 3 + 8 + 10 + 3 + 1 minutes).
For a complete solo walkthrough, open **Host**, sign in, and advance to **Agent
reveal**, **Twin Clans**, **Squad hunt**, and **Vault** as you progress; players
are deliberately routed to the current host stage.

The interface uses a bright purple, lilac, cream, and near-black sticker-book
palette with soft rounded cards, bold outlines, clear high-contrast controls,
and expressive portraits for Nova, Pixel, Mischief, and Luna. The reveal screen
has an expandable personal clue; on the vault screen, the squad can tap each
agent card as their clue is shared. That checklist is local to the current
device and never reveals another player's private clue. Motion is limited to
light, transform-based effects and respects reduced-motion settings.

The agent expression sheets are kept unchanged in `art/sheets`. Run
`npm run crop:agent-art` to create review crops and a contact sheet in
`art/previews`; this preview command does not write into `public/agents`. After
approving the crops, run `npm run crop:agent-art:apply` to generate the mapped
WebP portraits used by the game.
The host page's QR code uses the configured join address. For a deployed event,
set `VITE_PUBLIC_JOIN_URL` to the public site URL. For local phone testing, use
the Vite **Network** URL printed in the terminal (or open the host page at that
address) rather than `localhost`, which only resolves on the host computer.
Players can toggle procedural retro sound effects from the speaker button;
Motion animations and solve confetti are bundled in the app.

To clear the local demo state, open **Host**, unlock it with the demo PIN, and
select **Reset local demo data**. This clears demo players, squads, stages,
scores, and the saved player token from this browser.

## Supabase live play setup

This project is Vite + React, not Next.js. Its browser client reads
`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from `.env.local`;
restart `npm run dev` after changing those values. The supplied Supabase project
values are configured in the ignored local `.env.local` file. Do not copy
secrets into `.env.example` or commit `.env.local`.

The publishable key is meant to be exposed in a browser app. Never configure a
Supabase service-role/secret key in a `VITE_` variable. The existing
`@supabase/supabase-js` browser client is sufficient for this SPA:
`@supabase/ssr`, Next.js `cookies()`, and Next.js middleware are not used because
there is no Next.js server or middleware runtime in this project. Player
identity remains in the app's private localStorage token.

The local mock adapter (including its demo PIN, answer, and clue text) is
development-only and excluded from production output.

The database was originally configured with [`schema.sql`](./supabase/schema.sql).
To enable the remaining live squad, vault, and host flows, run the complete
[`live_game_functions.sql`](./supabase/live_game_functions.sql) file in the
Supabase SQL Editor. It is an additive RPC update and does not recreate or clear
player, squad, or score tables. Do not rerun `schema.sql` against an already
initialized project; it is the one-time base schema for a fresh database.
The updated `schema.sql` contains the simplified clues for new projects. For an
already initialized project, run [`easy_mode_clues.sql`](./supabase/easy_mode_clues.sql)
after the live functions file; it only updates the four agent clue texts and
does not change the vault code or player data.

The new RPCs:

- Create a squad and its creator's membership in one database transaction. A
  code is returned only after both are committed; retries for the same player
  return that same squad code instead of creating duplicates.
- Let distinct agents fill the first four seats before duplicate agents can
  join. Missing, solved, or exhausted squad codes return explicit errors.
- Restore a player's existing squad after a refresh, so the valid code is not
  lost from the screen.
- Enforce vault attempts, freezes, scoring order, and host-only stage/attempt
  reset actions in the database.

After running the SQL update, restart the dev server and test with separate
browser profiles/devices: open `/`, join four players with different agents,
create a squad on one device, and enter its code on the other three. Refresh a
player on `/squad` to verify its code and roster are restored. Then use `/host`
to advance stages, and test the vault and host leaderboard. The host can reset
attempts for an unsolved squad; solved squads cannot be reset.

The Supabase CLI is not authenticated in this workspace, so the SQL update
needs to be run from the Supabase SQL Editor.

Run `npm run build` for a production build and `npm run lint` for lint checks.

The database schema allows 100 players. To exercise concurrent player creation
against an isolated Supabase event database, run `npm run load-test` with the
required environment variables from `.env.local` plus
`SUPABASE_SERVICE_ROLE_KEY` and `CLOUD_HEIST_HOST_PIN` set securely in the
shell. It defaults to 100 simultaneous test players; set
`CLOUD_HEIST_LOAD_TEST_PLAYERS=90` (or any value up to 100) to test a smaller
event. The script refuses to run when real players already exist and removes
only its own test-run data afterward.
