// Data for the research-01-27 version of the MPR prototype.
//
// registrations: everything shown in the New registrations table.
// spineRecords: the patient records the matching and search look through.
// Records are made up. NHS numbers are in the 999 test range and pass the
// modulus 11 check.

function nhsNumber(firstNine) {
  const digits = String(firstNine).split('').map(Number);
  const total = digits.reduce((sum, digit, index) => sum + digit * (10 - index), 0);
  let check = 11 - (total % 11);
  if (check === 11) check = 0;
  if (check === 10) return nhsNumber(Number(firstNine) + 1);
  const full = `${firstNine}${check}`;
  return `${full.slice(0, 3)} ${full.slice(3, 6)} ${full.slice(6)}`;
}

// Unmatched scenarios: the patient registered but background matching
// could not confirm who they are.
const unmatched = [
  {
    id: 'priya',
    firstName: 'Priya',
    lastName: 'Patel',
    dateOfBirth: '1990-02-01',
    sex: 'Female',
    address: '14 Willow Close, Middlewich',
    postcode: 'CW10 6EP',
    catchment: true,
    type: 'Visitor and migrant',
    daysAgo: 8,
    telephone: '07700 900077',
    email: 'priya.patel@example.com',
    reference: 'GPR-48213307'
  },
  {
    id: 'parvati',
    // Misspelt on the registration on purpose (records say Parvati or Parvathi)
    firstName: 'Pavati',
    lastName: 'Srivastava',
    dateOfBirth: '1990-01-01',
    sex: 'Female',
    address: '27 Maple Road, London',
    postcode: 'E8 7UW',
    catchment: true,
    type: 'Visitor and migrant',
    daysAgo: 9,
    telephone: '07700 900078',
    email: 'p.srivastava@example.com',
    reference: 'GPR-48190052'
  },
  {
    id: 'sophie',
    // Registered with her married name and new address. Her record is
    // under her maiden name (Bennett) at her old address in York.
    firstName: 'Sophie',
    lastName: 'Marsh',
    dateOfBirth: '1992-03-14',
    sex: 'Female',
    address: '8 Orchard Way, Leeds',
    postcode: 'LS6 2AB',
    catchment: true,
    type: 'Transfer',
    daysAgo: 6,
    telephone: '07700 900412',
    email: 'sophie.marsh@example.com',
    reference: 'GPR-48247781'
  }
].map((patient) => ({ ...patient, matched: false, nhsNumber: '' }));

