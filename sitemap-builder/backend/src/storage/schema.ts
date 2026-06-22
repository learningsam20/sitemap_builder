import type { Database } from 'better-sqlite3';

/**
 * Initializes all database tables, indexes, FTS5 virtual tables, and triggers.
 */
export function initDatabase(db: Database): void {
  // Enable WAL mode for better concurrent read performance
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  // ── crawl_metadata ─────────────────────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS crawl_metadata (
      crawl_id          TEXT PRIMARY KEY,
      seed_url          TEXT NOT NULL,
      started_at        TEXT NOT NULL,
      completed_at      TEXT,
      status            TEXT NOT NULL DEFAULT 'running',
      pages_visited     INTEGER NOT NULL DEFAULT 0,
      pages_failed      INTEGER NOT NULL DEFAULT 0,
      pages_skipped     INTEGER NOT NULL DEFAULT 0,
      controls_extracted INTEGER NOT NULL DEFAULT 0,
      auth_mode         TEXT NOT NULL DEFAULT 'none',
      llm_provider      TEXT NOT NULL DEFAULT '',
      llm_model         TEXT NOT NULL DEFAULT '',
      config_hash       TEXT NOT NULL DEFAULT '',
      scan_type         TEXT NOT NULL DEFAULT 'Pages and Controls',
      failed_pages      TEXT NOT NULL DEFAULT '[]',
      current_action    TEXT,
      max_pages         INTEGER NOT NULL DEFAULT 0,
      phase_times       TEXT,
      use_llm           INTEGER NOT NULL DEFAULT 1
    );
  `);

  // Simple auto-migration for existing DBs
  try { db.exec(`ALTER TABLE crawl_metadata ADD COLUMN current_action TEXT;`); } catch (e) {}
  try { db.exec(`ALTER TABLE crawl_metadata ADD COLUMN max_pages INTEGER NOT NULL DEFAULT 0;`); } catch (e) {}
  try { db.exec(`ALTER TABLE crawl_metadata ADD COLUMN phase_times TEXT;`); } catch (e) {}
  try { db.exec(`ALTER TABLE crawl_metadata ADD COLUMN scan_type TEXT NOT NULL DEFAULT 'Pages and Controls';`); } catch (e) {}
  try { db.exec(`ALTER TABLE crawl_metadata ADD COLUMN use_llm INTEGER NOT NULL DEFAULT 1;`); } catch (e) {}

  // ── pages ───────────────────────────────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS pages (
      page_id                TEXT PRIMARY KEY,
      crawl_id               TEXT NOT NULL,
      url                    TEXT NOT NULL,
      path                   TEXT NOT NULL,
      title                  TEXT NOT NULL DEFAULT '',
      canonical_url          TEXT,
      auth_required          INTEGER NOT NULL DEFAULT 0,
      depth                  INTEGER NOT NULL DEFAULT 0,
      status                 TEXT NOT NULL DEFAULT 'pending',
      failure_reason         TEXT,
      failure_code           TEXT,
      functionality_summary  TEXT,
      functionality_category TEXT,
      primary_actions        TEXT NOT NULL DEFAULT '[]',
      preconditions          TEXT NOT NULL DEFAULT '[]',
      destructive_actions    TEXT NOT NULL DEFAULT '[]',
      key_attributes         TEXT,
      content_summary        TEXT,
      screenshot_path        TEXT,
      crawled_at             TEXT NOT NULL,
      updated_at             TEXT,
      UNIQUE(crawl_id, url)
    );
    CREATE INDEX IF NOT EXISTS idx_pages_crawl_id ON pages(crawl_id);
    CREATE INDEX IF NOT EXISTS idx_pages_crawl_url ON pages(crawl_id, url);
    CREATE INDEX IF NOT EXISTS idx_pages_status ON pages(crawl_id, status);
    CREATE INDEX IF NOT EXISTS idx_pages_auth ON pages(crawl_id, auth_required);
    CREATE INDEX IF NOT EXISTS idx_pages_category ON pages(crawl_id, functionality_category);
    CREATE INDEX IF NOT EXISTS idx_pages_category ON pages(crawl_id, functionality_category);
  `);

  try { db.exec(`ALTER TABLE pages ADD COLUMN key_attributes TEXT;`); } catch (e) {}

  // ── controls ────────────────────────────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS controls (
      control_id        TEXT PRIMARY KEY,
      page_id           TEXT NOT NULL,
      crawl_id          TEXT NOT NULL,
      selector          TEXT NOT NULL,
      xpath             TEXT,
      role              TEXT NOT NULL DEFAULT '',
      type              TEXT NOT NULL DEFAULT '',
      label             TEXT,
      action            TEXT NOT NULL DEFAULT '',
      normalized_action TEXT,
      confidence        REAL,
      visible           INTEGER NOT NULL DEFAULT 1,
      enabled           INTEGER NOT NULL DEFAULT 1,
      href              TEXT,
      bbox              TEXT,
      nearby_text       TEXT,
      section           TEXT,
      updated_at        TEXT,
      UNIQUE(crawl_id, page_id, selector)
    );
    CREATE INDEX IF NOT EXISTS idx_controls_crawl_id ON controls(crawl_id);
    CREATE INDEX IF NOT EXISTS idx_controls_page_id ON controls(page_id);
    CREATE INDEX IF NOT EXISTS idx_controls_crawl_page ON controls(crawl_id, page_id);
    CREATE INDEX IF NOT EXISTS idx_controls_action ON controls(crawl_id, action);
    CREATE INDEX IF NOT EXISTS idx_controls_normalized_action ON controls(crawl_id, normalized_action);
    CREATE INDEX IF NOT EXISTS idx_controls_section ON controls(crawl_id, section);
  `);

  // ── edges ───────────────────────────────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS edges (
      edge_id     TEXT PRIMARY KEY,
      crawl_id    TEXT NOT NULL,
      source_id   TEXT NOT NULL,
      target_id   TEXT NOT NULL,
      edge_type   TEXT NOT NULL,
      UNIQUE(crawl_id, source_id, target_id, edge_type)
    );
    CREATE INDEX IF NOT EXISTS idx_edges_crawl_id ON edges(crawl_id);
    CREATE INDEX IF NOT EXISTS idx_edges_source ON edges(crawl_id, source_id);
    CREATE INDEX IF NOT EXISTS idx_edges_target ON edges(crawl_id, target_id);
  `);

  // ── llm_cache ───────────────────────────────────────────────────────────────
  db.exec(`
    CREATE TABLE IF NOT EXISTS llm_cache (
      prompt_hash TEXT PRIMARY KEY,
      response    TEXT NOT NULL,
      created_at  INTEGER NOT NULL
    );
  `);

  // ── FTS5 virtual tables ─────────────────────────────────────────────────────
  db.exec(`
    CREATE VIRTUAL TABLE IF NOT EXISTS pages_fts USING fts5(
      page_id UNINDEXED,
      crawl_id UNINDEXED,
      title,
      functionality_summary,
      content_summary,
      content=pages,
      content_rowid=rowid
    );

    CREATE VIRTUAL TABLE IF NOT EXISTS controls_fts USING fts5(
      control_id UNINDEXED,
      crawl_id UNINDEXED,
      label,
      nearby_text,
      content=controls,
      content_rowid=rowid
    );
  `);

  // ── FTS5 sync triggers for pages ────────────────────────────────────────────
  db.exec(`
    CREATE TRIGGER IF NOT EXISTS pages_fts_insert AFTER INSERT ON pages BEGIN
      INSERT INTO pages_fts(rowid, page_id, crawl_id, title, functionality_summary, content_summary)
        VALUES (new.rowid, new.page_id, new.crawl_id, new.title, new.functionality_summary, new.content_summary);
    END;

    CREATE TRIGGER IF NOT EXISTS pages_fts_delete AFTER DELETE ON pages BEGIN
      INSERT INTO pages_fts(pages_fts, rowid, page_id, crawl_id, title, functionality_summary, content_summary)
        VALUES ('delete', old.rowid, old.page_id, old.crawl_id, old.title, old.functionality_summary, old.content_summary);
    END;

    CREATE TRIGGER IF NOT EXISTS pages_fts_update AFTER UPDATE ON pages BEGIN
      INSERT INTO pages_fts(pages_fts, rowid, page_id, crawl_id, title, functionality_summary, content_summary)
        VALUES ('delete', old.rowid, old.page_id, old.crawl_id, old.title, old.functionality_summary, old.content_summary);
      INSERT INTO pages_fts(rowid, page_id, crawl_id, title, functionality_summary, content_summary)
        VALUES (new.rowid, new.page_id, new.crawl_id, new.title, new.functionality_summary, new.content_summary);
    END;
  `);

  // ── FTS5 sync triggers for controls ─────────────────────────────────────────
  db.exec(`
    CREATE TRIGGER IF NOT EXISTS controls_fts_insert AFTER INSERT ON controls BEGIN
      INSERT INTO controls_fts(rowid, control_id, crawl_id, label, nearby_text)
        VALUES (new.rowid, new.control_id, new.crawl_id, new.label, new.nearby_text);
    END;

    CREATE TRIGGER IF NOT EXISTS controls_fts_delete AFTER DELETE ON controls BEGIN
      INSERT INTO controls_fts(controls_fts, rowid, control_id, crawl_id, label, nearby_text)
        VALUES ('delete', old.rowid, old.control_id, old.crawl_id, old.label, old.nearby_text);
    END;

    CREATE TRIGGER IF NOT EXISTS controls_fts_update AFTER UPDATE ON controls BEGIN
      INSERT INTO controls_fts(controls_fts, rowid, control_id, crawl_id, label, nearby_text)
        VALUES ('delete', old.rowid, old.control_id, old.crawl_id, old.label, old.nearby_text);
      INSERT INTO controls_fts(rowid, control_id, crawl_id, label, nearby_text)
        VALUES (new.rowid, new.control_id, new.crawl_id, new.label, new.nearby_text);
    END;
  `);
}
