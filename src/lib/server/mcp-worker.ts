import {
	AuthorizationError,
	authorizationErrorRedirect,
	type AuthRequest,
	type OAuthHelpers,
	OAuthProvider
} from '@cloudflare/workers-oauth-provider';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import type { DiscordConfig } from './discord';
import type { DynamicDb } from './dynamic-db';
import { createContributionMcp } from './mcp-tools';
import { upsertUser, userFromSession } from './session';

interface Env extends DiscordConfig {
	DB: DynamicDb;
	MCP_ORIGIN: string;
	SITE_ORIGIN: string;
	MCP_LOCAL_DEMO?: string;
	MCP_GITHUB_CLIENT_ID?: string;
	MCP_GITHUB_CLIENT_SECRET?: string;
	OWNER_GITHUB_ID?: string;
	OAUTH_PROVIDER: OAuthHelpers;
}

const scope = 'submission:write';
const callbackPath = '/github/callback';
const limits = 32 * 1024;

function escapeHtml(value: string) {
	return value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}

function html(content: string, headers = new Headers(), status = 200) {
	headers.set('Content-Type', 'text/html; charset=utf-8');
	headers.set('Cache-Control', 'no-store');
	headers.set('Referrer-Policy', 'same-origin');
	headers.set('X-Content-Type-Options', 'nosniff');
	headers.set('X-Frame-Options', 'DENY');
	headers.set(
		'Content-Security-Policy',
		"default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
	);
	return new Response(
		`<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Sambungkan MCP bansos.dev</title><main>${content}</main></html>`,
		{ headers, status }
	);
}

async function finishLogin(env: Env, request: AuthRequest, headers: Headers, githubId: number) {
	const user = await env.DB.prepare('SELECT banned_at FROM users WHERE github_id = ?')
		.bind(githubId)
		.first<{ banned_at: string | null }>();
	if (!user || user.banned_at)
		return html('<p>Akun ini tidak dapat mengirim usulan.</p>', headers, 403);
	const { redirectTo } = await env.OAUTH_PROVIDER.completeAuthorization({
		request,
		userId: String(githubId),
		metadata: {},
		scope: [scope],
		props: { githubId }
	});
	headers.set('Location', redirectTo);
	return new Response(null, { headers, status: 303 });
}

