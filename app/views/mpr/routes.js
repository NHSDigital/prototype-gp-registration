const express = require('express');
const router = express.Router();

// Post-review version for research in January 2027 (self-contained)
router.use('/research-01-27', require('./research-01-27/routes'));

router.use((req, res, next) => {
  if (!req.url.startsWith('/rft-sprint-6/')) return next();

  const sprint6Url = new URL(req.url, 'http://localhost');
  const removedSearchPages = new Set([
    '/rft-sprint-6/find-patient',
    '/rft-sprint-6/find-patient.html',
    '/rft-sprint-6/search-patient'
  ]);
  if (removedSearchPages.has(sprint6Url.pathname.toLowerCase().replace(/\/$/, ''))) {
    return res.status(404).send('Page not found.');
  }
  const removedXiaPages = new Set([
    '/rft-sprint-6/patient-detail-xia-zhang',
    '/rft-sprint-6/patient-detail-xia-zhang.html',
    '/rft-sprint-6/patient-detail-nhs-number-allocated.html',
    '/rft-sprint-6/patient-record-matched-xia-zhang.html',
    '/rft-sprint-6/xia-nhs-number-allocated.html',
    '/rft-sprint-6/no-matches.html',
    '/rft-sprint-6/check-patient-details.html',
    '/rft-sprint-6/potential-match',
    '/rft-sprint-6/potential-match.html',
    '/rft-sprint-6/allocate-maria-nhs-number',
    '/rft-sprint-6/confirm-approved-maria'
  ]);
  if (
    /xia|maria/i.test(sprint6Url.pathname) ||
    removedXiaPages.has(sprint6Url.pathname)
    || ['xia', 'maria'].includes(sprint6Url.searchParams.get('patient'))
  ) {
    return res.status(404).send('Page not found.');
  }

  req.isRftSprint6 = true;
  req.url = req.url.replace('/rft-sprint-6/', '/rft-sprint-5/');
  const render = res.render.bind(res);
  res.render = (view, options, callback) => render(
    typeof view === 'string' ? view.replace('mpr/rft-sprint-5/', 'mpr/rft-sprint-6/') : view,
    options,
    callback
  );
  next();
});

router.use('/:sprint', (req, res, next) => {
  const sprint = req.isRftSprint6 ? 'rft-sprint-6' : req.params.sprint;
  res.locals.basePath = `/mpr/${sprint}`;
  res.locals.sprint = sprint;
  if (req.params.sprint === 'rft-sprint-5') {
    res.locals.mariaAllocatedNumber = req.session.mariaAllocatedNumber;
    if (!req.session.rftSprint5State) {
      req.session.rftSprint5State = { startedAt: new Date().toISOString().slice(0, 10), matched: [], approved: [], underReview: [] };
    }
    const state = req.session.rftSprint5State;
    res.locals.canAllocateChana = !state.chanaAllocatedNumber && !state.matched.includes('sam') && !state.approved.includes('sam');
    res.locals.canAllocateParvati = !state.parvatiAllocatedNumber && !state.matched.includes('joe') && !state.approved.includes('joe');
    res.locals.patientNotes = req.session.rftSprint5State.patientNotes || {};
    res.locals.patientContacts = { sam: getNotePatient('sam'), joe: getNotePatient('joe') };
  }
  next();
});

const renamedPatientPages = {
  '/rft-sprint-5/patient-detail-sam-smith.html': 'patient-detail-chana-wofsheimer.html',
  '/rft-sprint-5/patient-detail-joe-johnson.html': 'patient-detail-parvati-srivastava.html',
  '/rft-sprint-5/patient-detail-maria-may.html': 'patient-detail-xia-zhang.html',
  '/rft-sprint-5/patient-record-matched-sam-smith.html': 'patient-record-matched-chana-wofsheimer.html',
  '/rft-sprint-5/patient-record-matched-joe-johnson.html': 'patient-record-matched-parvati-srivastava.html',
  '/rft-sprint-5/maria-nhs-number-allocated.html': 'xia-nhs-number-allocated.html'
};

router.get(Object.keys(renamedPatientPages), (req, res) => {
  const queryIndex = req.originalUrl.indexOf('?');
  const query = queryIndex === -1 ? '' : req.originalUrl.slice(queryIndex);
  return res.redirect(renamedPatientPages[req.path.toLowerCase().replace(/\/$/, '')] + query);
});

const potentialMatches = {
  '1': { name: 'Parvati Srivastava', nhsNumber: '987654321', postcode: 'E8 7UW' },
  '2': { name: 'Parvathi Srivastava', nhsNumber: '987654322', postcode: 'ZZ99 4CZ' }
};

