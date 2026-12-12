/** UI-facing service contract. Implementations can be attached by the services layer without the UI inventing network data. */
export type LeaderboardEntry = { rank: number; name: string; timeMs: number; puzzleId?: string };
export type RaceRoom = { code: string; inviteUrl: string; status: 'waiting'|'ready'|'in-progress'|'finished'; players: Array<{ id:string; name:string; ready:boolean; finished?:boolean; timeMs?:number }> };
export interface ZipServices {
  getLeaderboard?(puzzleId: string): Promise<LeaderboardEntry[]>;
  submitResult?(result: { puzzleId:string; timeMs:number; moves:number }): Promise<void>;
  createRace?(): Promise<RaceRoom>;
  joinRace?(code:string): Promise<RaceRoom>;
  getRace?(code:string): Promise<RaceRoom>;
}
declare global { interface Window { zipServices?: ZipServices } }
