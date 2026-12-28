import { getSupabaseClient } from './supabase'
import type { GameApi } from './game'

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await getSupabaseClient().rpc(name, args)
  if (error) {
    throw new Error(error.message)
  }
  return data as T
}

export const supabaseGameApi: GameApi = {
  joinGame: (displayName, playerToken) =>
    rpc('join_game', {
      p_display_name: displayName,
      p_player_token: playerToken,
    }),
  getMyPlayer: (playerToken) =>
    rpc('get_my_player', { p_player_token: playerToken }),
  getEventStage: () => rpc('get_event_stage'),
  createSquad: (playerToken) =>
    rpc('create_squad', { p_player_token: playerToken }),
  getMySquad: (playerToken) =>
    rpc('get_my_squad', { p_player_token: playerToken }),
  joinSquad: (playerToken, code) =>
    rpc('join_squad', { p_player_token: playerToken, p_code: code }),
  getVault: (playerToken) =>
    rpc('get_vault_state', { p_player_token: playerToken }),
  submitVaultCode: (playerToken, code) =>
    rpc('submit_vault_code', { p_player_token: playerToken, p_code: code }),
  getHostSnapshot: (pin) => rpc('get_host_snapshot', { p_host_pin: pin }),
  setHostStage: (pin, stage) =>
    rpc('set_host_stage', { p_host_pin: pin, p_stage: stage }),
  resetSquadVault: (pin, code) =>
    rpc('reset_squad_vault', { p_host_pin: pin, p_squad_code: code }),
}