// Match 1 differs only by first name spelling; match 2 is an older Parvati in the same household
const sprint6ParvatiMatches = {
  '1': { name: 'Parvathi Srivastava', nhsNumber: '900 000 0068', dateOfBirth: '1 January 1990', gender: 'Female', address: '27 Maple Road', postcode: 'E8 7UW' },
  '2': { name: 'Parvati Srivastava', nhsNumber: '900 000 0076', dateOfBirth: '1 January 1980', gender: 'Female', address: '27 Maple Road', postcode: 'E8 7UW' }
};

const chanaRegistration = {
  firstName: 'Chana',
  lastName: 'Wofsheimer',
  gender: 'Female',
  dateOfBirthDay: '1',
  dateOfBirthMonth: '2',
  dateOfBirthYear: '1990',
  dateOfBirth: '1 February 1990',
  postcode: 'CW10 6EP'
};

const chanaMatches = {
  '1': { name: 'Chana Wofsheimer', dateOfBirth: '2 January 1990', nhsNumber: '', postcode: 'CW10 6EP' },
  '2': { name: 'Channa Wofsheimer', dateOfBirth: '2 January 1990', nhsNumber: '', postcode: 'CW10 6EP' }
};

const sprint6ChanaMatches = {
  '1': { ...chanaMatches['1'], dateOfBirth: chanaRegistration.dateOfBirth, gender: 'Female', nhsNumber: '900 000 0033', address: '12 Willow Close' },
  '2': { ...chanaMatches['2'], dateOfBirth: chanaRegistration.dateOfBirth, gender: 'Female', nhsNumber: '900 000 0041', address: '12 Willow Close' }
};

const sprint6ParvatiRegistration = {
  firstName: 'Parvati',
  lastName: 'Srivastava',
  gender: 'Female',
  dateOfBirthDay: '1',
  dateOfBirthMonth: '1',
  dateOfBirthYear: '1990',
  postcode: 'E8 7UW'
};

const sprint6ParvatiDetails = { ...sprint6ParvatiRegistration, dateOfBirth: '1 January 1990' };

const parvatiRegistration = { ...sprint6ParvatiRegistration, nhsNumber: '987654321' };

const xiaRegistration = {
  firstName: 'Xia',
  lastName: 'Zhang',
  gender: 'Female',
  dateOfBirthDay: '1',
  dateOfBirthMonth: '1',
  dateOfBirthYear: '1990',
  postcode: 'SW4 8RE'
};

const xiaMatch = {
  name: `${xiaRegistration.firstName} ${xiaRegistration.lastName}`,
  nhsNumber: '900 000 0009',
  postcode: xiaRegistration.postcode
};

const registrationQueues = [
  { id: 'awaiting-review', name: 'Awaiting review', description: 'Registrations awaiting a decision that are not currently under review.' },
  { id: 'outside-catchment', name: 'Outside catchment', description: 'Registrations with an address outside the practice catchment area.' },
  { id: 'under-review', name: 'Under review', description: 'Registrations placed under review while further information is needed.' },
  { id: 'awaiting-match', name: 'Awaiting match', description: 'Registrations that have not yet been matched to a patient record.' },
  { id: 'awaiting-allocation', name: 'Awaiting allocation', description: 'Registrations confirmed as needing a new NHS number.' },
  { id: 'unnumbered-registrations', name: 'Unnumbered registrations', description: 'Registrations with no NHS number recorded; the patient may already have one.' }
];

