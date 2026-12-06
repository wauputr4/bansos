CREATE TABLE IF NOT EXISTS blog_posts (
	slug TEXT PRIMARY KEY,
	title TEXT NOT NULL,
	excerpt TEXT NOT NULL,
	content TEXT NOT NULL,
	thumbnail_url TEXT,
	related_bansos_ids TEXT NOT NULL DEFAULT '[]',
	author_name TEXT NOT NULL DEFAULT 'Tim bansos.dev',
	status TEXT NOT NULL DEFAULT 'published',
	published_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
	endpoint TEXT PRIMARY KEY,
	p256dh TEXT NOT NULL,
	auth TEXT NOT NULL,
	created_at TEXT NOT NULL
);
