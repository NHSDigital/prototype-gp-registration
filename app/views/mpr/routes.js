const express = require('express');
const router = express.Router();

router.use('/:sprint', (req, res, next) => {
  res.locals.basePath = `/mpr/${req.params.sprint}`;
  res.locals.sprint = req.params.sprint;
  if (req.params.sprint === 'rft-sprint-5') {
    res.locals.mariaAllocatedNumber = req.session.mariaAllocatedNumber;
    if (!req.session.rftSprint5State) {
      req.session.rftSprint5State = { startedAt: new Date().toISOString().slice(0, 10), matched: [], approved: [], underReview: [] };
    }
    res.locals.patientNotes = req.session.rftSprint5State.patientNotes || {};
    res.locals.patientContacts = { sam: getNotePatient('sam'), joe: getNotePatient('joe') };
  }
  next();
});

const potentialMatches = {
  '1': { name: 'Joe Johnson', nhsNumber: '987654321', postcode: 'ZZ99 3CZ' },
  '2': { name: 'Joseph Johnson', nhsNumber: '987654322', postcode: 'ZZ99 4CZ' }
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
    { id: 'sam', name: 'Sam Smith', postcode: 'CW10 6EP', daysAgo: 0, number: '', href: 'patient-detail-sam-smith.html' },
    { id: 'joe', name: 'Joe Johnson', postcode: 'E8 7UW', daysAgo: 1, number: '987654321', href: 'patient-detail-joe-johnson.html' },
    { id: 'maria', name: 'Maria May', postcode: 'SW4 8RE', daysAgo: 2, number: '', href: 'patient-detail-maria-may.html' }
  ];
  return examples.map((patient) => {
    const submitted = new Date(`${state.startedAt}T00:00:00Z`);
    submitted.setUTCDate(submitted.getUTCDate() - patient.daysAgo);
    const matched = state.matched.includes(patient.id) || (patient.id === 'maria' && !!req.session.mariaAllocatedNumber);
    const number = patient.id === 'maria' && req.session.mariaAllocatedNumber
      ? req.session.mariaAllocatedNumber
      : patient.id === 'sam' && matched ? '123456789'
        : patient.id === 'joe' && state.joeSelectedMatch ? potentialMatches[state.joeSelectedMatch].nhsNumber : patient.number;
    let href = patient.href;
    if (patient.id === 'maria' && req.session.mariaAllocatedNumber) href = 'patient-detail-nhs-number-allocated.html';
    if (patient.id === 'sam' && matched) href = 'patient-record-matched-sam-smith.html';
    if (patient.id === 'joe' && state.joeSelectedMatch) href = `patient-record-matched-joe-johnson.html?match=${state.joeSelectedMatch}`;
    return {
      ...patient,
      href,
      type: 'First acceptance registration',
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
  delete req.session.mariaAllocatedNumber;
  const registrations = getRegistrations(req);
  const queues = registrationQueues.map((queue) => {
    const patients = getQueueRegistrations(registrations, queue.id);
    return { ...queue, count: patients.length, oldest: patients[0]?.submittedLabel };
  });
  return res.render('mpr/rft-sprint-5/dashboard', {
    queues,
    firstAcceptanceCount: registrations.filter((patient) => !patient.approved && patient.type === 'First acceptance registration').length
  });
});

router.get(['/rft-sprint-5/queue/:queue', '/rft-sprint-5/registrations-to-be-matched.html'], (req, res, next) => {
  const id = req.params.queue || 'awaiting-match';
  const queue = registrationQueues.find((item) => item.id === id);
  if (!queue) return next();
  const query = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const patients = getQueueRegistrations(getRegistrations(req), id);
  return res.render('mpr/rft-sprint-5/registration-queue', {
    queue,
    patients: patients.filter((patient) => `${patient.name} ${patient.postcode}`.toLowerCase().includes(query.toLowerCase())),
    query,
    total: patients.length
  });
});

function addToState(state, field, patientId) {
  if (!state[field].includes(patientId)) state[field].push(patientId);
}

function getNotePatient(id) {
  if (id === 'sam') return { id: 'sam', name: 'Sam Smith', detailPage: 'patient-detail-sam-smith.html', matchPage: 'potential-match.html', telephone: '07700 900077', email: 'sam.smith@example.com' };
  if (id === 'joe') return { id: 'joe', name: 'Joe Johnson', detailPage: 'patient-detail-joe-johnson.html', matchPage: 'potential-matches.html', telephone: '07700 900078', email: 'joe.johnson@example.com' };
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
  addToState(req.session.rftSprint5State, 'matched', 'sam');
  return res.redirect('patient-record-matched-sam-smith.html');
});

