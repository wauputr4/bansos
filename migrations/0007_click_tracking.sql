CREATE TABLE IF NOT EXISTS listing_clicks (
	listing_id TEXT PRIMARY KEY,
	clicks INTEGER NOT NULL DEFAULT 0,
	last_clicked_at TEXT NOT NULL
);
