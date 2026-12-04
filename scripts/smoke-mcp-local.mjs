import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const site = 'http://127.0.0.1:5198';
const origin = 'http://127.0.0.1:5199';
const resource = origin + '/mcp';
const scope = 'submission:write';
const request = (url, options = {}) =>
	fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(12000), ...options });
const cookies = (response) => response.headers.getSetCookie().map((value) => value.split(';')[0]);

const unauthorized = await request(resource);
assert.equal(unauthorized.status, 401);
assert.match(unauthorized.headers.get('WWW-Authenticate') || '', /oauth-protected-resource/);
const deniedOrigin = await request(resource, { headers: { Origin: 'https://example.com' } });
assert.equal(deniedOrigin.status, 403);

const redirectUri = 'http://127.0.0.1:5197/callback';
const registration = await request(origin + '/register', {
	method: 'POST',
	headers: { 'Content-Type': 'application/json' },
	body: JSON.stringify({
		client_name: 'Local MCP smoke',
		redirect_uris: [redirectUri],
		token_endpoint_auth_method: 'none',
		grant_types: ['authorization_code'],
		response_types: ['code']
	})
});
assert.equal(registration.status, 201);
const { client_id } = await registration.json();
const verifier = randomBytes(32).toString('base64url');
const state = randomBytes(16).toString('base64url');
const authorize = new URL(origin + '/authorize');
authorize.search = new URLSearchParams({
	client_id,
	response_type: 'code',
	redirect_uri: redirectUri,
	resource,
	scope,
	state,
	code_challenge: createHash('sha256').update(verifier).digest('base64url'),
	code_challenge_method: 'S256'
}).toString();

const login = await request(site + '/auth/demo?as=user');
assert.equal(login.status, 303);
const sessionCookie = cookies(login).find((value) => value.startsWith('bansos_session='));
assert.ok(sessionCookie, 'demo mode must provide a session');
async function consent(decision) {
	const page = await request(authorize);
	assert.equal(page.status, 200);
	assert.equal(page.headers.get('referrer-policy'), 'same-origin');
	assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
	const binding = cookies(page);
	assert.ok(binding.length);
	const handle = (await page.text()).match(/name="handle" value="([^"]+)"/)?.[1];
	assert.ok(handle);
	const response = await request(authorize, {
		method: 'POST',
		headers: { Origin: origin, Cookie: [...binding, sessionCookie].join('; ') },
		body: new URLSearchParams({ handle, decision })
	});
	assert.equal(response.status, 303);
	const destination = new URL(response.headers.get('Location'));
	assert.equal(destination.searchParams.get('state'), state);
	return destination;
}
assert.equal((await consent('deny')).searchParams.get('error'), 'access_denied');
const code = (await consent('allow')).searchParams.get('code');
assert.ok(code, 'granted browser consent returns an auth code');
const tokenResponse = await request(origin + '/token', {
	method: 'POST',
	body: new URLSearchParams({
		client_id,
		grant_type: 'authorization_code',
		code,
		code_verifier: verifier,
		redirect_uri: redirectUri,
		resource
	})
});
assert.equal(tokenResponse.status, 200);
const { access_token } = await tokenResponse.json();
assert.ok(access_token);
const client = new Client({ name: 'Local MCP smoke', version: '1.0.0' });
await client.connect(
	new StreamableHTTPClientTransport(new URL(resource), {
		requestInit: { headers: { Authorization: `Bearer ${access_token}` } }
	})
);
let submissionId;
try {
	const { tools } = await client.listTools();
	assert.deepEqual(tools.map(({ name }) => name).sort(), [
		'submit_for_review',
		'validate_submission'
	]);
	const draft = {
		id: `mcp-smoke-${Date.now()}`,
		title: 'Simulasi MCP Lokal',
		provider: 'Simulasi',
		description: 'Usulan uji dari MCP pada database lokal.',
		benefits: ['Kredit uji'],
		tags: ['Test'],
		ctaLink: 'https://example.com/claim',
		source: 'https://example.com/info'
	};
	const validated = await client.callTool({ name: 'validate_submission', arguments: draft });
	assert.equal(validated.structuredContent?.valid, true);
	const invalid = await client.callTool({
		name: 'validate_submission',
		arguments: { ...draft, validityType: 'fixed' }
	});
	assert.equal(invalid.isError, true, 'fixed validity requires a date');
	assert.equal(invalid.structuredContent?.field, 'validityDate');
	const commaTag = await client.callTool({
		name: 'validate_submission',
		arguments: { ...draft, tags: ['AI, Test'] }
	});
	assert.equal(commaTag.isError, true, 'tag with comma is rejected');
	assert.equal(commaTag.structuredContent?.field, 'tags');
	const multilineBenefit = await client.callTool({
		name: 'validate_submission',
		arguments: { ...draft, benefits: ['Baris 1\nBaris 2'] }
	});
	assert.equal(multilineBenefit.isError, true, 'benefit with newline is rejected');
	assert.equal(multilineBenefit.structuredContent?.field, 'benefits');
	const [submitted, repeated] = await Promise.all([
		client.callTool({ name: 'submit_for_review', arguments: draft }),
		client.callTool({ name: 'submit_for_review', arguments: draft })
	]);
	assert.equal(submitted.structuredContent?.status, 'pending');
	submissionId = submitted.structuredContent?.submissionId;
	assert.ok(submissionId);
	assert.equal(repeated.structuredContent?.submissionId, submissionId);
	const conflict = await client.callTool({
		name: 'submit_for_review',
		arguments: { ...draft, title: 'Judul lain' }
	});
	assert.equal(conflict.structuredContent?.field, 'id', 'a changed payload cannot reuse a slug');
	const adminLogin = await request(site + '/auth/demo?as=admin');
	assert.equal(adminLogin.status, 303);
	const admin = await request(site + '/admin/', {
		headers: { Cookie: cookies(adminLogin).join('; ') }
	});
	assert.equal(admin.status, 200);
	assert.ok(
		(await admin.text()).includes(draft.id),
		'MCP submission appears in the web admin queue'
	);
	const publicListing = await request(`${site}/list/${draft.id}/`);
	assert.equal(publicListing.status, 404, 'pending MCP submission stays out of the public catalog');
	console.log(
		'PASS: discovery, consent/denial, MCP validation, pending submission, replay, and admin queue.'
	);
} finally {
	try {
		if (submissionId) {
			const withdraw = await request(site + '/dashboard/?/withdraw', {
				method: 'POST',
				headers: { Origin: site, Cookie: sessionCookie, Accept: 'text/html' },
				body: new URLSearchParams({ id: String(submissionId) })
			});
			assert.equal(withdraw.status, 303, 'withdraw the local fixture');
		}
	} finally {
		await client.close();
	}
}