router.post('/rft-sprint-5/approve/:patient', (req, res) => {
  const patient = req.params.patient;
  if (!['sam', 'joe', 'maria'].includes(patient)) return res.status(404).send('Registration not found.');
  if (patient === 'joe' && req.body.match !== '1' && req.body.match !== '2') {
    return res.status(400).send('Select a potential match before continuing.');
  }
  addToState(req.session.rftSprint5State, 'approved', patient);
  if (patient === 'joe') return res.redirect(`../confirm-approved-joe?match=${req.body.match}`);
  return res.redirect(patient === 'maria' ? '../confirm-approved-maria' : '../confirm-approved.html');
});

router.post('/rft-sprint-5/confirm-under-review.html', (req, res) => {
  addToState(req.session.rftSprint5State, 'underReview', 'sam');
  return res.render('mpr/rft-sprint-5/confirm-under-review');
});

router.get('/rft-sprint-5/refer-to-nbo.html', (req, res) => {
  const patient = getRegistrations(req).find((registration) => registration.id === 'sam');
  return res.render('mpr/rft-sprint-5/refer-to-nbo', { patient });
});

router.post('/rft-sprint-5/refer-to-nbo', (req, res) => {
  const reason = typeof req.body['nbo-referral-reason'] === 'string' ? req.body['nbo-referral-reason'].trim() : '';
  if (!reason) {
    const patient = getRegistrations(req).find((registration) => registration.id === 'sam');
    return res.status(400).render('mpr/rft-sprint-5/refer-to-nbo', {
      patient,
      nboReferralError: true,
      nboReferralReason: reason
    });
  }
  req.session.rftSprint5State.samNboReferralReason = reason;
  return res.redirect('nbo-referral-confirmation.html');
});

router.get('/rft-sprint-5/nbo-referral-confirmation.html', (req, res) => {
  const reason = req.session.rftSprint5State.samNboReferralReason;
  if (!reason) return res.status(400).send('Enter a referral reason before continuing.');
  return res.render('mpr/rft-sprint-5/nbo-referral-confirmation', { nboReferralReason: reason });
});

router.get('/rft-sprint-5/search-patient', (req, res) => {
  const firstName = typeof req.query.firstName === 'string' ? req.query.firstName.trim().toLowerCase() : '';
  const lastName = typeof req.query.lastName === 'string' ? req.query.lastName.trim().toLowerCase() : '';
  let destination = 'potential-match.html';
  if (req.query.gender === 'Female') {
    destination = 'no-matches.html';
  } else if (firstName === 'joe' && lastName === 'johnson') {
    destination = 'potential-matches.html';
  } else if (firstName === 'maria' && lastName === 'may') {
    destination = 'no-matches.html';
  }
  if (destination === 'no-matches.html') req.session.rftSprint5State.mariaAwaitingAllocation = true;
  const queryIndex = req.originalUrl.indexOf('?');
  const query = queryIndex === -1 ? '' : req.originalUrl.slice(queryIndex);
  return res.redirect(destination + query);
});

router.post('/rft-sprint-5/allocate-maria-nhs-number', (req, res) => {
  const declaration = req.body['allocation-declaration'];
  if (declaration !== 'yes' && !(Array.isArray(declaration) && declaration.includes('yes'))) {
    return res.status(400).render('mpr/rft-sprint-5/check-patient-details', {
      allocationDeclarationError: true
    });
  }

  req.session.mariaAllocatedNumber = '999 999 9999';
  return res.redirect('maria-nhs-number-allocated.html');
});

router.get('/rft-sprint-5/maria-nhs-number-allocated.html', (req, res) => {
  if (!req.session.mariaAllocatedNumber) {
    return res.status(400).send('No example NHS number has been allocated for Maria May.');
  }
  return res.render('mpr/rft-sprint-5/maria-nhs-number-allocated');
});

router.get('/rft-sprint-5/confirm-approved-maria', (req, res) => {
  return res.render('mpr/rft-sprint-5/confirm-approved', {
    matchedPatient: { name: 'Maria May' }
  });
});

router.post('/rft-sprint-5/confirm-potential-match', (req, res) => {
  const selected = req.body['potential-match'];
  if (selected !== '1' && selected !== '2') {
    return res.status(400).render('mpr/rft-sprint-5/potential-matches', {
      matchSelectionError: true
    });
  }

  addToState(req.session.rftSprint5State, 'matched', 'joe');
  req.session.rftSprint5State.joeSelectedMatch = selected;
  return res.redirect(`patient-record-matched-joe-johnson.html?match=${selected}`);
});

router.get(['/rft-sprint-5/patient-record-matched-joe', '/rft-sprint-5/patient-record-matched-joe-johnson.html', '/rft-sprint-5/confirm-approved-joe'], (req, res) => {
  const selected = req.query.match;
  if (selected !== '1' && selected !== '2') {
    return res.status(400).send('Select a potential match before continuing.');
  }

  const template = req.path.endsWith('/confirm-approved-joe')
    ? 'mpr/rft-sprint-5/confirm-approved'
    : 'mpr/rft-sprint-5/patient-record-matched-joe-johnson';
  return res.render(template, { matchedPatient: potentialMatches[selected], selectedMatch: selected });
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