function getRegistrations(req) {
  const state = req.session.rftSprint5State;
  const examples = [
    { id: 'sam', name: `${chanaRegistration.firstName} ${chanaRegistration.lastName}`, dateOfBirth: chanaRegistration.dateOfBirth, postcode: chanaRegistration.postcode, daysAgo: 0, sprint6Submitted: '2026-11-13', number: '', href: 'patient-detail-chana-wofsheimer.html' },
    { id: 'joe', name: `${parvatiRegistration.firstName} ${parvatiRegistration.lastName}`, dateOfBirth: '1 January 1990', postcode: parvatiRegistration.postcode, daysAgo: 1, sprint6Submitted: '2026-11-12', number: req.isRftSprint6 ? '' : parvatiRegistration.nhsNumber, href: 'patient-detail-parvati-srivastava.html' },
    { id: 'maria', name: `${xiaRegistration.firstName} ${xiaRegistration.lastName}`, postcode: xiaRegistration.postcode, daysAgo: 2, number: '', href: 'patient-detail-xia-zhang.html' }
  ];
  return examples.filter((patient) => !(req.isRftSprint6 && patient.id === 'maria')).map((patient) => {
    const submitted = new Date(`${state.startedAt}T00:00:00Z`);
    submitted.setUTCDate(submitted.getUTCDate() - patient.daysAgo);
    if (req.isRftSprint6 && patient.sprint6Submitted) submitted.setTime(Date.parse(`${patient.sprint6Submitted}T00:00:00Z`));
    const matched = state.matched.includes(patient.id) || (patient.id === 'sam' && !!state.chanaAllocatedNumber) || (req.isRftSprint6 && patient.id === 'joe' && !!state.parvatiAllocatedNumber) || (patient.id === 'maria' && !!req.session.mariaAllocatedNumber);
    const number = patient.id === 'sam' && state.chanaAllocatedNumber
      ? state.chanaAllocatedNumber
      : req.isRftSprint6 && patient.id === 'joe' && state.parvatiAllocatedNumber
      ? state.parvatiAllocatedNumber
      : patient.id === 'maria' && state.matched.includes('maria')
      ? xiaMatch.nhsNumber
      : patient.id === 'maria' && req.session.mariaAllocatedNumber ? req.session.mariaAllocatedNumber
      : req.isRftSprint6 && patient.id === 'sam' && state.chanaSelectedMatch ? sprint6ChanaMatches[state.chanaSelectedMatch].nhsNumber
      : patient.id === 'sam' && matched && !state.chanaSelectedMatch ? '123456789'
        : patient.id === 'joe' && state.joeSelectedMatch ? (req.isRftSprint6 ? sprint6ParvatiMatches : potentialMatches)[state.joeSelectedMatch].nhsNumber : patient.number;
    let href = patient.href;
    if (patient.id === 'maria' && req.session.mariaAllocatedNumber) href = 'patient-detail-nhs-number-allocated.html';
    if (patient.id === 'maria' && state.matched.includes('maria')) href = 'patient-record-matched-xia-zhang.html';
    if (patient.id === 'sam' && state.matched.includes('sam')) href = state.chanaSelectedMatch ? `patient-record-matched-chana-wofsheimer.html?match=${state.chanaSelectedMatch}` : 'patient-record-matched-chana-wofsheimer.html';
    if (patient.id === 'joe' && state.joeSelectedMatch) href = `patient-record-matched-parvati-srivastava.html?match=${state.joeSelectedMatch}`;
    return {
      ...patient,
      href,
      type: req.isRftSprint6 ? 'Visitor and migrant registration' : 'Visitor or migrant registration',
      submitted: submitted.toISOString().slice(0, 10),
      submittedLabel: submitted.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
      number,
      matched,
      awaitingAllocation: patient.id === 'maria' && !!state.mariaAwaitingAllocation && !number,
      approved: state.approved.includes(patient.id),
      underReview: state.underReview.includes(patient.id)
    };
  });
}

router.get(['/rft-sprint-5/patient-detail-xia-zhang', '/rft-sprint-5/patient-detail-xia-zhang.html'], (req, res) => {
  return res.render('mpr/rft-sprint-5/patient-detail-xia-zhang', { xiaRegistration });
});

router.get(['/rft-sprint-5/patient-detail-parvati-srivastava', '/rft-sprint-5/patient-detail-parvati-srivastava.html'], (req, res) => {
  return res.render('mpr/rft-sprint-5/patient-detail-parvati-srivastava', {
    parvatiRegistration: req.isRftSprint6 ? sprint6ParvatiDetails : parvatiRegistration,
    parvatiAllocatedNumber: req.isRftSprint6 ? req.session.rftSprint5State.parvatiAllocatedNumber : undefined
  });
});

router.get(['/rft-sprint-5/patient-detail-chana-wofsheimer', '/rft-sprint-5/patient-detail-chana-wofsheimer.html'], (req, res) => {
  return res.render('mpr/rft-sprint-5/patient-detail-chana-wofsheimer', { chanaRegistration, chanaAllocatedNumber: req.session.rftSprint5State.chanaAllocatedNumber });
});

router.get(['/rft-sprint-5/find-patient', '/rft-sprint-5/find-patient.html'], (req, res) => {
  const searchPatientId = ['xia', 'parvati', 'chana'].includes(req.query.patient) ? req.query.patient : null;
  return res.render('mpr/rft-sprint-5/find-patient', {
    searchPatientId,
    searchPatient: searchPatientId === 'xia' ? xiaRegistration : searchPatientId === 'parvati' ? parvatiRegistration : searchPatientId === 'chana' ? chanaRegistration : null
  });
});

router.get(['/rft-sprint-5/potential-match', '/rft-sprint-5/potential-match.html'], (req, res, next) => {
  if (req.query.patient === 'chana') return res.redirect('potential-matches.html?patient=chana');
  if (req.query.patient !== 'xia') return next();
  return res.render('mpr/rft-sprint-5/potential-match', { xiaRegistration, xiaMatch });
});

