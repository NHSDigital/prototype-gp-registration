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
  const initialQueues = dashboard.queues;
  const joePage = await get('no-matching-patient-found?patient=joe');
  const samPage = await get('no-matching-patient-found.html?patient=sam');
  assert.equal(joePage.patient.email, 'joe.johnson@example.com');
  assert.equal(samPage.patient.email, 'sam.smith@example.com');
  assert.equal((await get('queue/outside-catchment')).total, 0);
  assert.deepEqual((await get('queue/awaiting-match?search=joe')).patients.map((patient) => patient.name), ['Joe Johnson']);

  const missingNote = await post('save-patient-note', 'patient=sam&patient-note=++');
  assert.equal(missingNote.status, 400);
  assert.equal((await missingNote.json()).noteError, true);
  assert.equal((await post('save-patient-note', 'patient=unknown&patient-note=Test')).status, 400);
  const savedSam = await post('save-patient-note', 'patient=sam&patient-note=Could+not+contact+the+patient');
  assert.equal(savedSam.headers.get('location'), 'no-matching-patient-found.html?patient=sam');
  assert.equal((await get('no-matching-patient-found.html?patient=sam')).noteSaved, true);
  await post('save-patient-note', 'patient=joe&patient-note=Will+try+again');
  assert.deepEqual(session.rftSprint5State.patientNotes.sam, ['Could not contact the patient']);
  assert.deepEqual(session.rftSprint5State.patientNotes.joe, ['Will try again']);
  assert.equal((await post('reset-patient-notes', 'patient=unknown')).status, 400);
  assert.equal((await post('reset-patient-notes', 'patient=joe')).status, 204);
  assert.equal(session.rftSprint5State.patientNotes.joe, undefined);
  assert.deepEqual(session.rftSprint5State.patientNotes.sam, ['Could not contact the patient']);
  assert.equal((await get('queue/under-review')).total, 0);
  assert.equal((await get('queue/awaiting-match')).total, 3);

  await post('confirm-under-review.html');
  assert.equal((await get('queue/under-review')).total, 1);
  assert.equal((await fetch(base + 'nbo-referral-confirmation.html')).status, 400);
  const missingReason = await post('refer-to-nbo', 'nbo-referral-reason=++');
  assert.equal(missingReason.status, 400);
  assert.equal((await missingReason.json()).nboReferralError, true);
  const referral = await post('refer-to-nbo', 'nbo-referral-reason=Check+patient+details');
  assert.equal(referral.status, 302);
  assert.equal(referral.headers.get('location'), 'nbo-referral-confirmation.html');
  assert.equal((await get('nbo-referral-confirmation.html')).nboReferralReason, 'Check patient details');
  assert.equal((await get('queue/under-review')).total, 1);
  await post('match-sam');
  assert.equal((await get('queue/unnumbered-registrations')).total, 1);
  const missingMatch = await post('confirm-potential-match');
  assert.equal(missingMatch.status, 400);
  assert.equal((await missingMatch.json()).matchSelectionError, true);
  const firstMatch = await post('confirm-potential-match', 'potential-match=1');
  assert.equal(firstMatch.headers.get('location'), 'patient-record-matched-joe-johnson.html?match=1');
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
  assert.equal(dashboard.firstAcceptanceCount, 3);
  assert.deepEqual(dashboard.queues, initialQueues);
  assert.equal((await get('queue/awaiting-review')).total, 3);
  assert.equal((await get('queue/awaiting-match')).total, 3);
  assert.equal((await get('queue/unnumbered-registrations')).total, 2);
  assert.deepEqual(session.rftSprint5State.patientNotes.sam, ['Could not contact the patient']);
  assert.equal(session.mariaAllocatedNumber, undefined);
  assert.equal(session.rftSprint5State.joeSelectedMatch, undefined);
  assert.equal((await post('approve/sam')).status, 302);
  assert.equal((await post('approve/joe', 'match=1')).status, 302);
  assert.deepEqual((await get('dashboard.html')).queues, initialQueues);
  assert.equal((await get('queue/awaiting-review')).total, 3);
});
