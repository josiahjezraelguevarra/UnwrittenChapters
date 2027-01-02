import { describe, expect, it } from 'vitest';
import {
  MIGRATIONS,
  ensureMigrations,
  runMigrations,
  splitSqlStatements
} from '../src/server/migrations';

interface MockDbOptions {
  alreadyApplied?: string[];
  failOn?: (sql: string) => Error | null;
}

function createMockD1(options: MockDbOptions = {}) {
  const executed: string[] = [];
  const applied = new Set<string>(options.alreadyApplied ?? []);
  let failOnceUsed = false;

  const db = {
    prepare(sql: string) {
      let boundArgs: unknown[] = [];
      const stmt = {
        bind(...args: unknown[]) {
          boundArgs = args;
          return stmt;
        },
        async all<T>() {
          if (sql.includes('SELECT name FROM d1_migrations')) {
            return {
              results: Array.from(applied).map((name) => ({ name })) as unknown as T[]
            };
          }
          return { results: [] as T[] };
        },
        async run() {
          if (options.failOn && !failOnceUsed) {
            const err = options.failOn(sql);
            if (err) {
              failOnceUsed = true;
              throw err;
            }
          }
          if (sql.includes('INSERT OR IGNORE INTO d1_migrations')) {
            if (typeof boundArgs[0] === 'string') {
              applied.add(boundArgs[0]);
            }
          } else {
            executed.push(sql);
          }
          return { success: true, meta: { changes: 1 } };
        }
      };
      return stmt;
    }
  } as unknown as D1Database;

  return { db, executed, applied };
}

describe('migrations', () => {
  it('discovers all bundled SQL migration files in ascending order', () => {
    const names = MIGRATIONS.map((m) => m.name);
    expect(names).toEqual([
      '0001_init.sql',
      '0002_visual_customization.sql',
      '0003_gallery_theming.sql',
      '0004_auto_sync.sql',
      '0005_multi_drive_sources.sql',
      '0006_site_stats.sql'
    ]);
    for (const migration of MIGRATIONS) {
      expect(migration.sql.trim().length).toBeGreaterThan(0);
    }
  });

  it('splits SQL statements cleanly while ignoring comments and quoted semicolons', () => {
    const sql = `
      -- Leading comment; not a statement boundary
      CREATE TABLE IF NOT EXISTS sample (
        id TEXT PRIMARY KEY,
        note TEXT NOT NULL DEFAULT 'a;b''c', -- inline comment; ignored
        tags TEXT NOT NULL DEFAULT '[]'
      );
      -- Middle comment
      ALTER TABLE sample ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1;
    `;
    const statements = splitSqlStatements(sql);
    expect(statements).toHaveLength(2);
    expect(statements[0]).toContain("DEFAULT 'a;b''c'");
    expect(statements[1]).toBe(
      'ALTER TABLE sample ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1'
    );
  });

  it('applies unapplied migrations in order and skips already-applied ones', async () => {
    const { db, executed, applied } = createMockD1({
      alreadyApplied: ['0001_init.sql']
    });

    await runMigrations(db, [
      { name: '0001_init.sql', sql: 'CREATE TABLE a (id TEXT);' },
      { name: '0002_next.sql', sql: 'ALTER TABLE a ADD COLUMN b TEXT; ALTER TABLE a ADD COLUMN c TEXT;' }
    ]);

    expect(executed).toEqual([
      'CREATE TABLE IF NOT EXISTS d1_migrations (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  name TEXT UNIQUE,\n  applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL\n)',
      'ALTER TABLE a ADD COLUMN b TEXT',
      'ALTER TABLE a ADD COLUMN c TEXT'
    ]);
    expect(applied.has('0002_next.sql')).toBe(true);

    const beforeCount = executed.length;
    await runMigrations(db, [
      { name: '0001_init.sql', sql: 'CREATE TABLE a (id TEXT);' },
      { name: '0002_next.sql', sql: 'ALTER TABLE a ADD COLUMN b TEXT; ALTER TABLE a ADD COLUMN c TEXT;' }
    ]);
    // Only the tracking table check runs on repeat; no migration DDL re-executes
    expect(executed.length).toBe(beforeCount + 1);
  });

  it('ignores duplicate column name errors on ALTER TABLE ADD COLUMN', async () => {
    const { db, applied } = createMockD1({
      failOn: (sql) =>
        sql.includes('ADD COLUMN auto_sync')
          ? new Error('duplicate column name: auto_sync')
          : null
    });

    await expect(
      runMigrations(db, [
        {
          name: '0004_auto_sync.sql',
          sql: 'ALTER TABLE galleries ADD COLUMN auto_sync INTEGER NOT NULL DEFAULT 1;'
        }
      ])
    ).resolves.toBeUndefined();

    expect(applied.has('0004_auto_sync.sql')).toBe(true);
  });

  it('caches migration execution per D1 instance and retries after failure', async () => {
    const { db, executed } = createMockD1();
    await ensureMigrations(db);
    const afterFirst = executed.length;
    await ensureMigrations(db);
    expect(executed.length).toBe(afterFirst);

    const failing = createMockD1({
      failOn: (sql) =>
        sql.includes('CREATE TABLE IF NOT EXISTS d1_migrations')
          ? new Error('temporary D1 error')
          : null
    });
    await expect(ensureMigrations(failing.db)).rejects.toThrow('temporary D1 error');
    await expect(ensureMigrations(failing.db)).resolves.toBeUndefined();
  });
});
