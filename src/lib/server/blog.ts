type D1Database = App.Platform['env']['DB'];

export interface BlogPost {
	slug: string;
	title: string;
	excerpt: string;
	content: string;
	thumbnailUrl?: string | null;
	relatedBansosIds: string[];
	authorName: string;
	status: 'published' | 'draft';
	publishedAt: string;
	updatedAt: string;
}

const SEED_POSTS: BlogPost[] = [
	{
		slug: 'cara-dapat-ai-api-credits-gratis-untuk-developer-indonesia',
		title: 'Cara Dapat AI API Credits Gratis untuk Developer Indonesia (2026)',
		excerpt:
			'Panduan praktis mengumpulkan kredit API LLM gratis untuk eksperimen Claude, GPT, dan Gemini tanpa kartu kredit internasional.',
		content: `## Kenapa Developer Butuh Bansos AI?

Biaya langganan API AI dalam USD sering terasa berat untuk proyek sampingan, skripsi, atau MVP awal. Untungnya, ada beberapa provider resmi dan gateway lokal yang menyediakan kredit gratis.

## Langkah Cepat Memulai

1. Pilih gateway atau provider yang mendukung **No Credit Card** terlebih dahulu.
2. Siapkan akun GitHub atau email aktif untuk verifikasi.
3. Pantau kuota harian/bulanan agar tidak terkena tagihan mendadak.

## Rekomendasi Bansos AI Aktif

Cek daftar bansos terkurasi di bawah artikel ini untuk langsung klaim kredit dan melihat panduan langkah demi langkahnya.`,
		thumbnailUrl: '/og-banner.png',
		relatedBansosIds: [
			'bynara-ai-router-free-payg',
			'freemodel-invite-referral-10',
			'kie-ai-api-discount-credit'
		],
		authorName: 'Tim bansos.dev',
		status: 'published',
		publishedAt: '2026-12-06',
		updatedAt: '2026-12-06'
	},
	{
		slug: 'starter-pack-hosting-domain-gratis-skripsi-dan-portofolio',
		title: 'Starter Pack Hosting & Domain Gratis untuk Skripsi dan Portofolio',
		excerpt:
			'Kombinasi domain, shared hosting diskon lokal, dan cloud credit agar proyek kuliah dan portofolio tetap online dengan biaya minimal.',
		content: `## Bangun Portofolio Tanpa Bikin Dompet Kering

Banyak mahasiswa dan junior developer menunda deploy proyek karena biaya domain dan VPS. Padahal kombinasi promo lokal dan program pelajar sudah lebih dari cukup untuk menjalankan aplikasi produksi skala kecil.

## Stack yang Direkomendasikan

1. **Subdomain / Domain:** Manfaatkan subdomain gratis permanen dari DigitalPlat atau promo domain lokal.
2. **Hosting / VPS:** Gunakan diskon eksklusif hosting lokal untuk proyek PHP/Node/Laravel, atau Cloudflare Pages untuk frontend & SvelteKit.
3. **Cloud Credits:** Jika membangun startup tahap awal, ajukan AWS Activate atau Google for Startups.

Klik kartu bansos di bawah untuk melihat kode promo dan syarat klaim terbarunya.`,
		thumbnailUrl: '/og-banner.png',
		relatedBansosIds: [
			'jagoanhosting-promo-exclusive',
			'subdomain-gratis-permanen-untuk-developer-pelajar-dari-digitalplat'
		],
		authorName: 'Tim bansos.dev',
		status: 'published',
		publishedAt: '2026-12-05',
		updatedAt: '2026-12-05'
	}
];

type BlogRow = {
	slug: string;
	title: string;
	excerpt: string;
	content: string;
	thumbnail_url: string | null;
	related_bansos_ids: string;
	author_name: string;
	status: string;
	published_at: string;
	updated_at: string;
};

function mapRow(row: BlogRow): BlogPost {
	let related: string[] = [];
	try {
		const parsed = JSON.parse(row.related_bansos_ids);
		if (Array.isArray(parsed)) related = parsed.map(String);
	} catch {
		related = [];
	}
	return {
		slug: row.slug,
		title: row.title,
		excerpt: row.excerpt,
		content: row.content,
		thumbnailUrl: row.thumbnail_url,
		relatedBansosIds: related,
		authorName: row.author_name,
		status: row.status === 'draft' ? 'draft' : 'published',
		publishedAt: row.published_at,
		updatedAt: row.updated_at
	};
}

export async function listBlogPosts(db?: D1Database): Promise<BlogPost[]> {
	if (!db) return SEED_POSTS;
	try {
		const { results } = await db
			.prepare(
				`SELECT slug, title, excerpt, content, thumbnail_url, related_bansos_ids, author_name, status, published_at, updated_at
				 FROM blog_posts WHERE status = 'published' ORDER BY published_at DESC`
			)
			.all<BlogRow>();
		const dbPosts: BlogPost[] = (results || []).map(mapRow);
		const slugs = new Set(dbPosts.map((p) => p.slug));
		return [...dbPosts, ...SEED_POSTS.filter((p) => !slugs.has(p.slug))];
	} catch {
		return SEED_POSTS;
	}
}

export async function getBlogPostBySlug(db: D1Database | undefined, slug: string): Promise<BlogPost | null> {
	const posts = await listBlogPosts(db);
	return posts.find((p) => p.slug === slug) ?? null;
}

export async function saveBlogPost(
	db: D1Database | undefined,
	post: Omit<BlogPost, 'updatedAt'>
): Promise<BlogPost> {
	const now = new Date().toISOString();
	const full: BlogPost = { ...post, updatedAt: now };
	if (db) {
		await db
			.prepare(
				`INSERT INTO blog_posts (slug, title, excerpt, content, thumbnail_url, related_bansos_ids, author_name, status, published_at, updated_at)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				 ON CONFLICT(slug) DO UPDATE SET
				   title = excluded.title,
				   excerpt = excluded.excerpt,
				   content = excluded.content,
				   thumbnail_url = excluded.thumbnail_url,
				   related_bansos_ids = excluded.related_bansos_ids,
				   author_name = excluded.author_name,
				   status = excluded.status,
				   updated_at = excluded.updated_at`
			)
			.bind(
				full.slug,
				full.title,
				full.excerpt,
				full.content,
				full.thumbnailUrl || null,
				JSON.stringify(full.relatedBansosIds),
				full.authorName,
				full.status,
				full.publishedAt,
				full.updatedAt
			)
			.run();
	} else {
		const idx = SEED_POSTS.findIndex((p) => p.slug === full.slug);
		if (idx >= 0) SEED_POSTS[idx] = full;
		else SEED_POSTS.unshift(full);
	}
	return full;
}
