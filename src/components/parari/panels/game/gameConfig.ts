export const GAME_IDS = ["tic-tac-toe", "reversi", "gomoku", "slide-15", "memory", "number-merge", "sudoku", "minesweeper", "word-search"] as const;
export type GameId = typeof GAME_IDS[number];
export function isPuzzleGame(game: GameId): boolean {
  return game === "sudoku" || game === "minesweeper" || game === "word-search";
}
export function isSoloGame(game: GameId): boolean {
  return game === "slide-15" || game === "memory" || game === "number-merge" || isPuzzleGame(game);
}
function isGameId(value: unknown): value is GameId {
  return GAME_IDS.some(id => id === value);
}
export type GameMode = "computer" | "local";
export type GameDifficulty = "easy" | "normal" | "hard";
export type GameConfig = { version: 1; id: string; game: GameId; title: string; mode: GameMode; difficulty: GameDifficulty };

export function normalizeGameConfig(value: unknown): GameConfig {
  const data = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  return {
    version: 1,
    id: typeof data.id === "string" ? data.id.slice(0, 100) : "",
    game: isGameId(data.game) ? data.game : "tic-tac-toe",
    title: typeof data.title === "string" ? data.title.slice(0, 120) : "",
    mode: data.mode === "local" ? "local" : "computer",
    difficulty: data.difficulty === "easy" || data.difficulty === "hard" ? data.difficulty : "normal",
  };
}
export function createGameConfig(): GameConfig {
  return normalizeGameConfig({id: globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)});
}
// Author settings only; reader play state is never serialized.
export function parseGamePanel(raw: string): GameConfig {
  try {
    return normalizeGameConfig(JSON.parse(raw.split(/\r?\n/).find(line => line.startsWith("config: "))?.slice(8) ?? "{}"));
  } catch { return normalizeGameConfig(null); }
}
export function serializeGamePanel(config: GameConfig): string {
  return "[GAME]\nconfig: " + JSON.stringify(normalizeGameConfig(config)) + "\n[/GAME]";
}