// Registrations matched automatically, waiting for a decision.
const matched = [
  ['sam-smith', 'Sam', 'Smith', '1991-06-11', 'Male', '22 Station Road, Sandbach', 'CW11 1JE', true, 0],
  ['beryl-smith', 'Beryl', 'Smith', '1990-04-02', 'Female', '22 Station Road, Sandbach', 'CW11 1JE', true, 0],
  ['rosie-mcnickell', 'Rosie', 'McNickell', '2023-09-19', 'Female', '5 Brook Lane, Middlewich', 'CW10 9AT', true, 7],
  ['rory-mcnickell', 'Rory', 'McNickell', '2026-04-03', 'Male', '5 Brook Lane, Middlewich', 'CW10 9AT', true, 7],
  ['justin-girdler', 'Justin', 'Girdler', '1987-08-23', 'Male', '71 Chester Road, Middlewich', 'CW10 9EX', true, 3],
  ['louise-ednie', 'Louise', 'Ednie', '1995-05-30', 'Female', '3 Hightown, Crewe', 'CW1 3BP', false, 12],
  ['victoria-shirt', 'Victoria', 'Shirt', '2005-10-14', 'Female', '9 Kinderton Street, Middlewich', 'CW10 0JE', true, 1],
  ['philip-wilson', 'Philip', 'Wilson', '1957-02-09', 'Male', '16 Darnhall School Lane, Winsford', 'CW7 1JX', true, 5],
  ['james-briggs', 'James', 'Briggs', '1937-07-17', 'Male', 'Flat 2, Elm Court, Middlewich', 'CW10 9HP', true, 15],
  ['toby-bull', 'Toby', 'Bull', '1991-12-01', 'Male', '40 Lewin Street, Middlewich', 'CW10 9AS', true, 2],
  ['gwyn-west', 'Gwyn', 'West', '1987-03-26', 'Female', '12 Nantwich Road, Middlewich', 'CW10 9HG', true, 10],
  ['jodie-lodge', 'Jodie', 'Lodge', '1995-11-08', 'Female', '58 Nantwich Road, Crewe', 'CW2 6AL', false, 4],
  ['geofrey-okonkwo', 'Geofrey', 'Okonkwo', '2005-06-21', 'Male', '27 Queen Street, Middlewich', 'CW10 9AR', true, 1],
  ['gaspar-mico', 'Gaspar', 'Mico', '1957-09-03', 'Male', '4 Wych House Lane, Middlewich', 'CW10 9DR', true, 11],
  ['jessica-francis-weir', 'Jessica', 'Francis Weir', '1937-01-29', 'Female', 'Room 6, Willow Lodge Care Home, Middlewich', 'CW10 9DW', true, 14],
  ['amira-hassan', 'Amira', 'Hassan', '1998-07-12', 'Female', '33 Webbs Lane, Middlewich', 'CW10 9DN', true, 0],
  ['tomasz-nowak', 'Tomasz', 'Nowak', '1982-04-05', 'Male', '19 Holmes Chapel Road, Middlewich', 'CW10 9DY', true, 5],
  ['grace-okafor', 'Grace', 'Okafor', '2019-02-17', 'Female', '7 Pochin Way, Middlewich', 'CW10 0GY', true, 3],
  ['daniel-hughes', 'Daniel', 'Hughes', '1974-10-30', 'Male', '102 Middlewich Road, Northwich', 'CW9 7DP', false, 9],
  ['megan-price', 'Megan', 'Price', '2002-12-24', 'Female', '45 St Michaels Way, Middlewich', 'CW10 9DZ', true, 2],
  ['harjit-sandhu', 'Harjit', 'Sandhu', '1965-05-15', 'Male', '6 Croxton Lane, Middlewich', 'CW10 9EZ', true, 13]
].map(([id, firstName, lastName, dateOfBirth, sex, address, postcode, catchment, daysAgo], index) => ({
  id,
  firstName,
  lastName,
  dateOfBirth,
  sex,
  address,
  postcode,
  catchment,
  daysAgo,
  type: 'Transfer',
  matched: true,
  nhsNumber: nhsNumber(999011200 + index * 137),
  telephone: `07700 9${String(10 + index).padStart(5, '0')}`,
  email: `${firstName.toLowerCase()}.${lastName.toLowerCase().replace(/\s+/g, '')}@example.com`,
  reference: `GPR-48${String(100100 + index * 731).padStart(6, '0')}`
}));

const registrations = [...unmatched, ...matched];

// Already under review when the prototype starts
const underReviewAtStart = [
  { id: 'liz-ocallaghan', firstName: 'Liz', lastName: "O'Callaghan", dateOfBirth: '2007-08-08', sex: 'Female', address: '2 Lower Street, Middlewich', postcode: 'CW10 9BB', catchment: true, daysAgo: 21, type: 'Transfer', matched: true, nhsNumber: nhsNumber(999055501), reason: 'Waiting for proof of address', telephone: '07700 900555', email: 'liz.ocallaghan@example.com', reference: 'GPR-47980021' }
];

