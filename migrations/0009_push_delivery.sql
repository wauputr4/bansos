CREATE TABLE IF NOT EXISTS push_notification_outbox (
	event_key TEXT PRIMARY KEY,
	listing_id TEXT NOT NULL,
	payload TEXT NOT NULL,
	state TEXT NOT NULL DEFAULT 'pending',
	attempts INTEGER NOT NULL DEFAULT 0,
	last_error TEXT,
	next_attempt INTEGER NOT NULL DEFAULT 0,
	created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
	updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS push_delivery_receipts (
	event_key TEXT NOT NULL,
	endpoint TEXT NOT NULL,
	status TEXT NOT NULL,
	http_status INTEGER,
	updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
	PRIMARY KEY (event_key, endpoint)
);
