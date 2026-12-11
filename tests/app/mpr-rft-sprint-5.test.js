const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const routes = require('../../app/views/mpr/routes');

test('queues and totals follow the registration journeys', async (t) => {
  const app = express();
  const session = {};
  app.use(express.urlencoded({ extended: false }));
  app.use((req, res, next) => {
    req.session = session;
    res.render = (view, data) => res.json({ view, ...data });
    next();
  });
  app.use('/mpr', routes);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/mpr/rft-sprint-5/`;

  async function get(path) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200);
    return response.json();
  }
  async function post(path, body = '') {
    return fetch(base + path, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
      redirect: 'manual'
    });
  }

  let dashboard = await get('dashboard.html');
  assert.equal(dashboard.firstAcceptanceCount, 3);
  assert.equal(dashboard.queues.find((queue) => queue.id === 'unnumbered-registrations').count, 2);
  assert.ok(dashboard.queues.find((queue) => queue.id === 'awaiting-match').oldest);
  assert.equal((await get('queue/outside-catchment')).total, 0);
  assert.deepEqual((await get('queue/awaiting-match?search=joe')).patients.map((patient) => patient.name), ['Joe Johnson']);

  await post('confirm-under-review.html');
  assert.equal((await get('queue/under-review')).total, 1);
  await post('match-sam');
  assert.equal((await get('queue/unnumbered-registrations')).total, 1);
  await post('confirm-potential-match', 'potential-match=2');
  const reviewed = await get('queue/awaiting-review');
  const joe = reviewed.patients.find((patient) => patient.id === 'joe');
  assert.equal(joe.number, '987654322');
  assert.match(joe.href, /match=2/);

  await fetch(base + 'search-patient?gender=Female', { redirect: 'manual' });
  assert.equal((await get('queue/awaiting-allocation')).total, 1);
  assert.equal((await post('allocate-maria-nhs-number', 'allocation-declaration=_unchecked')).status, 400);
  assert.equal((await post('allocate-maria-nhs-number', 'allocation-declaration=yes&allocation-declaration=_unchecked')).status, 302);
  assert.equal((await get('queue/awaiting-match')).total, 0);
  assert.equal((await get('queue/unnumbered-registrations')).total, 0);

  assert.equal((await post('approve/maria')).status, 302);
  dashboard = await get('dashboard.html');
  assert.equal(dashboard.firstAcceptanceCount, 2);
  assert.equal((await get('queue/awaiting-review')).total, 1);
});
