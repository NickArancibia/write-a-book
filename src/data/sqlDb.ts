/** The minimum the app uses from a SQLite database (satisfied by the Tauri plugin and the dev adapter). */
export interface SqlDb {
  select<T>(query: string, bindValues?: unknown[]): Promise<T>;
  execute(query: string, bindValues?: unknown[]): Promise<unknown>;
  close(): Promise<unknown>;
}