// Already decided when the prototype starts, so the Approved and Rejected
// lists have something in them. Decisions made during a session are added.
const decidedPeople = [
  ['ahmed-khan', 'Ahmed', 'Khan', '1984-02-11', 'Male', '18 Lichfield Road, Middlewich', 'CW10 9EF'],
  ['olivia-barnes', 'Olivia', 'Barnes', '2016-07-30', 'Female', '3 Darlington Avenue, Middlewich', 'CW10 9HT'],
  ['peter-collins', 'Peter', 'Collins', '1949-11-05', 'Male', '21 Seddon Street, Middlewich', 'CW10 9DP'],
  ['hannah-wright', 'Hannah', 'Wright', '1993-04-18', 'Female', '11 Mill Lane, Middlewich', 'CW10 0AN'],
  ['kwame-mensah', 'Kwame', 'Mensah', '1978-09-27', 'Male', '64 Booth Lane, Middlewich', 'CW10 0JB'],
  ['ella-thompson', 'Ella', 'Thompson', '2021-01-09', 'Female', '9 Brooks Lane, Middlewich', 'CW10 0JF'],
  ['marek-kowalski', 'Marek', 'Kowalski', '1969-06-14', 'Male', '30 King Street, Middlewich', 'CW10 9EH'],
  ['fatima-ali', 'Fatima', 'Ali', '2000-12-03', 'Female', '5 Southway, Middlewich', 'CW10 9DA'],
  ['george-evans', 'George', 'Evans', '1941-03-22', 'Male', 'Room 2, Willow Lodge Care Home, Middlewich', 'CW10 9DW'],
  ['chloe-martin', 'Chloe', 'Martin', '1997-08-15', 'Female', '27 Warmingham Lane, Middlewich', 'CW10 0HN'],
  ['ryan-patel', 'Ryan', 'Patel', '1989-05-06', 'Male', '14 Pepper Street, Middlewich', 'CW10 9AG'],
  ['isla-roberts', 'Isla', 'Roberts', '2012-10-20', 'Female', '8 Long Lane, Middlewich', 'CW10 0AB'],
  ['david-green', 'David', 'Green', '1958-01-31', 'Male', '52 Wheelock Street, Middlewich', 'CW10 9AB'],
  ['niamh-kelly', 'Niamh', 'Kelly', '1986-07-02', 'Female', '6 Finney Drive, Middlewich', 'CW10 9QX'],
  ['yusuf-demir', 'Yusuf', 'Demir', '1975-11-29', 'Male', '19 Elm Road, Middlewich', 'CW10 0AU'],
  ['lily-walker', 'Lily', 'Walker', '2024-02-14', 'Female', '33 Sutton Lane, Middlewich', 'CW10 0JR'],
  ['brian-hall', 'Brian', 'Hall', '1945-09-08', 'Male', '2 Cledford Lane, Middlewich', 'CW10 0JS'],
  ['zara-ahmed', 'Zara', 'Ahmed', '2008-04-25', 'Female', '47 Kinderton Street, Middlewich', 'CW10 0JE'],
  ['mark-turner', 'Mark', 'Turner', '1971-12-12', 'Male', '10 Nat Lane, Winsford', 'CW7 3BS'],
  ['jade-murphy', 'Jade', 'Murphy', '1999-02-07', 'Female', '73 Chester Road, Middlewich', 'CW10 9EX'],
  // Rejected
  ['callum-reid', 'Callum', 'Reid', '1990-08-19', 'Male', '15 Nantwich Road, Crewe', 'CW2 6AY'],
  ['sarah-doyle', 'Sarah', 'Doyle', '1983-03-03', 'Female', '22 Victoria Street, Crewe', 'CW1 2HZ'],
  ['tom-ellis', 'Tom', 'Ellis', '1996-06-26', 'Male', '4 Badger Avenue, Crewe', 'CW1 3JJ']
];

const rejectReasons = [
  'Patient lives outside the practice boundary',
  'Duplicate registration, the patient is already registered with us',
  'Patient asked us to cancel the registration'
];

