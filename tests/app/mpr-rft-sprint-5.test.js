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

test('Sprint 6 removes patient search while preserving both match journeys', async (t) => {
  const app = express();
  app.use((req, res, next) => {
    req.session = {};
    res.render = (view, data) => res.json({ view, ...data });
    next();
  });
  app.use('/mpr', routes);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/mpr/`;

  for (const path of ['find-patient', 'find-patient.html?patient=chana', 'search-patient?patient=parvati']) {
    assert.equal((await fetch(base + 'rft-sprint-6/' + path)).status, 404, path);
  }
  for (const [patient, isChana] of [['chana', true], ['parvati', false]]) {
    const response = await fetch(base + `rft-sprint-6/potential-matches.html?patient=${patient}`);
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.view, 'mpr/rft-sprint-6/potential-matches');
    assert.equal(result.isChana, isChana);
  }
  const previousSprint = await fetch(base + 'rft-sprint-5/find-patient.html?patient=parvati');
  assert.equal(previousSprint.status, 200);
  assert.equal((await previousSprint.json()).searchPatientId, 'parvati');
});

test('Sprint 6 approval identifies a number allocated for Chana only', async (t) => {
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
  const base = `http://127.0.0.1:${server.address().port}/mpr/rft-sprint-6/`;
  const post = (path, body = '') => fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
    redirect: 'manual'
  });

  assert.equal((await post('approve/sam')).status, 302);
  assert.equal((await (await fetch(base + 'confirm-approved.html')).json()).nhsNumberAllocated, false);

  session.rftSprint5State.approved = [];
  const allocated = await post('allocate-chana-nhs-number', 'allocation-declaration=yes');
  assert.equal(allocated.headers.get('location'), 'confirm-approved.html');
  const allocatedApproval = await (await fetch(base + 'confirm-approved.html')).json();
  assert.equal(allocatedApproval.allocatedNumber, '900 000 0017');
  const allocation = await (await fetch(base + 'chana-nhs-number-allocated.html')).json();
  assert.equal(allocation.view, 'mpr/rft-sprint-6/chana-nhs-number-allocated');
  assert.equal(allocation.allocatedNumber, '900 000 0017');
  assert.equal((await post('approve/sam')).status, 302);
  assert.equal((await (await fetch(base + 'confirm-approved.html')).json()).nhsNumberAllocated, true);

  assert.equal((await post('approve/joe', 'match=1')).status, 302);
  const parvati = await (await fetch(base + 'confirm-approved-joe?match=1')).json();
  assert.equal(parvati.matchedPatient.name, 'Parvathi Srivastava');
  assert.equal(parvati.nhsNumberAllocated, undefined);
});

test('Sprint 6 Parvati matches use the correct patient record details', async (t) => {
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
  const base = `http://127.0.0.1:${server.address().port}/mpr/rft-sprint-6/`;
  const registration = await (await fetch(base + 'patient-detail-parvati-srivastava.html')).json();
  assert.equal(registration.parvatiRegistration.nhsNumber, undefined);
  const queue = await (await fetch(base + 'queue/awaiting-match')).json();
  assert.equal(queue.patients.find((patient) => patient.id === 'joe').number, '');
  const page = await (await fetch(base + 'potential-matches.html?patient=parvati')).json();
  // Match 1 differs only by first name spelling; match 2 is an older Parvati at the same address
  assert.deepEqual(page.parvatiMatches['1'], {
    name: 'Parvathi Srivastava', nhsNumber: '900 000 0068', dateOfBirth: '1 January 1990',
    gender: 'Female', address: '27 Maple Road', postcode: 'E8 7UW'
  });
  assert.deepEqual(page.parvatiMatches['2'], {
    name: 'Parvati Srivastava', nhsNumber: '900 000 0076', dateOfBirth: '1 January 1980',
    gender: 'Female', address: '27 Maple Road', postcode: 'E8 7UW'
  });
  for (const match of ['1', '2']) {
    const record = await (await fetch(base + `patient-record-matched-parvati-srivastava.html?match=${match}`)).json();
    assert.deepEqual(record.matchedPatient, page.parvatiMatches[match]);
  }
});