router.get(['/rft-sprint-5/potential-matches', '/rft-sprint-5/potential-matches.html'], (req, res, next) => {
  if (req.query.patient === 'chana') {
    return res.render('mpr/rft-sprint-5/potential-matches', { isChana: true, chanaMatches: req.isRftSprint6 ? sprint6ChanaMatches : chanaMatches });
  }
  if (req.isRftSprint6 && (!req.query.patient || req.query.patient === 'parvati')) {
    return res.render('mpr/rft-sprint-5/potential-matches', { isChana: false, parvatiMatches: sprint6ParvatiMatches });
  }
  return next();
});

function getQueueRegistrations(registrations, id) {
  return registrations.filter((patient) => {
    if (patient.approved) return false;
    switch (id) {
      case 'awaiting-review': return !patient.underReview;
      case 'outside-catchment': return false;
      case 'under-review': return patient.underReview;
      case 'awaiting-match': return !patient.matched;
      case 'awaiting-allocation': return patient.awaitingAllocation;
      case 'unnumbered-registrations': return !patient.number;
      default: return false;
    }
  }).sort((a, b) => a.submitted.localeCompare(b.submitted));
}

router.get('/rft-sprint-5/dashboard.html', (req, res) => {
  const state = req.session.rftSprint5State;
  state.matched = [];
  state.approved = [];
  state.underReview = [];
  delete state.mariaAwaitingAllocation;
  delete state.joeSelectedMatch;
  delete state.chanaSelectedMatch;
  delete state.chanaAllocatedNumber;
  if (req.isRftSprint6) delete state.parvatiAllocatedNumber;
  delete req.session.mariaAllocatedNumber;
  const registrations = getRegistrations(req);
  const queues = registrationQueues.map((queue) => {
    const patients = getQueueRegistrations(registrations, queue.id);
    return { ...queue, count: patients.length, oldest: patients[0]?.submittedLabel };
  });
  return res.render('mpr/rft-sprint-5/dashboard', {
    queues,
    firstAcceptanceCount: registrations.filter((patient) => !patient.approved && patient.type === 'Visitor or migrant registration').length
  });
});

router.get(['/rft-sprint-5/queue/:queue', '/rft-sprint-5/registrations-to-be-matched.html'], (req, res, next) => {
  const id = req.params.queue || 'awaiting-match';
  const queue = registrationQueues.find((item) => item.id === id);
  if (!queue) return next();
  const query = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const patients = getQueueRegistrations(getRegistrations(req), id);
  return res.render('mpr/rft-sprint-5/registration-queue', {
    queue: req.params.queue ? queue : { ...queue, name: 'Registrations to be matched' },
    patients: patients.filter((patient) => `${patient.name} ${patient.postcode}`.toLowerCase().includes(query.toLowerCase())),
    query,
    total: patients.length
  });
});

function addToState(state, field, patientId) {
  if (!state[field].includes(patientId)) state[field].push(patientId);
}

function getNotePatient(id) {
  if (id === 'sam') return { id: 'sam', name: 'Chana Wofsheimer', detailPage: 'patient-detail-chana-wofsheimer.html', matchPage: 'potential-match.html', telephone: '07700 900077', email: 'chana.wofsheimer@example.com' };
  if (id === 'joe') return { id: 'joe', name: 'Parvati Srivastava', detailPage: 'patient-detail-parvati-srivastava.html', matchPage: 'potential-matches.html', telephone: '07700 900078', email: 'parvati.srivastava@example.com' };
  if (id === 'maria') return { id: 'maria', name: xiaMatch.name, detailPage: 'patient-detail-xia-zhang.html', matchPage: 'potential-match.html?patient=xia', telephone: 'Not provided', email: 'Not provided' };
}

router.get(['/rft-sprint-5/no-matching-patient-found', '/rft-sprint-5/no-matching-patient-found.html'], (req, res) => {
  const patient = getNotePatient(req.query.patient || 'sam');
  if (!patient) return res.status(400).send('Select a valid registration.');
  const noteSaved = req.session.rftSprint5State.noteSavedFor === patient.id;
  delete req.session.rftSprint5State.noteSavedFor;
  return res.render('mpr/rft-sprint-5/no-matching-patient-found', { patient, noteSaved });
});

router.post('/rft-sprint-5/save-patient-note', (req, res) => {
  const patient = getNotePatient(req.body.patient);
  if (!patient) return res.status(400).send('Select a valid registration.');
  const note = typeof req.body['patient-note'] === 'string' ? req.body['patient-note'].trim() : '';
  if (!note) {
    return res.status(400).render('mpr/rft-sprint-5/no-matching-patient-found', {
      patient,
      noteError: true,
      noteValue: note
    });
  }
  const state = req.session.rftSprint5State;
  if (!state.patientNotes) state.patientNotes = {};
  if (!state.patientNotes[patient.id]) state.patientNotes[patient.id] = [];
  state.patientNotes[patient.id].push(note);
  if (req.session.data) delete req.session.data['patient-note'];
  state.noteSavedFor = patient.id;
  return res.redirect(`no-matching-patient-found.html?patient=${patient.id}`);
});