async function authorize(request: Request, env: Env) {
	const oauth = env.OAUTH_PROVIDER;
	const localDemo =
		env.MCP_LOCAL_DEMO === '1' &&
		env.MCP_ORIGIN === 'http://127.0.0.1:5199' &&
		env.SITE_ORIGIN === 'http://127.0.0.1:5198';
	if (request.method === 'GET') {
		const auth = await oauth.parseAuthRequest(request);
		if (
			auth.responseType !== 'code' ||
			!auth.codeChallenge ||
			auth.codeChallengeMethod !== 'S256' ||
			auth.scope.some((permission) => permission !== scope)
		)
			return html('<p>Klien harus mendukung OAuth 2.1 dengan PKCE S256.</p>', undefined, 400);
		const details = await oauth.describeConsent(auth);
		const { handle, headers } = await oauth.beginConsent(auth);
		const client = escapeHtml(details.clientDomain || details.clientName);
		const destination = escapeHtml(details.redirectHost);
		return html(
			`
			<h1>Sambungkan AI agent ke bansos.dev</h1>
			<p><strong>${client}</strong> dapat memeriksa dan mengirim usulan atas nama akun GitHub Anda. Admin meninjau sebelum menerbitkannya.</p>
			<p>Akses dikembalikan ke <strong>${destination}</strong>.</p>
			${details.redirectIsLoopback ? '<p>Lanjutkan jika Anda mengenali aplikasi lokal yang memulai koneksi ini.</p>' : ''}
			<form method="post">
				<input type="hidden" name="handle" value="${escapeHtml(handle)}">
				<button name="decision" value="allow">${localDemo ? 'Izinkan akun demo' : 'Lanjutkan dengan GitHub'}</button>
				<button name="decision" value="deny">Batal</button>
			</form>
			<p><a href="https://github.com/signup" target="_blank" rel="noopener noreferrer">Buat akun GitHub</a></p>
		`,
			headers
		);
	}
	if (request.method !== 'POST') return new Response(null, { status: 405 });
	if (request.headers.get('origin') !== env.MCP_ORIGIN) return new Response(null, { status: 403 });
	const form = await request.formData();
	const handle = String(form.get('handle') || '');
	if (form.get('decision') !== 'allow') {
		const { headers } = await oauth.denyConsent(request, handle);
		return new Response(null, { headers, status: 303 });
	}
	const approved = await oauth.approveConsent(request, handle, { scope: [scope] });
	if (localDemo) {
		const cookie = request.headers
			.get('cookie')
			?.match(/(?:^|;\s*)bansos_session=([a-f0-9]{64})(?:;|$)/);
		const user = await userFromSession(env.DB, { get: () => cookie?.[1] });
		if (!user)
			return html(
				'<p><a href="http://127.0.0.1:5198/auth/demo?as=user" target="_blank" rel="noopener">Masuk ke demo bansos.dev</a>, lalu mulai ulang koneksi MCP.</p>',
				approved.headers,
				401
			);
		return finishLogin(env, approved.request, approved.headers, user.github_id);
	}
	if (!env.MCP_GITHUB_CLIENT_ID || !env.MCP_GITHUB_CLIENT_SECRET)
		return html('<p>Login GitHub untuk MCP belum dikonfigurasi.</p>', approved.headers, 503);
	const verifier = crypto.randomUUID() + crypto.randomUUID();
	const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
	const challenge = btoa(String.fromCharCode(...new Uint8Array(hash)))
		.replaceAll('+', '-')
		.replaceAll('/', '_')
		.replaceAll('=', '');
	const { state, headers } = await oauth.beginUpstream(approved.request, {
		data: { verifier },
		headers: approved.headers
	});
	const github = new URL('https://github.com/login/oauth/authorize');
	github.search = new URLSearchParams({
		client_id: env.MCP_GITHUB_CLIENT_ID,
		redirect_uri: env.MCP_ORIGIN + callbackPath,
		scope: 'read:user',
		state,
		code_challenge: challenge,
		code_challenge_method: 'S256'
	}).toString();
	headers.set('Location', github.href);
	return new Response(null, { headers, status: 303 });
}

async function githubCallback(request: Request, env: Env) {
	const {
		request: auth,
		data,
		headers
	} = await env.OAUTH_PROVIDER.finishUpstream<{ verifier: string }>(request);
	const params = new URL(request.url).searchParams;
	const upstreamError = params.get('error');
	if (upstreamError) {
		headers.set(
			'Location',
			authorizationErrorRedirect(
				auth,
				upstreamError === 'access_denied' ? 'access_denied' : 'server_error'
			)
		);
		return new Response(null, { headers, status: 302 });
	}
	const code = params.get('code');
	if (!code || !env.MCP_GITHUB_CLIENT_ID || !env.MCP_GITHUB_CLIENT_SECRET)
		return html('<p>Login GitHub belum selesai. Mulai ulang koneksi MCP.</p>', headers, 400);
	const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
		method: 'POST',
		redirect: 'manual',
		signal: AbortSignal.timeout(10_000),
		headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
		body: JSON.stringify({
			client_id: env.MCP_GITHUB_CLIENT_ID,
			client_secret: env.MCP_GITHUB_CLIENT_SECRET,
			redirect_uri: env.MCP_ORIGIN + callbackPath,
			code,
			code_verifier: data.verifier
		})
	});
	if (!tokenResponse.ok) return html('<p>Login GitHub gagal.</p>', headers, 502);
	const token = (await tokenResponse.json()) as { access_token?: string };
	if (!token.access_token) return html('<p>Login GitHub gagal.</p>', headers, 401);
	const profileResponse = await fetch('https://api.github.com/user', {
		redirect: 'manual',
		signal: AbortSignal.timeout(10_000),
		headers: {
			Authorization: `Bearer ${token.access_token}`,
			Accept: 'application/vnd.github+json',
			'User-Agent': 'bansos.dev MCP'
		}
	});
	if (!profileResponse.ok) return html('<p>Profil GitHub tidak dapat dibaca.</p>', headers, 502);
	const profile = (await profileResponse.json()) as Parameters<typeof upsertUser>[1];
	if (
		!Number.isSafeInteger(profile.id) ||
		profile.id <= 0 ||
		typeof profile.login !== 'string' ||
		!profile.login
	)
		return html('<p>Profil GitHub tidak valid.</p>', headers, 502);
	await upsertUser(env.DB, profile, env.OWNER_GITHUB_ID);
	return finishLogin(env, auth, headers, profile.id);
}