test('Sprint 6 Chana matches retain their patient record numbers', async (t) => {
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
  const base = `http://127.0.0.1:${server.address().port}/mpr/rft-sprint-6/`;
  const page = await (await fetch(base + 'potential-matches.html?patient=chana')).json();
  for (const [match, number] of [['1', '900 000 0033'], ['2', '900 000 0041']]) {
    assert.equal(page.chanaMatches[match].address, '12 Willow Close');
    assert.equal(page.chanaMatches[match].nhsNumber, number);
    await fetch(base + 'confirm-potential-match', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: `patient=chana&potential-match=${match}`,
      redirect: 'manual'
    });
    const record = await (await fetch(base + `patient-record-matched-chana-wofsheimer.html?match=${match}`)).json();
    assert.equal(record.matchedPatient.nhsNumber, number);
    const queue = await (await fetch(base + 'queue/awaiting-review')).json();
    assert.equal(queue.patients.find((patient) => patient.id === 'sam').number, number);
  }
});

test('Sprint 6 allocates and approves Parvati without affecting matching or Sprint 5', async (t) => {
  const app = express();
  const session = {};
  app.use(express.urlencoded({ extended: false }));
  app.use((req, res, next) => {
    req.session = session;
    res.render = (view, data) => res.json({ view, ...res.locals, ...data });
    next();
  });
  app.use('/mpr', routes);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const root = `http://127.0.0.1:${server.address().port}/mpr/`;
  const base = root + 'rft-sprint-6/';
  const get = (path) => fetch(base + path, { redirect: 'manual' });
  const post = (path, body = '') => fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
    redirect: 'manual'
  });

  for (const id of ['sam', 'joe']) {
    const page = await (await get(`no-matching-patient-found.html?patient=${id}`)).json();
    assert.equal(page[id === 'sam' ? 'canAllocateChana' : 'canAllocateParvati'], true);
  }
  assert.equal((await get('parvati-nhs-number-allocated.html')).status, 400);
  const check = await (await get('check-parvati-details.html')).json();
  assert.equal(check.parvatiRegistration.firstName, 'Parvati');
  assert.equal(check.isParvati, true);
  const missingDeclaration = await post('allocate-parvati-nhs-number', 'allocation-declaration=_unchecked');
  assert.equal(missingDeclaration.status, 400);
  assert.equal((await missingDeclaration.json()).allocationDeclarationError, true);
  assert.equal(session.rftSprint5State.parvatiAllocatedNumber, undefined);

  const allocation = await post('allocate-parvati-nhs-number', 'allocation-declaration=yes&allocation-declaration=_unchecked');
  // Allocating the NHS number also approves the registration and goes straight to the Approved page
  assert.equal(allocation.headers.get('location'), 'confirm-approved-parvati');
  const approved = await (await get('confirm-approved-parvati')).json();
  assert.equal(approved.matchedPatient.name, 'Parvati Srivastava');
  assert.equal(approved.nhsNumberAllocated, true);
  assert.equal(approved.allocatedNumber, '900 000 0025');
  assert.ok(session.rftSprint5State.approved.includes('joe'));
  assert.equal((await (await get('patient-detail-parvati-srivastava.html')).json()).parvatiAllocatedNumber, approved.allocatedNumber);
  const confirmation = await (await get('parvati-nhs-number-allocated.html')).json();
  assert.equal(confirmation.allocatedNumber, approved.allocatedNumber);
  assert.equal((await (await get('refer-to-nbo.html?patient=joe')).json()).patient.number, approved.allocatedNumber);
  assert.equal((await (await get('no-matching-patient-found.html?patient=joe')).json()).canAllocateParvati, false);
  assert.equal((await post('confirm-potential-match', 'potential-match=1')).status, 400);
  assert.equal((await post('approve/joe', 'match=1')).status, 400);
  assert.equal((await post('allocate-parvati-nhs-number', 'allocation-declaration=yes')).headers.get('location'), 'parvati-nhs-number-allocated.html');

  const sprint5 = await (await fetch(root + 'rft-sprint-5/patient-detail-parvati-srivastava.html')).json();
  assert.equal(sprint5.parvatiAllocatedNumber, undefined);
  const sprint5Approval = await fetch(root + 'rft-sprint-5/approve/joe', { method: 'POST', redirect: 'manual' });
  assert.equal(sprint5Approval.status, 400);

  await get('dashboard.html');
  assert.equal(session.rftSprint5State.parvatiAllocatedNumber, undefined);
  assert.equal((await post('confirm-potential-match', 'potential-match=1')).status, 302);
  assert.equal((await get('check-parvati-details.html')).status, 400);
  assert.equal((await post('allocate-parvati-nhs-number', 'allocation-declaration=yes')).status, 400);
  assert.equal((await post('approve/joe', 'match=1')).headers.get('location'), '../confirm-approved-joe?match=1');
  const matchedApproval = await (await get('confirm-approved-joe?match=1')).json();
  assert.equal(matchedApproval.nhsNumberAllocated, undefined);
});