router.post('/rft-sprint-5/reset-patient-notes', (req, res) => {
  const patient = getNotePatient(req.body.patient);
  if (!patient) return res.status(400).send('Select a valid registration.');
  const state = req.session.rftSprint5State;
  if (state.patientNotes) delete state.patientNotes[patient.id];
  if (req.session.data) delete req.session.data['patient-note'];
  if (state.noteSavedFor === patient.id) delete state.noteSavedFor;
  return res.status(204).end();
});

router.post('/rft-sprint-5/match-sam', (req, res) => {
  if (req.session.rftSprint5State.chanaAllocatedNumber) return res.status(400).send('An NHS number has already been allocated for this registration.');
  delete req.session.rftSprint5State.chanaSelectedMatch;
  addToState(req.session.rftSprint5State, 'matched', 'sam');
  return res.redirect('patient-record-matched-chana-wofsheimer.html');
});

router.get('/rft-sprint-5/patient-record-matched-chana-wofsheimer.html', (req, res, next) => {
  if (!req.query.match) return next();
  const selected = req.query.match;
  if (selected !== '1' && selected !== '2') return res.status(400).send('Select a potential match before continuing.');
  return res.render('mpr/rft-sprint-5/patient-record-matched-chana-wofsheimer', { matchedPatient: req.isRftSprint6 ? sprint6ChanaMatches[selected] : chanaMatches[selected], isChana: true });
});

router.post('/rft-sprint-5/match-xia', (req, res) => {
  addToState(req.session.rftSprint5State, 'matched', 'maria');
  delete req.session.rftSprint5State.mariaAwaitingAllocation;
  return res.redirect('patient-record-matched-xia-zhang.html');
});

router.get('/rft-sprint-5/patient-record-matched-xia-zhang.html', (req, res) => {
  if (!req.session.rftSprint5State.matched.includes('maria')) return res.status(400).send('Match the patient before continuing.');
  return res.render('mpr/rft-sprint-5/patient-record-matched-chana-wofsheimer', { matchedPatient: xiaMatch, isXia: true });
});

router.post('/rft-sprint-5/approve/:patient', (req, res) => {
  const patient = req.params.patient;
  if (!['sam', 'joe', 'maria'].includes(patient)) return res.status(404).send('Registration not found.');
  const allocatedParvati = req.isRftSprint6 && patient === 'joe' && !!req.session.rftSprint5State.parvatiAllocatedNumber;
  const selectedMatch = req.body?.match;
  if (patient === 'joe' && !allocatedParvati && selectedMatch !== '1' && selectedMatch !== '2') {
    return res.status(400).send('Select a potential match before continuing.');
  }
  if (allocatedParvati && selectedMatch) return res.status(400).send('An NHS number has already been allocated for this registration.');
  addToState(req.session.rftSprint5State, 'approved', patient);
  if (allocatedParvati) return res.redirect('../confirm-approved-parvati');
  if (patient === 'joe') return res.redirect(`../confirm-approved-joe?match=${selectedMatch}`);
  return res.redirect(patient === 'maria' ? '../confirm-approved-maria' : '../confirm-approved.html');
});

router.get('/rft-sprint-5/confirm-approved.html', (req, res, next) => {
  if (!req.isRftSprint6) return next();
  const state = req.session.rftSprint5State;
  const nhsNumberAllocated = state.approved.includes('sam') && Boolean(state.chanaAllocatedNumber);
  return res.render('mpr/rft-sprint-6/confirm-approved', {
    matchedPatient: !nhsNumberAllocated && state.chanaSelectedMatch ? sprint6ChanaMatches[state.chanaSelectedMatch] : undefined,
    nhsNumberAllocated,
    allocatedNumber: nhsNumberAllocated ? state.chanaAllocatedNumber : undefined
  });
});

router.get('/rft-sprint-5/confirm-approved-parvati', (req, res, next) => {
  if (!req.isRftSprint6) return next();
  const state = req.session.rftSprint5State;
  if (!state.approved.includes('joe') || !state.parvatiAllocatedNumber) {
    return res.status(400).send('Approve the registration after allocating an NHS number.');
  }
  return res.render('mpr/rft-sprint-6/confirm-approved', {
    matchedPatient: { name: `${parvatiRegistration.firstName} ${parvatiRegistration.lastName}` },
    nhsNumberAllocated: true,
    allocatedNumber: state.parvatiAllocatedNumber
  });
});

router.get('/rft-sprint-5/under-review-reason.html', (req, res) => {
  const patient = getNotePatient(req.query.patient || 'sam');
  if (!patient) return res.status(400).send('Select a valid registration.');
  return res.render('mpr/rft-sprint-5/under-review-reason', { patient });
});

