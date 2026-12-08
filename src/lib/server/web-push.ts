import type { DynamicDb } from './dynamic-db';

export type WebPushConfig = Record<string, unknown> & {
	VAPID_PUBLIC_KEY?: string;
	VAPID_PRIVATE_KEY?: string;
	VAPID_SUBJECT?: string;
};

export interface PushNotificationPayload {
	title: string;
	body: string;
	url: string;
}

const MAX_ATTEMPTS = 5;
const BACKOFF_SECONDS = [30, 120, 300, 900, 1800];

function base64UrlDecode(input: string): Uint8Array<ArrayBuffer> {
	const padding = '='.repeat((4 - (input.length % 4)) % 4);
	const base64 = (input + padding).replace(/-/g, '+').replace(/_/g, '/');
	const raw = atob(base64);
	const buf = new ArrayBuffer(raw.length);
	const bytes = new Uint8Array(buf);
	for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
	return bytes;
}

function base64UrlEncode(bytes: Uint8Array): string {
	let binary = '';
	for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
	return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array<ArrayBuffer> {
	const total = arrays.reduce((sum, a) => sum + a.length, 0);
	const buf = new ArrayBuffer(total);
	const out = new Uint8Array(buf);
	let offset = 0;
	for (const arr of arrays) {
		out.set(arr, offset);
		offset += arr.length;
	}
	return out;
}

async function hkdfExpand(
	salt: Uint8Array<ArrayBuffer>,
	ikm: Uint8Array<ArrayBuffer>,
	info: Uint8Array<ArrayBuffer>,
	length: number
): Promise<Uint8Array<ArrayBuffer>> {
	const keyMaterial = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
	const bits = await crypto.subtle.deriveBits(
		{ name: 'HKDF', hash: 'SHA-256', salt, info },
		keyMaterial,
		length * 8
	);
	return new Uint8Array(bits);
}

async function createVapidJwt(
	endpoint: string,
	publicKeyB64: string,
	privateKeyB64: string,
	subject: string
): Promise<string> {
	const pubBytes = base64UrlDecode(publicKeyB64);
	if (pubBytes.length !== 65 || pubBytes[0] !== 4) {
		throw new Error('Invalid VAPID public key');
	}
	const x = base64UrlEncode(pubBytes.slice(1, 33));
	const y = base64UrlEncode(pubBytes.slice(33, 65));

	const signingKey = await crypto.subtle.importKey(
		'jwk',
		{ kty: 'EC', crv: 'P-256', x, y, d: privateKeyB64 },
		{ name: 'ECDSA', namedCurve: 'P-256' },
		false,
		['sign']
	);

	const origin = new URL(endpoint).origin;
	const exp = Math.floor(Date.now() / 1000) + 12 * 60 * 60;
	const header = base64UrlEncode(new TextEncoder().encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
	const claims = base64UrlEncode(
		new TextEncoder().encode(JSON.stringify({ aud: origin, exp, sub: subject }))
	);
	const unsigned = `${header}.${claims}`;
	const signature = new Uint8Array(
		await crypto.subtle.sign(
			{ name: 'ECDSA', hash: 'SHA-256' },
			signingKey,
			new TextEncoder().encode(unsigned)
		)
	);
	return `${unsigned}.${base64UrlEncode(signature)}`;
}

async function encryptAes128Gcm(
	plaintext: Uint8Array<ArrayBuffer>,
	uaPublicB64: string,
	authSecretB64: string
): Promise<Uint8Array<ArrayBuffer>> {
	const uaPublicBytes = base64UrlDecode(uaPublicB64);
	const authSecret = base64UrlDecode(authSecretB64);

	const localKeyPair = (await crypto.subtle.generateKey(
		{ name: 'ECDH', namedCurve: 'P-256' },
		true,
		['deriveBits']
	)) as CryptoKeyPair;

	const asPublicBytes = new Uint8Array(await crypto.subtle.exportKey('raw', localKeyPair.publicKey));
	const uaPublicKey = await crypto.subtle.importKey(
		'raw',
		uaPublicBytes,
		{ name: 'ECDH', namedCurve: 'P-256' },
		false,
		[]
	);

	const ecdhSecret = new Uint8Array(
		await crypto.subtle.deriveBits(
			{ name: 'ECDH', public: uaPublicKey },
			localKeyPair.privateKey,
			256
		)
	);

	const keyInfo = concatBytes(
		new TextEncoder().encode('WebPush: info\0'),
		uaPublicBytes,
		asPublicBytes
	);
	const ikm = await hkdfExpand(authSecret, ecdhSecret, keyInfo, 32);

	const saltBuf = new ArrayBuffer(16);
	const salt = new Uint8Array(saltBuf);
	crypto.getRandomValues(salt);

	const cek = await hkdfExpand(
		salt,
		ikm,
		new TextEncoder().encode('Content-Encoding: aes128gcm\0'),
		16
	);
	const nonce = await hkdfExpand(
		salt,
		ikm,
		new TextEncoder().encode('Content-Encoding: nonce\0'),
		12
	);

	const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
	const paddedPlaintext = concatBytes(plaintext, new Uint8Array([2]));
	const ciphertext = new Uint8Array(
		await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, paddedPlaintext)
	);

	const headerBuf = new ArrayBuffer(21);
	const headerView = new DataView(headerBuf);
	new Uint8Array(headerBuf, 0, 16).set(salt);
	headerView.setUint32(16, 4096, false);
	headerView.setUint8(20, asPublicBytes.length);

	return concatBytes(new Uint8Array(headerBuf), asPublicBytes, ciphertext);
}

export function webPushEnabled(config: WebPushConfig): boolean {
	return Boolean(
		String(config.VAPID_PUBLIC_KEY || '').trim() && String(config.VAPID_PRIVATE_KEY || '').trim()
	);
}

export async function sendWebPushMessage(
	subscription: { endpoint: string; p256dh: string; auth: string },
	payload: PushNotificationPayload,
	config: WebPushConfig
): Promise<{ ok: boolean; status: number; expired: boolean; error?: string }> {
	const publicKey = String(config.VAPID_PUBLIC_KEY || '').trim();
	const privateKey = String(config.VAPID_PRIVATE_KEY || '').trim();
	const subject = String(config.VAPID_SUBJECT || 'mailto:submit@bansos.dev').trim();

	if (!publicKey || !privateKey) {
		return { ok: false, status: 0, expired: false, error: 'VAPID not configured' };
	}

	try {
		const jwt = await createVapidJwt(subscription.endpoint, publicKey, privateKey, subject);
		const plaintext = new TextEncoder().encode(JSON.stringify(payload));
		const body = await encryptAes128Gcm(plaintext, subscription.p256dh, subscription.auth);

		const res = await fetch(subscription.endpoint, {
			method: 'POST',
			headers: {
				Authorization: `vapid t=${jwt}, k=${publicKey}`,
				'Content-Encoding': 'aes128gcm',
				'Content-Type': 'application/octet-stream',
				TTL: '86400'
			},
			body
		});

		if (res.status === 404 || res.status === 410) {
			return { ok: false, status: res.status, expired: true, error: `HTTP ${res.status}` };
		}
		if (res.ok || res.status === 201) {
			return { ok: true, status: res.status, expired: false };
		}
		return { ok: false, status: res.status, expired: false, error: `HTTP ${res.status}` };
	} catch (err) {
		return {
			ok: false,
			status: 0,
			expired: false,
			error: err instanceof Error ? err.message.slice(0, 180) : 'Network error'
		};
	}
}

export async function dispatchWebPush(
	db: DynamicDb,
	eventKey: string,
	config: WebPushConfig
): Promise<{ sent: number; expired: number; failed: number; skipped: boolean }> {
	if (!webPushEnabled(config)) {
		return { sent: 0, expired: 0, failed: 0, skipped: true };
	}

	const now = Math.floor(Date.now() / 1000);
	const outbox = await db
		.prepare(
			`SELECT event_key, listing_id, payload, state, attempts, next_attempt
			 FROM push_notification_outbox
			 WHERE event_key = ?`
		)
		.bind(eventKey)
		.first<{
			event_key: string;
			listing_id: string;
			payload: string;
			state: string;
			attempts: number;
			next_attempt: number;
		}>();

	if (!outbox || outbox.state === 'sent' || outbox.attempts >= MAX_ATTEMPTS || outbox.next_attempt > now) {
		return { sent: 0, expired: 0, failed: 0, skipped: true };
	}

	const payload = JSON.parse(outbox.payload) as PushNotificationPayload;
	const { results: subs } = await db
		.prepare(
			`SELECT ps.endpoint, ps.p256dh, ps.auth
			 FROM push_subscriptions ps
			 LEFT JOIN push_delivery_receipts r
			   ON r.event_key = ? AND r.endpoint = ps.endpoint AND r.status IN ('sent', 'gone')
			 WHERE r.endpoint IS NULL`
		)
		.bind(eventKey)
		.all<{ endpoint: string; p256dh: string; auth: string }>();

	let sent = 0;
	let expired = 0;
	let failed = 0;
	let lastError: string | null = null;

	for (const sub of subs) {
		const res = await sendWebPushMessage(sub, payload, config);
		if (res.ok) {
			sent++;
			await db
				.prepare(
					`INSERT INTO push_delivery_receipts (event_key, endpoint, status, http_status, updated_at)
					 VALUES (?, ?, 'sent', ?, CURRENT_TIMESTAMP)
					 ON CONFLICT(event_key, endpoint) DO UPDATE SET status = 'sent', http_status = excluded.http_status, updated_at = CURRENT_TIMESTAMP`
				)
				.bind(eventKey, sub.endpoint, res.status)
				.run();
		} else if (res.expired) {
			expired++;
			await db.batch([
				db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').bind(sub.endpoint),
				db
					.prepare(
						`INSERT INTO push_delivery_receipts (event_key, endpoint, status, http_status, updated_at)
						 VALUES (?, ?, 'gone', ?, CURRENT_TIMESTAMP)
						 ON CONFLICT(event_key, endpoint) DO UPDATE SET status = 'gone', http_status = excluded.http_status, updated_at = CURRENT_TIMESTAMP`
					)
					.bind(eventKey, sub.endpoint, res.status)
			]);
		} else {
			failed++;
			lastError = res.error || `HTTP ${res.status}`;
			await db
				.prepare(
					`INSERT INTO push_delivery_receipts (event_key, endpoint, status, http_status, updated_at)
					 VALUES (?, ?, 'failed', ?, CURRENT_TIMESTAMP)
					 ON CONFLICT(event_key, endpoint) DO UPDATE SET status = 'failed', http_status = excluded.http_status, updated_at = CURRENT_TIMESTAMP`
				)
				.bind(eventKey, sub.endpoint, res.status || null)
				.run();
		}
	}

	const nextAttempts = outbox.attempts + 1;
	if (failed === 0) {
		await db
			.prepare(
				`UPDATE push_notification_outbox
				 SET state = 'sent', attempts = ?, last_error = NULL, updated_at = CURRENT_TIMESTAMP
				 WHERE event_key = ?`
			)
			.bind(nextAttempts, eventKey)
			.run();
	} else {
		const delay = BACKOFF_SECONDS[Math.min(nextAttempts - 1, BACKOFF_SECONDS.length - 1)];
		await db
			.prepare(
				`UPDATE push_notification_outbox
				 SET state = 'failed', attempts = ?, last_error = ?, next_attempt = ?, updated_at = CURRENT_TIMESTAMP
				 WHERE event_key = ?`
			)
			.bind(nextAttempts, lastError, now + delay, eventKey)
			.run();
	}

	return { sent, expired, failed, skipped: false };
}