const decided = decidedPeople.map(([id, firstName, lastName, dateOfBirth, sex, address, postcode], index) => {
  const rejected = index >= decidedPeople.length - rejectReasons.length;
  return {
    id,
    firstName,
    lastName,
    dateOfBirth,
    sex,
    address,
    postcode,
    catchment: !rejected || index !== decidedPeople.length - 3,
    daysAgo: 16 + index * 3,
    type: 'Transfer',
    matched: true,
    nhsNumber: nhsNumber(999077100 + index * 211),
    telephone: `07700 9${String(300 + index).padStart(5, '0')}`,
    email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`,
    reference: `GPR-47${String(500100 + index * 613).padStart(6, '0')}`,
    decision: rejected ? 'rejected' : 'approved',
    rejectReason: rejected ? rejectReasons[index - (decidedPeople.length - rejectReasons.length)] : ''
  };
});

// Patient records on the Spine (PDS) that matching and search can return
const spineRecords = [
  // Priya: a very common name. Two people with the same name and similar
  // dates of birth, living far from her and from each other. Neither is her.
  { id: 'r-priya-1', firstName: 'Priya', lastName: 'Patel', dateOfBirth: '1990-02-01', sex: 'Female', address: '58 Belgrave Road, Leicester', postcode: 'LE4 6AR', nhsNumber: '900 000 0033' },
  { id: 'r-priya-2', firstName: 'Priya', lastName: 'Patel', dateOfBirth: '1990-02-11', sex: 'Female', address: 'Flat 4, 210 Harbour View, Plymouth', postcode: 'PL1 3RP', nhsNumber: '900 000 0041' },

  // Parvati: her record (spelt Parvathi) and an older relative at the same address
  { id: 'r-parvati-1', firstName: 'Parvathi', lastName: 'Srivastava', dateOfBirth: '1990-01-01', sex: 'Female', address: '27 Maple Road, London', postcode: 'E8 7UW', nhsNumber: '900 000 0068' },
  { id: 'r-parvati-2', firstName: 'Parvati', lastName: 'Srivastava', dateOfBirth: '1980-01-01', sex: 'Female', address: '27 Maple Road, London', postcode: 'E8 7UW', nhsNumber: '900 000 0076' },

  // Sophie: searching on her married name and new address finds the wrong people
  { id: 'r-sophie-wrong-1', firstName: 'Susan', lastName: 'Marsh', dateOfBirth: '1962-03-14', sex: 'Female', address: '8 Orchard Way, Leeds', postcode: 'LS6 2AB', nhsNumber: nhsNumber(999120044) },
  { id: 'r-sophie-wrong-2', firstName: 'Sophia', lastName: 'Marsh', dateOfBirth: '1991-03-14', sex: 'Female', address: '51 Cardigan Road, Leeds', postcode: 'LS6 1PL', nhsNumber: nhsNumber(999120130) },
  { id: 'r-sophie-wrong-3', firstName: 'Sophie', lastName: 'Marsh', dateOfBirth: '1994-09-22', sex: 'Female', address: '17 Kirkstall Lane, Leeds', postcode: 'LS5 3BT', nhsNumber: nhsNumber(999120217) },
  // Her real record, under her maiden name at her old address
  { id: 'r-sophie-right', firstName: 'Sophie', lastName: 'Bennett', dateOfBirth: '1992-03-14', sex: 'Female', address: '41 Church Lane, York', postcode: 'YO10 3DD', nhsNumber: nhsNumber(999120305) },
  // Another Sophie Bennett, so the second search still needs checking
  { id: 'r-sophie-other', firstName: 'Sophie', lastName: 'Bennett', dateOfBirth: '1988-06-02', sex: 'Female', address: '9 Gloucester Road, Bristol', postcode: 'BS7 8AE', nhsNumber: nhsNumber(999120392) }
];

// Which record is really the patient (used only for the facilitator notes, never shown to participants)
const scenarioNotes = {
  priya: 'Neither record is Priya. She needs a new NHS number.',
  parvati: 'Parvathi Srivastava (born 1 January 1990) is her record. The other is an older relative.',
  sophie: 'None of the first results are her. She married and moved. Search again with surname Bennett and postcode YO10 3DD.'
};

module.exports = { registrations, underReviewAtStart, decided, spineRecords, scenarioNotes, nhsNumber };