export default {
	async fetch(request: Request, env: Env, ctx: Parameters<OAuthProvider<Env>['fetch']>[2]) {
		const url = new URL(request.url);
		if (url.origin !== env.MCP_ORIGIN) return new Response(null, { status: 404 });
		if (request.method === 'POST' && Number(request.headers.get('content-length')) > limits)
			return new Response(null, { status: 413 });
		if (url.pathname === '/mcp') {
			const origin = request.headers.get('origin');
			if (origin && origin !== env.MCP_ORIGIN) return new Response(null, { status: 403 });
		}
		const provider = new OAuthProvider<Env>({
			apiRoute: '/mcp',
			authorizeEndpoint: '/authorize',
			tokenEndpoint: '/token',
			clientRegistrationEndpoint: '/register',
			scopesSupported: [scope],
			requiredScopes: [scope],
			resourceMetadata: {
				resource: env.MCP_ORIGIN + '/mcp',
				authorization_servers: [env.MCP_ORIGIN]
			},
			accessTokenTTL: 3600,
			refreshTokenTTL: 7 * 86400,
			clientIdMetadataDocumentEnabled: true,
			apiHandler: {
				async fetch(request: Request, env: Env, context: unknown) {
					if (new URL(request.url).pathname !== '/mcp') return new Response(null, { status: 404 });
					const identity = context as {
						props?: { githubId?: number };
						auth?: { scope?: string[] };
					};
					if (!identity.auth?.scope?.includes(scope)) {
						return new Response(null, {
							status: 403,
							headers: { 'WWW-Authenticate': `Bearer error="insufficient_scope", scope="${scope}"` }
						});
					}
					const actorId = identity.props?.githubId;
					if (actorId === undefined || !Number.isSafeInteger(actorId) || actorId <= 0)
						return new Response(null, { status: 403 });
					const user = await env.DB.prepare('SELECT banned_at FROM users WHERE github_id = ?')
						.bind(actorId)
						.first<{ banned_at: string | null }>();
					if (!user || user.banned_at) return new Response(null, { status: 403 });
					const server = createContributionMcp(env.DB, actorId, env.SITE_ORIGIN, env);
					const transport = new WebStandardStreamableHTTPServerTransport({
						enableJsonResponse: true,
						maxRequestBodySize: limits
					});
					await server.connect(transport);
					return transport.handleRequest(request);
				}
			},
			defaultHandler: {
				async fetch(request: Request, env: Env) {
					const path = new URL(request.url).pathname;
					try {
						if (path === '/authorize') return await authorize(request, env);
						if (path === callbackPath && request.method === 'GET')
							return await githubCallback(request, env);
						return new Response(null, { status: 404 });
					} catch (error) {
						if (error instanceof AuthorizationError)
							return html(
								'<p>Sesi otorisasi tidak valid atau sudah kedaluwarsa. Mulai ulang koneksi MCP.</p>',
								undefined,
								400
							);
						return html('<p>Otorisasi MCP gagal. Coba lagi nanti.</p>', undefined, 502);
					}
				}
			}
		});
		return provider.fetch(request, env, ctx);
	}
};
