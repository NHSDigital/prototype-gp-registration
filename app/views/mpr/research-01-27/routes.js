// Routes for /mpr/research-01-27/
// Self-contained: does not share state or data with the rft-sprint versions.
const express = require('express');
const { registrations, underReviewAtStart, decided, spineRecords, scenarioNotes } = require('./data');

const router = express.Router();
const VIEW = 'mpr/research-01-27';
const BASE = '/mpr/research-01-27';
const PAGE_SIZE = 10;

// ---------- helpers ----------

function parseDate(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function today() {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

function formatDate(iso) {
  return parseDate(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function ageInDays(iso) {
  return Math.floor((today() - parseDate(iso)) / 86400000);
}

function ageLabel(iso) {
  const birth = parseDate(iso);
  const now = today();
  let years = now.getUTCFullYear() - birth.getUTCFullYear();
  let months = now.getUTCMonth() - birth.getUTCMonth();
  if (now.getUTCDate() < birth.getUTCDate()) months -= 1;
  if (months < 0) { years -= 1; months += 12; }
  if (years >= 2) return `${years} years`;
  if (years === 1) return months ? `1 year, ${months} month${months === 1 ? '' : 's'}` : '1 year';
  if (months >= 2) return `${months} months`;
  const weeks = Math.floor(ageInDays(iso) / 7);
  return `${weeks} week${weeks === 1 ? '' : 's'}`;
}

function submittedLabel(daysAgo) {
  if (daysAgo === 0) return 'Today';
  if (daysAgo === 1) return 'Yesterday';
  return `${daysAgo} days ago`;
}

function submittedDate(daysAgo) {
  const date = today();
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

function decorate(patient, state) {
  const allocated = state.allocated[patient.id];
  const matchedRecord = state.matchedTo[patient.id] ? spineRecords.find((record) => record.id === state.matchedTo[patient.id]) : null;
  return {
    ...patient,
    name: `${patient.firstName} ${patient.lastName}`,
    age: ageLabel(patient.dateOfBirth),
    ageDays: ageInDays(patient.dateOfBirth),
    dateOfBirthLabel: formatDate(patient.dateOfBirth),
    submitted: submittedLabel(patient.daysAgo),
    submittedDateLabel: formatDate(submittedDate(patient.daysAgo)),
    catchmentLabel: patient.catchment ? 'In catchment' : 'Out of catchment',
    href: `${BASE}/patient/${patient.id}`,
    nhsNumber: allocated || (matchedRecord && matchedRecord.nhsNumber) || patient.nhsNumber,
    allocated: Boolean(allocated),
    matchedRecord,
    approved: Boolean(state.approved[patient.id]) || patient.decision === 'approved',
    rejected: Boolean(state.rejected[patient.id]) || patient.decision === 'rejected',
    rejectReason: state.rejected[patient.id] || patient.rejectReason,
    underReview: Boolean(state.underReview[patient.id]),
    nboReason: state.nbo[patient.id] || '',
    underReviewReason: state.underReview[patient.id] || patient.reason
  };
}

function getState(req) {
  if (!req.session.research0127) {
    req.session.research0127 = { approved: {}, rejected: {}, nbo: {}, underReview: {}, matchedTo: {}, matchedFrom: {}, allocated: {}, searches: {}, nextNumber: 0 };
  }
  if (!req.session.research0127.rejected) req.session.research0127.rejected = {};
  if (!req.session.research0127.nbo) req.session.research0127.nbo = {};
  if (!req.session.research0127.matchedFrom) req.session.research0127.matchedFrom = {};
  return req.session.research0127;
}

function allPatients(state) {
  return [...registrations, ...underReviewAtStart, ...decided].map((patient) => decorate(patient, state));
}

function findPatient(state, id) {
  return allPatients(state).find((patient) => patient.id === id);
}

function newRegistrations(state) {
  return allPatients(state).filter((patient) => !patient.approved && !patient.rejected && !patient.underReview && !patient.reason);
}

function underReviewRegistrations(state) {
  return allPatients(state).filter((patient) => !patient.approved && !patient.rejected && (patient.underReview || patient.reason));
}

function approvedRegistrations(state) {
  return allPatients(state).filter((patient) => patient.approved);
}

function rejectedRegistrations(state) {
  return allPatients(state).filter((patient) => patient.rejected);
}

// ---------- matching ----------

function normalise(value) {
  return String(value || '').toLowerCase().replace(/[^a-z]/g, '');
}

function levenshtein(a, b) {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return rows[a.length][b.length];
}

function compareName(searched, recorded) {
  const a = normalise(searched);
  const b = normalise(recorded);
  if (!a || !b) return 'missing';
  if (a === b) return 'match';
  if (levenshtein(a, b) <= 2 || a.startsWith(b) || b.startsWith(a)) return 'similar';
  return 'different';
}

function compareDate(searched, recorded) {
  if (!searched) return 'missing';
  if (searched === recorded) return 'match';
  const same = searched.split('-').filter((part, index) => part === recorded.split('-')[index]).length;
  return same === 2 ? 'similar' : 'different';
}

function comparePostcode(searched, recorded) {
  const a = String(searched || '').toUpperCase().replace(/\s+/g, '');
  const b = String(recorded || '').toUpperCase().replace(/\s+/g, '');
  if (!a) return 'missing';
  if (a === b) return 'match';
  if (a.slice(0, -3) === b.slice(0, -3)) return 'similar';
  return 'different';
}

function compareAddress(searched, recorded) {
  const clean = (value) => String(value || '').split(',')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
  const a = clean(searched);
  const b = clean(recorded);
  if (!a) return 'missing';
  if (a === b) return 'match';
  // Same street, different house number
  if (a.replace(/^[0-9]+/, '') === b.replace(/^[0-9]+/, '')) return 'similar';
  return 'different';
}

const SCORES = { match: 3, similar: 1, different: 0, missing: 0 };

// details: { firstName, lastName, previousLastName, dateOfBirth, sex, postcode, address }
function compareRecord(details, record) {
  const lastNames = [details.lastName, details.previousLastName].filter(Boolean);
  const lastNameResults = lastNames.map((name) => compareName(name, record.lastName));
  const lastName = lastNameResults.includes('match') ? 'match' : lastNameResults.includes('similar') ? 'similar' : lastNameResults.length ? 'different' : 'missing';
  return {
    firstName: compareName(details.firstName, record.firstName),
    lastName,
    dateOfBirth: compareDate(details.dateOfBirth, record.dateOfBirth),
    sex: !details.sex ? 'missing' : details.sex === record.sex ? 'match' : 'different',
    address: compareAddress(details.address, record.address),
    postcode: comparePostcode(details.postcode, record.postcode)
  };
}

function search(details) {
  return spineRecords
    .map((record) => {
      const fields = compareRecord(details, record);
      let score = (fields.lastName === 'match' ? 3 : fields.lastName === 'similar' ? 2 : 0)
        + (fields.firstName === 'match' ? 2 : fields.firstName === 'similar' ? 1 : 0)
        + SCORES[fields.dateOfBirth]
        + (fields.postcode === 'match' ? 2 : fields.postcode === 'similar' ? 1 : 0)
        + (fields.sex === 'different' ? -2 : 0);
      if (fields.lastName === 'different' || fields.lastName === 'missing') score = 0;
      return { record, fields, score };
    })
    .filter((result) => result.score >= 5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 50)
    .map(({ record, fields }) => ({
      ...record,
      name: `${record.firstName} ${record.lastName}`,
      dateOfBirthLabel: formatDate(record.dateOfBirth),
      age: ageLabel(record.dateOfBirth),
      fields
    }));
}

function registrationDetails(patient) {
  return {
    firstName: patient.firstName,
    lastName: patient.lastName,
    previousLastName: '',
    dateOfBirth: patient.dateOfBirth,
    sex: patient.sex,
    address: patient.address,
    postcode: patient.postcode
  };
}

function detailsForDisplay(details) {
  return {
    ...details,
    name: `${details.firstName} ${details.lastName}`.trim(),
    dateOfBirthLabel: details.dateOfBirth ? formatDate(details.dateOfBirth) : 'Not given'
  };
}

// ---------- middleware ----------

router.use((req, res, next) => {
  const state = getState(req);
  res.locals.base = BASE;
  res.locals.counts = {
    new: newRegistrations(state).length,
    underReview: underReviewRegistrations(state).length,
    approved: approvedRegistrations(state).length,
    rejected: rejectedRegistrations(state).length
  };
  next();
});

function loadPatient(req, res, next) {
  const patient = findPatient(getState(req), req.params.id);
  if (!patient) return res.status(404).send('Registration not found.');
  req.patient = patient;
  res.locals.patient = patient;
  res.locals.scenarioNote = scenarioNotes[patient.id];
  next();
}

function onlyUnmatched(req, res, next) {
  if (req.patient.matched) return res.redirect(req.patient.href);
  if (req.patient.approved || req.patient.rejected || req.patient.allocated) return res.redirect(req.patient.href);
  next();
}

// Decided registrations can't be decided again
function onlyUndecided(req, res, next) {
  if (req.patient.approved || req.patient.rejected) return res.redirect(req.patient.href);
  next();
}

// ---------- routes ----------

router.get(['/', '/start'], (req, res) => {
  delete req.session.research0127;
  return res.redirect(`${BASE}/dashboard`);
});

router.get(['/dashboard', '/dashboard.html'], (req, res) => {
  return res.render(`${VIEW}/dashboard`);
});

const SORTS = {
  name: (p) => `${p.lastName} ${p.firstName}`.toLowerCase(),
  matched: (p) => (p.matched || p.matchedRecord || p.allocated ? 1 : 0),
  age: (p) => p.ageDays,
  type: (p) => p.type,
  catchment: (p) => (p.catchment ? 1 : 0),
  // Ascending = oldest submitted first
  submitted: (p) => -p.daysAgo
};

function listPage(req, res, list, view, title, listPath, description) {
  const sort = SORTS[req.query.sort] ? req.query.sort : 'submitted';
  // Default: oldest submitted first
  const order = req.query.order === 'asc' || req.query.order === 'desc' ? req.query.order : 'asc';
  const key = SORTS[sort];
  const sorted = [...list].sort((a, b) => {
    const x = key(a);
    const y = key(b);
    if (x === y) return a.name.localeCompare(b.name);
    return (x < y ? -1 : 1) * (order === 'asc' ? 1 : -1);
  });
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const page = Math.min(Math.max(parseInt(req.query.page, 10) || 1, 1), pages);
  const start = (page - 1) * PAGE_SIZE;
  return res.render(`${VIEW}/${view}`, {
    title,
    listPath: `${BASE}${listPath}`,
    description,
    patients: sorted.slice(start, start + PAGE_SIZE),
    total: sorted.length,
    from: sorted.length ? start + 1 : 0,
    to: Math.min(start + PAGE_SIZE, sorted.length),
    page,
    pages,
    sort,
    order
  });
}

router.get('/registrations-new', (req, res) => {
  return listPage(req, res, newRegistrations(getState(req)), 'registrations-new', 'New registrations', '/registrations-new',
    'Registrations waiting for a decision, from the past 90 days.');
});

router.get('/registrations-under-review', (req, res) => {
  return listPage(req, res, underReviewRegistrations(getState(req)), 'registrations-new', 'Under review', '/registrations-under-review',
    'Registrations placed under review while further information is needed.');
});

router.get('/registrations-approved', (req, res) => {
  return listPage(req, res, approvedRegistrations(getState(req)), 'registrations-new', 'Approved', '/registrations-approved',
    'Registrations approved in the past 90 days.');
});

router.get('/registrations-rejected', (req, res) => {
  return listPage(req, res, rejectedRegistrations(getState(req)), 'registrations-new', 'Rejected', '/registrations-rejected',
    'Registrations rejected in the past 90 days.');
});

// Links to things outside the prototype (feedback, guidance, ServiceNow, log out)
router.all('/not-available', (req, res) => {
  const referer = req.get('Referer') || '';
  const match = referer.match(/\/mpr\/research-01-27\/[^#]*/);
  const back = match && !match[0].includes('/not-available') ? match[0] : `${BASE}/dashboard`;
  return res.render(`${VIEW}/not-available`, { back: { href: back, text: 'Back' } });
});

router.get('/patient/:id', loadPatient, (req, res) => {
  const state = getState(req);
  const record = req.patient.matchedRecord;
  const matchedComparison = record && !req.patient.matched ? {
    ...record,
    name: `${record.firstName} ${record.lastName}`,
    dateOfBirthLabel: formatDate(record.dateOfBirth),
    age: ageLabel(record.dateOfBirth),
    fields: compareRecord(registrationDetails(req.patient), record)
  } : null;
  const fromSearch = state.matchedFrom[req.patient.id] === 'search';
  return res.render(`${VIEW}/patient-detail`, {
    matchedComparison,
    justMatched: req.query.matched === '1' && Boolean(matchedComparison),
    changeMatchHref: `${req.patient.href}/matches${fromSearch ? '?source=search' : ''}`
  });
});

// Potential matches from background matching, or from a search the user ran
router.get('/patient/:id/matches', loadPatient, onlyUnmatched, (req, res) => {
  const state = getState(req);
  const fromSearch = req.query.source === 'search' && state.searches[req.patient.id];
  const details = fromSearch ? state.searches[req.patient.id] : registrationDetails(req.patient);
  const matches = search(details);
  if (fromSearch && matches.length === 0) return res.redirect(`${req.patient.href}/no-results`);
  return res.render(`${VIEW}/potential-matches`, {
    matches,
    fromSearch: Boolean(fromSearch),
    compared: detailsForDisplay(details),
    registration: detailsForDisplay(registrationDetails(req.patient))
  });
});

// "Match this patient": save the chosen record and go back to the
// registration, so the practice can review everything before approving.
router.post('/patient/:id/match', loadPatient, onlyUnmatched, (req, res) => {
  const record = spineRecords.find((item) => item.id === req.body.record);
  if (!record) return res.redirect(`${req.patient.href}/matches`);
  const state = getState(req);
  state.matchedTo[req.patient.id] = record.id;
  state.matchedFrom[req.patient.id] = req.body.source === 'search' ? 'search' : 'matches';
  return res.redirect(`${req.patient.href}?matched=1`);
});

// Old links to the check page go back to the registration
router.get('/patient/:id/confirm-match', loadPatient, (req, res) => res.redirect(req.patient.href));

router.post('/patient/:id/approve', loadPatient, onlyUndecided, (req, res) => {
  const state = getState(req);
  if (!req.patient.matched && !req.patient.allocated && !req.patient.matchedRecord) {
    return res.redirect(`${req.patient.href}/matches`);
  }
  delete state.underReview[req.patient.id];
  state.approved[req.patient.id] = true;
  return res.redirect(`${req.patient.href}/approved`);
});

router.get('/patient/:id/approved', loadPatient, (req, res) => {
  if (!req.patient.approved) return res.redirect(req.patient.href);
  return res.render(`${VIEW}/confirm-approved`);
});

router.get('/patient/:id/cant-find', loadPatient, onlyUnmatched, (req, res) => {
  return res.render(`${VIEW}/cant-find-patient`, { fromSearch: req.query.source === 'search' });
});

router.get('/patient/:id/no-results', loadPatient, onlyUnmatched, (req, res) => {
  const state = getState(req);
  const details = state.searches[req.patient.id];
  if (!details) return res.redirect(`${req.patient.href}/search`);
  return res.render(`${VIEW}/no-results`, { compared: detailsForDisplay(details) });
});

function searchFormValues(details) {
  const [year, month, day] = (details.dateOfBirth || '--').split('-');
  return { ...details, day: day ? String(Number(day)) : '', month: month ? String(Number(month)) : '', year: year || '' };
}

router.get('/patient/:id/search', loadPatient, onlyUnmatched, (req, res) => {
  const state = getState(req);
  const details = state.searches[req.patient.id] || registrationDetails(req.patient);
  return res.render(`${VIEW}/search-patient`, { values: searchFormValues(details), errors: null });
});

router.post('/patient/:id/search', loadPatient, onlyUnmatched, (req, res) => {
  const body = req.body || {};
  const text = (name) => (typeof body[name] === 'string' ? body[name].trim() : '');
  const values = {
    firstName: text('firstName'),
    lastName: text('lastName'),
    day: text('day'),
    month: text('month'),
    year: text('year'),
    sex: text('sex'),
    address: text('address'),
    postcode: text('postcode').toUpperCase()
  };
  const errors = {};
  if (!values.lastName) errors.lastName = 'Enter a last name';
  const day = Number(values.day);
  const month = Number(values.month);
  const year = Number(values.year);
  const validDate = day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1900 && year <= today().getUTCFullYear()
    && parseDate(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`).getUTCDate() === day;
  if (!validDate) errors.dateOfBirth = 'Enter a real date of birth';
  if (Object.keys(errors).length) {
    return res.status(400).render(`${VIEW}/search-patient`, { values, errors });
  }
  getState(req).searches[req.patient.id] = {
    firstName: values.firstName,
    lastName: values.lastName,
    dateOfBirth: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    sex: values.sex,
    address: values.address,
    postcode: values.postcode
  };
  return res.redirect(`${req.patient.href}/matches?source=search`);
});

router.get('/patient/:id/new-nhs-number', loadPatient, onlyUnmatched, (req, res) => {
  return res.render(`${VIEW}/check-details`, { declarationError: false });
});

router.post('/patient/:id/new-nhs-number', loadPatient, onlyUnmatched, (req, res) => {
  const declaration = req.body && req.body.declaration;
  if (declaration !== 'yes' && !(Array.isArray(declaration) && declaration.includes('yes'))) {
    return res.status(400).render(`${VIEW}/check-details`, { declarationError: true });
  }
  const state = getState(req);
  const numbers = ['900 000 0017', '900 000 0025', '900 000 0084'];
  delete state.matchedTo[req.patient.id];
  state.allocated[req.patient.id] = numbers[state.nextNumber % numbers.length];
  state.nextNumber += 1;
  delete state.underReview[req.patient.id];
  state.approved[req.patient.id] = true;
  return res.redirect(`${req.patient.href}/approved`);
});

router.get('/patient/:id/under-review', loadPatient, onlyUndecided, (req, res) => {
  return res.render(`${VIEW}/under-review-reason`, { error: false, reason: '' });
});

router.post('/patient/:id/under-review', loadPatient, onlyUndecided, (req, res) => {
  const reason = req.body && typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
  if (!reason) return res.status(400).render(`${VIEW}/under-review-reason`, { error: true, reason });
  getState(req).underReview[req.patient.id] = reason;
  return res.redirect(`${req.patient.href}/placed-under-review`);
});

router.get('/patient/:id/placed-under-review', loadPatient, (req, res) => {
  if (!req.patient.underReview) return res.redirect(req.patient.href);
  return res.render(`${VIEW}/confirm-under-review`);
});

// Refer to the National Back Office (NBO), for example when the patient
// can't be contacted to confirm who they are. The registration goes under
// review until NBO respond.
function backFromReferer(req, fallback) {
  const referer = req.get('Referer') || '';
  const match = referer.match(/\/mpr\/research-01-27\/patient\/[^#]*/);
  return match && !match[0].includes('/refer-to-nbo') ? match[0] : fallback;
}

router.get('/patient/:id/refer-to-nbo', loadPatient, onlyUndecided, (req, res) => {
  const back = backFromReferer(req, req.patient.href);
  return res.render(`${VIEW}/refer-to-nbo`, { error: false, reason: '', back: { href: back, text: 'Back' } });
});

router.post('/patient/:id/refer-to-nbo', loadPatient, onlyUndecided, (req, res) => {
  const reason = req.body && typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
  const back = typeof req.body.back === 'string' && req.body.back.startsWith(BASE) ? req.body.back : req.patient.href;
  if (!reason) return res.status(400).render(`${VIEW}/refer-to-nbo`, { error: true, reason, back: { href: back, text: 'Back' } });
  const state = getState(req);
  state.nbo[req.patient.id] = reason;
  state.underReview[req.patient.id] = 'Referred to the National Back Office team';
  return res.redirect(`${req.patient.href}/nbo-referral-sent`);
});

router.get('/patient/:id/nbo-referral-sent', loadPatient, (req, res) => {
  if (!req.patient.nboReason) return res.redirect(req.patient.href);
  return res.render(`${VIEW}/nbo-referral-sent`);
});

router.get('/patient/:id/reject', loadPatient, onlyUndecided, (req, res) => {
  return res.render(`${VIEW}/reject-reason`, { error: false, reason: '' });
});

router.post('/patient/:id/reject', loadPatient, onlyUndecided, (req, res) => {
  const reason = req.body && typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
  if (!reason) return res.status(400).render(`${VIEW}/reject-reason`, { error: true, reason });
  const state = getState(req);
  delete state.underReview[req.patient.id];
  state.rejected[req.patient.id] = reason;
  return res.redirect(`${req.patient.href}/rejected`);
});

router.get('/patient/:id/rejected', loadPatient, (req, res) => {
  if (!req.patient.rejected) return res.redirect(req.patient.href);
  return res.render(`${VIEW}/confirm-rejected`);
});

module.exports = router;
module.exports.search = search;
module.exports.registrationDetails = registrationDetails;
