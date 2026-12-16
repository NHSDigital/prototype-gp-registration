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

  for (const [oldPath, newPath] of [
    ['patient-detail-sam-smith.html', 'patient-detail-chana-wofsheimer.html'],
    ['patient-detail-joe-johnson.html', 'patient-detail-parvati-srivastava.html'],
    ['patient-detail-maria-may.html', 'patient-detail-xia-zhang.html'],
    ['patient-record-matched-sam-smith.html', 'patient-record-matched-chana-wofsheimer.html'],
    ['patient-record-matched-joe-johnson.html?match=1', 'patient-record-matched-parvati-srivastava.html?match=1'],
    ['maria-nhs-number-allocated.html', 'xia-nhs-number-allocated.html']
  ]) {
    const response = await fetch(base + oldPath, { redirect: 'manual' });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), newPath);
  }

  let dashboard = await get('dashboard.html');
  assert.equal(dashboard.firstAcceptanceCount, 3);
  assert.equal(dashboard.queues.find((queue) => queue.id === 'unnumbered-registrations').count, 2);
  assert.ok(dashboard.queues.find((queue) => queue.id === 'awaiting-match').oldest);
  const initialQueues = dashboard.queues;
  assert.equal((await get('registrations-to-be-matched.html')).queue.name, 'Registrations to be matched');
  assert.equal((await get('queue/awaiting-match')).queue.name, 'Awaiting match');
  const xiaDetail = await get('patient-detail-xia-zhang.html');
  const xiaSearch = await get('find-patient.html?patient=xia');
  assert.deepEqual(xiaSearch.searchPatient, xiaDetail.xiaRegistration);
  assert.deepEqual(xiaSearch.searchPatient, {
    firstName: 'Xia',
    lastName: 'Zhang',
    gender: 'Female',
    dateOfBirthDay: '1',
    dateOfBirthMonth: '1',
    dateOfBirthYear: '1990',
    postcode: 'SW4 8RE'
  });
  assert.equal((await get('find-patient.html')).searchPatient, null);
  const chanaDetail = await get('patient-detail-chana-wofsheimer.html');
  const chanaSearch = await get('find-patient.html?patient=chana');
  assert.equal(chanaSearch.searchPatientId, 'chana');
  assert.deepEqual(chanaSearch.searchPatient, chanaDetail.chanaRegistration);
  assert.deepEqual(chanaSearch.searchPatient, {
    firstName: 'Chana',
    lastName: 'Wofsheimer',
    gender: 'Female',
    dateOfBirthDay: '1',
    dateOfBirthMonth: '2',
    dateOfBirthYear: '1990',
    dateOfBirth: '1 February 1990',
    postcode: 'CW10 6EP'
  });
  const chanaResult = await fetch(base + 'search-patient?patient=chana&firstName=Chana&lastName=Wofsheimer&gender=Female', { redirect: 'manual' });
  assert.match(chanaResult.headers.get('location'), /^potential-matches\.html\?/);
  assert.equal((await get('potential-matches.html?patient=chana')).isChana, true);
  const missingChanaMatch = await post('confirm-potential-match', 'patient=chana');
  assert.equal(missingChanaMatch.status, 400);
  assert.equal((await missingChanaMatch.json()).isChana, true);
  const chanaMatch = await post('confirm-potential-match', 'patient=chana&potential-match=1');
  assert.equal(chanaMatch.headers.get('location'), 'patient-record-matched-chana-wofsheimer.html?match=1');
  const chanaMatched = await get('patient-record-matched-chana-wofsheimer.html?match=1');
  assert.equal(chanaMatched.matchedPatient.dateOfBirth, '2 January 1990');
  assert.equal(chanaMatched.matchedPatient.nhsNumber, '');
  const secondChanaMatch = (await get('patient-record-matched-chana-wofsheimer.html?match=2')).matchedPatient;
  assert.equal(secondChanaMatch.name, 'Channa Wofsheimer');
  assert.equal(secondChanaMatch.dateOfBirth, '2 January 1990');
  const chanaQueueEntry = (await get('queue/awaiting-review')).patients.find((patient) => patient.id === 'sam');
  assert.equal(chanaQueueEntry.number, '');
  assert.equal(chanaQueueEntry.href, 'patient-record-matched-chana-wofsheimer.html?match=1');
  assert.equal((await fetch(base + 'check-chana-details.html')).status, 400);
  assert.equal((await post('allocate-chana-nhs-number', 'allocation-declaration=yes')).status, 400);
  session.rftSprint5State.matched = [];
  delete session.rftSprint5State.chanaSelectedMatch;
  assert.equal((await fetch(base + 'chana-nhs-number-allocated.html')).status, 400);
  assert.equal((await get('check-chana-details.html')).chanaRegistration.firstName, 'Chana');
  const missingChanaDeclaration = await post('allocate-chana-nhs-number', 'allocation-declaration=_unchecked');
  assert.equal(missingChanaDeclaration.status, 400);
  assert.equal((await missingChanaDeclaration.json()).allocationDeclarationError, true);
  const chanaAllocation = await post('allocate-chana-nhs-number', 'allocation-declaration=yes&allocation-declaration=_unchecked');
  assert.equal(chanaAllocation.headers.get('location'), 'chana-nhs-number-allocated.html');
  assert.equal((await get('chana-nhs-number-allocated.html')).allocatedNumber, '900 000 0017');
  assert.equal((await get('patient-detail-chana-wofsheimer.html')).chanaAllocatedNumber, '900 000 0017');
  const allocatedChana = (await get('queue/awaiting-review')).patients.find((patient) => patient.id === 'sam');
  assert.equal(allocatedChana.number, '900 000 0017');
  assert.equal(allocatedChana.href, 'patient-detail-chana-wofsheimer.html');
  assert.equal((await get('queue/awaiting-match')).patients.some((patient) => patient.id === 'sam'), false);
  assert.equal((await post('match-sam')).status, 400);
  assert.equal((await post('confirm-potential-match', 'patient=chana&potential-match=1')).status, 400);
  assert.equal((await post('allocate-chana-nhs-number', 'allocation-declaration=yes')).headers.get('location'), 'chana-nhs-number-allocated.html');
  delete session.rftSprint5State.chanaAllocatedNumber;
  const parvatiDetail = await get('patient-detail-parvati-srivastava.html');
  const parvatiSearch = await get('find-patient.html?patient=parvati');
  assert.equal(parvatiSearch.searchPatientId, 'parvati');
  assert.deepEqual(parvatiSearch.searchPatient, parvatiDetail.parvatiRegistration);
  assert.deepEqual(parvatiSearch.searchPatient, {
    firstName: 'Parvati',
    lastName: 'Srivastava',
    gender: 'Female',
    nhsNumber: '987654321',
    dateOfBirthDay: '1',
    dateOfBirthMonth: '1',
    dateOfBirthYear: '1990',
    postcode: 'E8 7UW'
  });
  const parvatiResult = await fetch(base + 'search-patient?patient=parvati&firstName=Parvati&lastName=Srivastava&gender=Female', { redirect: 'manual' });
  assert.match(parvatiResult.headers.get('location'), /^potential-matches\.html\?/);
  const xiaResult = await fetch(base + 'search-patient?patient=xia&firstName=Xia&lastName=Zhang&gender=Female', { redirect: 'manual' });
  assert.match(xiaResult.headers.get('location'), /^potential-match\.html\?/);
  assert.equal((await get('potential-match.html?patient=xia')).xiaMatch.name, 'Xia Zhang');
  assert.equal((await get('no-matching-patient-found.html?patient=maria')).patient.name, 'Xia Zhang');
  assert.equal((await post('match-xia')).headers.get('location'), 'patient-record-matched-xia-zhang.html');
  assert.equal((await get('patient-record-matched-xia-zhang.html')).matchedPatient.name, 'Xia Zhang');
  const xiaQueueEntry = (await get('queue/awaiting-review')).patients.find((patient) => patient.id === 'maria');
  assert.equal(xiaQueueEntry.href, 'patient-record-matched-xia-zhang.html');
  assert.equal(xiaQueueEntry.number, '900 000 0009');
  assert.equal((await get('queue/awaiting-match')).patients.find((patient) => patient.id === 'sam').matched, false);
  assert.equal((await get('queue/awaiting-allocation')).total, 0);
  session.rftSprint5State.matched = [];
  assert.deepEqual((await get('queue/awaiting-match')).patients.map((patient) => patient.href).sort(), [
    'patient-detail-chana-wofsheimer.html',
    'patient-detail-parvati-srivastava.html',
    'patient-detail-xia-zhang.html'
  ]);
  const joePage = await get('no-matching-patient-found?patient=joe');
  const samPage = await get('no-matching-patient-found.html?patient=sam');
  assert.equal(joePage.patient.email, 'parvati.srivastava@example.com');
  assert.equal(samPage.patient.email, 'chana.wofsheimer@example.com');
  assert.equal((await get('queue/outside-catchment')).total, 0);
  assert.deepEqual((await get('queue/awaiting-match?search=parvati')).patients.map((patient) => patient.name), ['Parvati Srivastava']);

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
  const parvatiReferralPage = await get('refer-to-nbo.html?patient=joe');
  assert.equal(parvatiReferralPage.patient.name, 'Parvati Srivastava');
  assert.equal(parvatiReferralPage.patient.number, '987654321');
  assert.equal((await fetch(base + 'nbo-referral-confirmation.html?patient=joe')).status, 400);
  const missingParvatiReason = await post('refer-to-nbo', 'patient=joe&nbo-referral-reason=++');
  assert.equal(missingParvatiReason.status, 400);
  assert.equal((await missingParvatiReason.json()).patient.name, 'Parvati Srivastava');
  assert.equal((await post('refer-to-nbo', 'patient=unknown&nbo-referral-reason=Test')).status, 400);
  const parvatiReferral = await post('refer-to-nbo', 'patient=joe&nbo-referral-reason=Check+name+spelling');
  assert.equal(parvatiReferral.headers.get('location'), 'nbo-referral-confirmation.html?patient=joe');
  const parvatiConfirmation = await get('nbo-referral-confirmation.html?patient=joe');
  assert.equal(parvatiConfirmation.patient.name, 'Parvati Srivastava');
  assert.equal(parvatiConfirmation.nboReferralReason, 'Check name spelling');
  assert.equal((await get('nbo-referral-confirmation.html')).nboReferralReason, 'Check patient details');
  assert.equal((await get('queue/under-review')).total, 1);
  assert.equal((await post('match-sam')).headers.get('location'), 'patient-record-matched-chana-wofsheimer.html');
  assert.equal((await get('queue/unnumbered-registrations')).total, 1);
  const missingMatch = await post('confirm-potential-match');
  assert.equal(missingMatch.status, 400);
  assert.equal((await missingMatch.json()).matchSelectionError, true);
  const firstMatch = await post('confirm-potential-match', 'potential-match=1');
  assert.equal(firstMatch.headers.get('location'), 'patient-record-matched-parvati-srivastava.html?match=1');
  await post('confirm-potential-match', 'potential-match=2');
  assert.equal((await get('patient-record-matched-parvati-srivastava.html?match=2')).matchedPatient.name, 'Parvathi Srivastava');
  const reviewed = await get('queue/awaiting-review');
  const joe = reviewed.patients.find((patient) => patient.id === 'joe');
  assert.equal(joe.number, '987654322');
  assert.match(joe.href, /match=2/);

  await fetch(base + 'search-patient?gender=Female', { redirect: 'manual' });
  assert.equal((await get('queue/awaiting-allocation')).total, 1);
  assert.equal((await post('allocate-maria-nhs-number', 'allocation-declaration=_unchecked')).status, 400);
  const allocation = await post('allocate-maria-nhs-number', 'allocation-declaration=yes&allocation-declaration=_unchecked');
  assert.equal(allocation.status, 302);
  assert.equal(allocation.headers.get('location'), 'xia-nhs-number-allocated.html');
  assert.equal((await get('xia-nhs-number-allocated.html')).view, 'mpr/rft-sprint-5/xia-nhs-number-allocated');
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
  const reasonPage = await get('under-review-reason.html?patient=joe');
  assert.equal(reasonPage.patient.id, 'joe');
  assert.equal((await get('queue/under-review')).total, 0);
  const joeUnderReview = await post('confirm-under-review.html', 'patient=joe&under-review-reason=Unable+to+contact+patient');
  assert.equal(joeUnderReview.status, 200);
  const confirmation = await joeUnderReview.json();
  assert.equal(confirmation.patient.name, 'Parvati Srivastava');
  assert.equal(confirmation.underReviewReason, 'Unable to contact patient');
  assert.deepEqual((await get('queue/under-review')).patients.map((patient) => patient.id), ['joe']);
  assert.equal((await post('confirm-under-review.html', 'patient=unknown')).status, 400);
});