router.post('/rft-sprint-5/confirm-under-review.html', (req, res) => {
  const patient = getNotePatient(req.body.patient || 'sam');
  if (!patient) return res.status(400).send('Select a valid registration.');
  const underReviewReason = typeof req.body['under-review-reason'] === 'string' ? req.body['under-review-reason'].trim() : '';
  addToState(req.session.rftSprint5State, 'underReview', patient.id);
  return res.render('mpr/rft-sprint-5/confirm-under-review', { patient, underReviewReason });
});

router.get('/rft-sprint-5/refer-to-nbo.html', (req, res) => {
  const patientId = req.query.patient || 'sam';
  if (patientId !== 'sam' && patientId !== 'joe') return res.status(400).send('Select a valid registration.');
  const patient = getRegistrations(req).find((registration) => registration.id === patientId);
  return res.render('mpr/rft-sprint-5/refer-to-nbo', { patient });
});

router.post('/rft-sprint-5/refer-to-nbo', (req, res) => {
  const patientId = req.body.patient || 'sam';
  if (patientId !== 'sam' && patientId !== 'joe') return res.status(400).send('Select a valid registration.');
  const patient = getRegistrations(req).find((registration) => registration.id === patientId);
  const reason = typeof req.body['nbo-referral-reason'] === 'string' ? req.body['nbo-referral-reason'].trim() : '';
  if (!reason) {
    return res.status(400).render('mpr/rft-sprint-5/refer-to-nbo', {
      patient,
      nboReferralError: true,
      nboReferralReason: reason
    });
  }
  req.session.rftSprint5State[patientId === 'sam' ? 'samNboReferralReason' : 'joeNboReferralReason'] = reason;
  return res.redirect(patientId === 'sam' ? 'nbo-referral-confirmation.html' : 'nbo-referral-confirmation.html?patient=joe');
});

router.get('/rft-sprint-5/nbo-referral-confirmation.html', (req, res) => {
  const patientId = req.query.patient || 'sam';
  if (patientId !== 'sam' && patientId !== 'joe') return res.status(400).send('Select a valid registration.');
  const patient = getRegistrations(req).find((registration) => registration.id === patientId);
  const reason = req.session.rftSprint5State[patientId === 'sam' ? 'samNboReferralReason' : 'joeNboReferralReason'];
  if (!reason) return res.status(400).send('Enter a referral reason before continuing.');
  return res.render('mpr/rft-sprint-5/nbo-referral-confirmation', { patient, nboReferralReason: reason });
});

router.get('/rft-sprint-5/search-patient', (req, res) => {
  const firstName = typeof req.query.firstName === 'string' ? req.query.firstName.trim().toLowerCase() : '';
  const lastName = typeof req.query.lastName === 'string' ? req.query.lastName.trim().toLowerCase() : '';
  let destination = 'potential-match.html';
  if (req.query.patient === 'xia') {
    destination = 'potential-match.html';
  } else if (req.query.patient === 'chana') {
    destination = 'potential-matches.html';
  } else if (req.query.patient === 'parvati') {
    destination = 'potential-matches.html';
  } else if (firstName === 'chana' && lastName === 'wofsheimer') {
    destination = 'potential-matches.html?patient=chana';
  } else if (firstName === 'parvati' && lastName === 'srivastava') {
    destination = 'potential-matches.html';
  } else if (req.query.gender === 'Female') {
    destination = 'no-matches.html';
  } else if (firstName === 'xia' && lastName === 'zhang') {
    destination = 'no-matches.html';
  }
  if (destination === 'no-matches.html') req.session.rftSprint5State.mariaAwaitingAllocation = true;
  const queryIndex = req.originalUrl.indexOf('?');
  const query = queryIndex === -1 ? '' : req.originalUrl.slice(queryIndex);
  return res.redirect(destination + (destination.includes('?') && query ? '&' + query.slice(1) : query));
});

router.post('/rft-sprint-5/allocate-maria-nhs-number', (req, res) => {
  const declaration = req.body['allocation-declaration'];
  if (declaration !== 'yes' && !(Array.isArray(declaration) && declaration.includes('yes'))) {
    return res.status(400).render('mpr/rft-sprint-5/check-patient-details', {
      allocationDeclarationError: true
    });
  }

  req.session.mariaAllocatedNumber = '999 999 9999';
  return res.redirect('xia-nhs-number-allocated.html');
});

router.get('/rft-sprint-5/check-chana-details.html', (req, res) => {
  if (req.session.rftSprint5State.chanaAllocatedNumber) return res.redirect('chana-nhs-number-allocated.html');
  if (!res.locals.canAllocateChana) return res.status(400).send('This registration has already been matched or approved.');
  return res.render('mpr/rft-sprint-5/check-chana-details', { chanaRegistration });
});

