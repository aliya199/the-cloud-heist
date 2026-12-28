-- Run in Supabase SQL Editor after schema.sql and live_game_functions.sql.
-- Replaces only the player-facing puzzle text and hints; the vault code is unchanged.
begin;

update private.agent_cards
set puzzle = case agent
      when 'NOVA' then 'How many vowels are in the word CLOUD?'
      when 'PIXEL' then '0111 is 4 + 2 + 1. What number is that?'
      when 'MISCHIEF' then 'How many words in "Simple Storage Service" start with S?'
      when 'LUNA' then 'What is the middle digit in 404?'
    end,
    secret_line = case agent
      when 'NOVA' then 'The 2 goes in slot 2.'
      when 'PIXEL' then 'The 7 goes first.'
      when 'MISCHIEF' then 'The vowel digit (2) goes last.'
      when 'LUNA' then 'The 0 comes right after the 3.'
    end
where agent in ('NOVA', 'PIXEL', 'MISCHIEF', 'LUNA');

do $verify$
begin
  if (
    select pg_catalog.count(*)
    from (
      values
        ('NOVA', 'How many vowels are in the word CLOUD?', 'The 2 goes in slot 2.'),
        ('PIXEL', '0111 is 4 + 2 + 1. What number is that?', 'The 7 goes first.'),
        ('MISCHIEF', 'How many words in "Simple Storage Service" start with S?', 'The vowel digit (2) goes last.'),
        ('LUNA', 'What is the middle digit in 404?', 'The 0 comes right after the 3.')
    ) as expected(agent, puzzle, secret_line)
    join private.agent_cards as actual
      on actual.agent = expected.agent
     and actual.puzzle = expected.puzzle
     and actual.secret_line = expected.secret_line
  ) <> 4 then
    raise exception 'Could not update all four agent clues.';
  end if;
end;
$verify$;

commit;
