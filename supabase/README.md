# Supabase setup

## Fresh database

1. Create a Supabase project.
2. Before running [`schema.sql`](./schema.sql), replace its two one-time
   configuration placeholders: `CHANGE_ME_VAULT_CODE` on line 384 and
   `CHANGE_ME_HOST_PIN` on line 385. Use the event's private values and do not
   commit the edited file.
3. Paste and run the entire `schema.sql` file in the Supabase SQL Editor.
4. Paste and run the entire [`live_game_functions.sql`](./live_game_functions.sql)
   file in SQL Editor. This adds the live squad, vault, and host RPCs.
5. The current schema already includes the simpler player clues.

## Existing database

If `schema.sql` has already been run, **do not run it again**. Run only
`live_game_functions.sql` in the Supabase SQL Editor. It only creates/replaces
RPC functions and does not recreate or clear players, squads, attempts, or
scores. Then run [`easy_mode_clues.sql`](./easy_mode_clues.sql) to update the
four player-facing questions and hints. That update keeps the existing vault
code and player data unchanged.

## App configuration and checks

- The Vite app uses `VITE_SUPABASE_URL` and
  `VITE_SUPABASE_PUBLISHABLE_KEY` in the ignored local `.env.local` file. Never
  put the service-role key in the browser or a `VITE_` variable.
- After running the live functions file, test with four different players on
  separate browser profiles/devices. Create a squad on one device, join its
  four-character code from three other agents, then refresh `/squad` to verify
  the membership/code is recovered.
- Wrong vault codes are serialized per squad, consume one of three tries, and
  freeze that squad for 30 seconds. The host can reset tries for an unsolved
  squad; a solved squad cannot be reset or joined.
- Run the 100-player load test only against an isolated Supabase project with
  no live players. Set `SUPABASE_SERVICE_ROLE_KEY` and `CLOUD_HEIST_HOST_PIN` in
  the shell in addition to the Vite variables, then run `npm run load-test`.
  The script checks IDs and agent balance and removes only its own test run.
  If interrupted, use its printed run ID with the `reset_test_data` RPC.

This workspace's Supabase CLI is not authenticated, so database SQL must be
run from the Supabase SQL Editor.