router.post('/rft-sprint-5/allocate-chana-nhs-number', (req, res) => {
  if (req.session.rftSprint5State.chanaAllocatedNumber) return res.redirect('chana-nhs-number-allocated.html');
  if (!res.locals.canAllocateChana) return res.status(400).send('This registration has already been matched or approved.');
  const declaration = req.body['allocation-declaration'];
  if (declaration !== 'yes' && !(Array.isArray(declaration) && declaration.includes('yes'))) {
    return res.status(400).render('mpr/rft-sprint-5/check-chana-details', { chanaRegistration, allocationDeclarationError: true });
  }
  req.session.rftSprint5State.chanaAllocatedNumber = '900 000 0017';
  if (req.isRftSprint6) {
    // Sprint 6: allocating the NHS number also approves the registration
    addToState(req.session.rftSprint5State, 'approved', 'sam');
    return res.redirect('confirm-approved.html');
  }
  return res.redirect('chana-nhs-number-allocated.html');
});

router.get('/rft-sprint-5/check-parvati-details.html', (req, res, next) => {
  if (!req.isRftSprint6) return next();
  if (req.session.rftSprint5State.parvatiAllocatedNumber) return res.redirect('parvati-nhs-number-allocated.html');
  if (!res.locals.canAllocateParvati) return res.status(400).send('This registration has already been matched or approved.');
  return res.render('mpr/rft-sprint-6/check-chana-details', { parvatiRegistration: sprint6ParvatiDetails, isParvati: true });
});

router.post('/rft-sprint-5/allocate-parvati-nhs-number', (req, res, next) => {
  if (!req.isRftSprint6) return next();
  if (req.session.rftSprint5State.parvatiAllocatedNumber) return res.redirect('parvati-nhs-number-allocated.html');
  if (!res.locals.canAllocateParvati) return res.status(400).send('This registration has already been matched or approved.');
  const declaration = req.body['allocation-declaration'];
  if (declaration !== 'yes' && !(Array.isArray(declaration) && declaration.includes('yes'))) {
    return res.status(400).render('mpr/rft-sprint-6/check-chana-details', { parvatiRegistration: sprint6ParvatiDetails, isParvati: true, allocationDeclarationError: true });
  }
  req.session.rftSprint5State.parvatiAllocatedNumber = '900 000 0025';
  // Allocating the NHS number also approves the registration
  addToState(req.session.rftSprint5State, 'approved', 'joe');
  return res.redirect('confirm-approved-parvati');
});

router.get('/rft-sprint-5/parvati-nhs-number-allocated.html', (req, res, next) => {
  if (!req.isRftSprint6) return next();
  const allocatedNumber = req.session.rftSprint5State.parvatiAllocatedNumber;
  if (!allocatedNumber) return res.status(400).send('No NHS number has been allocated for Parvati Srivastava in this prototype.');
  return res.render('mpr/rft-sprint-6/chana-nhs-number-allocated', {
    allocationName: `${parvatiRegistration.firstName} ${parvatiRegistration.lastName}`,
    allocatedNumber,
    registrationPage: 'patient-detail-parvati-srivastava.html'
  });
});

router.get('/rft-sprint-5/chana-nhs-number-allocated.html', (req, res) => {
  const allocatedNumber = req.session.rftSprint5State.chanaAllocatedNumber;
  if (!allocatedNumber) return res.status(400).send('No NHS number has been allocated for Chana Wofsheimer in this prototype.');
  return res.render(req.isRftSprint6 ? 'mpr/rft-sprint-6/chana-nhs-number-allocated' : 'mpr/rft-sprint-5/xia-nhs-number-allocated', {
    allocationName: `${chanaRegistration.firstName} ${chanaRegistration.lastName}`,
    allocatedNumber,
    registrationPage: 'patient-detail-chana-wofsheimer.html'
  });
});

router.get('/rft-sprint-5/xia-nhs-number-allocated.html', (req, res) => {
  if (!req.session.mariaAllocatedNumber) {
    return res.status(400).send('No example NHS number has been allocated for Xia Zhang.');
  }
  return res.render('mpr/rft-sprint-5/xia-nhs-number-allocated');
});

router.get('/rft-sprint-5/confirm-approved-maria', (req, res) => {
  return res.render('mpr/rft-sprint-5/confirm-approved', {
    matchedPatient: { name: 'Xia Zhang' }
  });
});

