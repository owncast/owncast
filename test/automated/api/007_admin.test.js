const request = require('supertest')('http://127.0.0.1:8080');
const { getAdminResponse } = require('./lib/admin');

describe.each(['logs', 'logs/warnings'])('GET /api/admin/%s', (endpoint) => {
	const path = '/api/admin/' + endpoint;

	test.each([
		['', 0, 50],
		['?limit=1', 0, 1],
		['?offset=1', 1, 50],
		['?offset=1&limit=2', 1, 2],
		['?limit=500', 0, 500],
		['?offset=500', 500, 50],
	])('returns a page for %s', async (query, offset, limit) => {
		const { body } = await getAdminResponse(endpoint + query);
		expect(body).toEqual({
			total: expect.any(Number),
			results: expect.any(Array),
		});
		const { total, results } = body;
		expect(Number.isInteger(total)).toBe(true);
		expect(total).toBeGreaterThanOrEqual(0);
		expect(total).toBeLessThanOrEqual(500);
		expect(results).toHaveLength(Math.min(limit, Math.max(total - offset, 0)));
		for (const entry of results) {
			expect(entry).toEqual({
				time: expect.any(String),
				message: expect.any(String),
				level: expect.any(String),
			});
			expect(Date.parse(entry.time)).not.toBeNaN();
			if (endpoint === 'logs/warnings') {
				expect(['warning', 'error', 'fatal', 'panic']).toContain(entry.level);
			}
		}
	});

	test.each([
		'offset=-1',
		'limit=-1',
		'limit=0',
		'limit=501',
		'offset=abc',
		'limit=1.5',
		'offset=9223372036854775808',
	])('rejects %s', async (query) => {
		await request.get(path + '?' + query).auth('admin', 'abc123').expect(400);
	});

	test('requires admin authentication', async () => {
		await request.get(path).expect(401);
	});

	test('allows preflight without authentication', async () => {
		await request.options(path).expect(204);
	});
});
