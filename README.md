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
For a complete solo walkthrough, open **Host**, sign in, and advance to **Agent
reveal**, **Squad hunt**, and **Vault** as you progress; players are deliberately
routed to the current host stage.

The interface uses the muted slate, sea-glass, and forest palette with
pixel-art agent portraits, square panels, and high-contrast controls. Motion
respects the device's reduced-motion preference.
The visual theme adds restrained orchid purple, lilac, cream, and near-black
accents around the existing forest and sea-glass palette, inspired by the
attached woodland concept art. Agent faces remain the existing pixel portraits.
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