router.post('/rft-sprint-5/confirm-potential-match', (req, res) => {
  const selected = req.body['potential-match'];
  if (req.body.patient && req.body.patient !== 'chana') return res.status(400).send('Select a valid registration.');
  const isChana = req.body.patient === 'chana';
  if (isChana && req.session.rftSprint5State.chanaAllocatedNumber) return res.status(400).send('An NHS number has already been allocated for this registration.');
  if (req.isRftSprint6 && !isChana && req.session.rftSprint5State.parvatiAllocatedNumber) return res.status(400).send('An NHS number has already been allocated for this registration.');
  if (selected !== '1' && selected !== '2') {
    return res.status(400).render('mpr/rft-sprint-5/potential-matches', {
      matchSelectionError: true,
      isChana,
      chanaMatches: req.isRftSprint6 ? sprint6ChanaMatches : chanaMatches,
      parvatiMatches: req.isRftSprint6 ? sprint6ParvatiMatches : potentialMatches
    });
  }

  if (isChana) {
    addToState(req.session.rftSprint5State, 'matched', 'sam');
    req.session.rftSprint5State.chanaSelectedMatch = selected;
    return res.redirect(`patient-record-matched-chana-wofsheimer.html?match=${selected}`);
  }
  addToState(req.session.rftSprint5State, 'matched', 'joe');
  req.session.rftSprint5State.joeSelectedMatch = selected;
  return res.redirect(`patient-record-matched-parvati-srivastava.html?match=${selected}`);
});

router.get(['/rft-sprint-5/patient-record-matched-joe', '/rft-sprint-5/patient-record-matched-parvati-srivastava.html', '/rft-sprint-5/confirm-approved-joe'], (req, res) => {
  const selected = req.query.match;
  if (selected !== '1' && selected !== '2') {
    return res.status(400).send('Select a potential match before continuing.');
  }

  const template = req.path.endsWith('/confirm-approved-joe')
    ? 'mpr/rft-sprint-5/confirm-approved'
    : 'mpr/rft-sprint-5/patient-record-matched-parvati-srivastava';
  return res.render(template, { matchedPatient: (req.isRftSprint6 ? sprint6ParvatiMatches : potentialMatches)[selected], selectedMatch: selected });
});

router.post('/redmoor/patient-detail-new-residential-institute', (req, res) => {
  const answer = req.body['patient-in-nursing-or-care-home'];

  if (answer !== 'yes' && answer !== 'no') {
    return res.status(400).render('mpr/redmoor/patient-detail-new-residential-institute', {
      careHomeError: true
    });
  }

  return res.redirect('/mpr/redmoor/confirm-approved');
});

// Reject reasons routing
router.post('/:sprint/confirm-rejected', (req, res) => {
  const selected = req.body['reject-reason'] || '';
  const selectedLabel = typeof selected === 'string' ? selected.split('~')[0] : '';
  const hasRejectReasonInBody = typeof req.body['reject-reason'] === 'string';

  // Only clear free-text reason when the reject reason was explicitly posted
  // and it's not the "Other" option.
  if (hasRejectReasonInBody && selectedLabel !== 'Other') {
    delete req.session.data['reason-details'];
  }

  if (typeof selected === 'string' && selected.includes('~')) {
    const [, nextPath] = selected.split('~');
    const normalized = nextPath.startsWith('/') ? nextPath : `/${nextPath}`;
    return res.redirect(normalized);
  }

  return res.redirect(`/mpr/${req.params.sprint}/confirm-rejected`);
});

router.post('/:sprint/confirm-rejected-household', (req, res) => {
  const selected = req.body['reject-reason'] || '';
  const selectedLabel = typeof selected === 'string' ? selected.split('~')[0] : '';
  const hasRejectReasonInBody = typeof req.body['reject-reason'] === 'string';

  if (hasRejectReasonInBody && selectedLabel !== 'Other') {
    delete req.session.data['reason-details'];
  }

  if (typeof selected === 'string' && selected.includes('~')) {
    const [, nextPath] = selected.split('~');
    const normalized = nextPath.startsWith('/') ? nextPath : `/${nextPath}`;
    return res.redirect(normalized);
  }

  return res.redirect(`/mpr/${req.params.sprint}/confirm-rejected-household`);
});

// On-hold reasons routing 
router.post('/:sprint/confirm-on-hold', (req, res) => {
  const selected = req.body['on-hold-reason'] || '';
  const selectedLabel = typeof selected === 'string' ? selected.split('~')[0] : '';
  const hasOnHoldReasonInBody = typeof req.body['on-hold-reason'] === 'string';

  // Only clear free-text reason when the on-hold reason was explicitly posted
  // and it's not the "Other" option.
  if (hasOnHoldReasonInBody && selectedLabel !== 'Other') {
    delete req.session.data['reason-details'];
  }

  if (typeof selected === 'string' && selected.includes('~')) {
    const [, nextPath] = selected.split('~');
    const normalized = nextPath.startsWith('/') ? nextPath : `/${nextPath}`;
    return res.redirect(normalized);
  }

  return res.redirect(`/mpr/${req.params.sprint}/confirm-on-hold`);
});

module.exports = router;
