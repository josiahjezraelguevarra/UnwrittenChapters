export interface SqlMigration {
  name: string;
  sql: string;
}

const RAW_MIGRATIONS = import.meta.glob<string>('../../migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true
});

export const MIGRATIONS: ReadonlyArray<SqlMigration> = Object.entries(RAW_MIGRATIONS)
  .map(([path, sql]) => ({
    name: path.split('/').pop() || path,
    sql
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

const CREATE_TRACKING_TABLE_SQL = `CREATE TABLE IF NOT EXISTS d1_migrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE,
  applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
)`;

const ALTER_ADD_COLUMN_RE = /^\s*ALTER\s+TABLE\s+.+\s+ADD\s+(?:COLUMN\s+)?/i;
const DUPLICATE_COLUMN_RE = /duplicate column name/i;

export function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inSingleQuote = false;
  let inLineComment = false;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      if (ch === '\n') {
        inLineComment = false;
        current += ch;
      }
      continue;
    }

    if (!inSingleQuote && ch === '-' && next === '-') {
      inLineComment = true;
      i += 1;
      continue;
    }

    if (ch === "'") {
      current += ch;
      if (inSingleQuote && next === "'") {
        current += next;
        i += 1;
      } else {
        inSingleQuote = !inSingleQuote;
      }
      continue;
    }

    if (!inSingleQuote && ch === ';') {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = '';
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

export async function runMigrations(
  db: D1Database,
  migrations: ReadonlyArray<SqlMigration> = MIGRATIONS
): Promise<void> {
  await db.prepare(CREATE_TRACKING_TABLE_SQL).run();

  const appliedRes = await db
    .prepare('SELECT name FROM d1_migrations')
    .all<{ name: string | null }>();
  const applied = new Set(
    (appliedRes.results ?? [])
      .map((row) => row.name)
      .filter((name): name is string => typeof name === 'string' && name.length > 0)
  );

  for (const migration of migrations) {
    if (applied.has(migration.name)) continue;

    const statements = splitSqlStatements(migration.sql);
    for (const stmt of statements) {
      try {
        await db.prepare(stmt).run();
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (ALTER_ADD_COLUMN_RE.test(stmt) && DUPLICATE_COLUMN_RE.test(message)) {
          continue;
        }
        throw err;
      }
    }

    await db
      .prepare('INSERT OR IGNORE INTO d1_migrations (name) VALUES (?1)')
      .bind(migration.name)
      .run();
  }
}

const migrationPromises = new WeakMap<D1Database, Promise<void>>();

export function ensureMigrations(db: D1Database | undefined): Promise<void> {
  if (!db) return Promise.resolve();

  const existing = migrationPromises.get(db);
  if (existing) return existing;

  const promise = runMigrations(db).catch((err) => {
    migrationPromises.delete(db);
    throw err;
  });

  migrationPromises.set(db, promise);
  return promise;
}
