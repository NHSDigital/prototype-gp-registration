const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const nunjucks = require('nunjucks');

const views = path.join(__dirname, '../../app/views/mpr/redmoor');

function readView(name) {
  return fs.readFileSync(path.join(views, name), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
}

function patientLinks(content) {
  return [...content.matchAll(/>Name<\/span>\s*<a href="([^"]+)">([^<]+)<\/a>/g)]
    .map(([, href, name]) => ({ href, name }));
}

test('Redmoor patient list links open the named patient', () => {
  const lists = fs.readdirSync(views).filter((name) => /^registrations-.*\.html$/.test(name));
  const links = lists.flatMap((name) => patientLinks(readView(name)));
  assert.ok(links.length > 0);

  for (const { href, name } of links) {
    const target = href.endsWith('.html') ? href : `${href}.html`;
    const content = readView(target);
    const heading = content.match(/<h1\b[^>]*>\s*([^<]+)<\/h1>/i);
    assert.ok(heading, `${target} has no patient heading`);
    assert.equal(heading[1].trim(), name, `${name} links to the wrong patient`);
  }
});

test('every Redmoor training journey has a patient list link', () => {
  const firstPage = readView('registrations-new-1.html');
  const journeys = firstPage.match(/<section\b[^>]*aria-labelledby="training-journeys-heading"[\s\S]*?<\/section>/);
  assert.ok(journeys);
  const names = [...journeys[0].matchAll(/<li><strong>([^<]+)<\/strong>/g)].map((match) => match[1]);
  const links = [...patientLinks(firstPage), ...patientLinks(readView('registrations-new-2.html'))];
  assert.ok(names.length > 0);
  for (const name of names) {
    assert.ok(links.some((link) => link.name === name), `No patient link for ${name}`);
  }
});

test('the registration error example is accessible as an approved patient', () => {
  const firstPage = readView('registrations-new-1.html');
  const approved = readView('registrations-approved-1.html');
  const link = patientLinks(approved).find(({ name }) => name === 'Morgan Registration-Error');
  assert.ok(link);
  assert.ok(firstPage.includes(`href="${link.href}"`));
  const page = readView(`${link.href}.html`);
  assert.match(page, /nhsuk-card--warning/);
  assert.match(page, /Registration error/);
  assert.match(page, /Something happened to this registration after it was approved\./);
  assert.match(page, /Check the patient's record in your clinical system supplier for more information\./);
  assert.match(page, /href: "registrations-approved-1"/);
});

test('the registration error can be marked done and reset for another demonstration', () => {
  const page = readView('patient-detail-approved-registration-error.html');
  const example = page.match(/<h1 class="nhsuk-heading-l">[\s\S]*?<p class="nhsuk-u-margin-bottom-0">NHS number<\/p>/);
  assert.ok(example);

  const pending = nunjucks.renderString(example[0], { data: {} });
  assert.match(pending, /Check the patient's record/);
  assert.match(pending, /name="redmoor-registration-error-status" value="done">Mark as done/);
  assert.doesNotMatch(pending, /Marked as done/);

  const done = nunjucks.renderString(example[0], { data: { 'redmoor-registration-error-status': 'done' } });
  assert.match(done, /<strong>Marked as done<\/strong> by Demo User/);
  assert.match(done, /name="redmoor-registration-error-status" value="open">Reset this example/);
  assert.doesNotMatch(done, />Mark as done<\/button>/);

  const reset = nunjucks.renderString(example[0], { data: { 'redmoor-registration-error-status': 'open' } });
  assert.match(reset, />Mark as done<\/button>/);
});

test('patient list ages and matched NHS numbers agree with their records', () => {
  const lists = fs.readdirSync(views).filter((name) => /^registrations-.*\.html$/.test(name));
  for (const list of lists) {
    for (const [row] of readView(list).matchAll(/<tr\b[\s\S]*?<\/tr>/g)) {
      const link = patientLinks(row)[0];
      const age = row.match(/>Age<\/span>\s*([^<]+)/);
      if (!link || !age) continue;

      const target = link.href.endsWith('.html') ? link.href : `${link.href}.html`;
      const page = readView(target);
      const recordAge = page.match(/>Age<\/p>\s*<p[^>]*>\s*([^<]+)/);
      if (recordAge) assert.equal(age[1].trim(), recordAge[1].trim(), `${link.name}'s age`);

      const number = page.match(/>NHS number<\/p>\s*<p[^>]*>\s*([^<]+)/);
      const match = page.match(/This patient is matched to NHS number ([\d ]+)/);
      if (number && match) {
        assert.equal(match[1].trim(), number[1].trim(), `${link.name}'s matched NHS number`);
      }
    }
  }
});

test('new registrations are matched and James retains the visitor scenario', () => {
  const firstPage = readView('registrations-new-1.html');
  const lists = [firstPage, readView('registrations-new-2.html')];
  for (const list of lists) {
    const statuses = [...list.matchAll(/>Matched<\/span>\s*([^<]+)/g)].map((match) => match[1].trim());
    assert.ok(statuses.length > 0);
    assert.ok(statuses.every((status) => status === 'Yes'));
  }
  const james = readView('patient-detail-new-visitors-and-migrants.html');
  assert.match(james, /Patient is arriving from abroad/);
  assert.match(james, /Visitor or migrant registration/);
  assert.match(james, /This patient is matched to NHS number 123 456 7890/);
});

test('only registration information is expanded on patient pages', () => {
  const pages = fs.readdirSync(views).filter((name) => /^patient-detail-.*\.html$/.test(name));
  for (const name of pages) {
    const page = readView(name);
    for (const [, attributes, summary] of page.matchAll(/<details\b([^>]*)>([\s\S]*?)<\/summary>/g)) {
      const isRegistration = summary.includes('Registration information');
      const isOpen = /\bopen\b/.test(attributes);
      assert.equal(isOpen, isRegistration, `${name}: unexpected expanded state`);
    }
  }
});

test('training registration information is not overwritten by unrelated session values', () => {
  const pages = [
    'patient-detail-new.html',
    'patient-detail-new-warning-key-field-changes.html',
    'patient-detail-new-important-information.html',
    'patient-detail-new-transfer.html',
    'patient-detail-new-ex-military.html',
    'patient-detail-new-first-acceptance.html',
    'patient-detail-new-visitors-and-migrants.html',
    'patient-detail-new-dispensing.html'
  ];
  for (const name of pages) {
    const page = readView(name);
    const registration = page.match(/<details class="nhsuk-details nhsuk-expander" open>[\s\S]*?Registration information[\s\S]*?<\/details>/);
    assert.ok(registration, `${name} should open registration information`);
    assert.doesNotMatch(registration[0], /data\['(?:nhs-number|under-18-years|years-old)'\]/);
  }
});

test('dispensing patient details cannot contradict the dispensing flag through session data', () => {
  const page = readView('patient-detail-new-dispensing.html');
  const details = page.match(/<details class="nhsuk-details nhsuk-expander">\s*<summary[^>]*>(?:(?!<\/summary>)[\s\S])*?Dispensing patient[\s\S]*?<\/details>/);
  assert.ok(details);
  assert.match(details[0], /Accepted dispensing patient/);
  assert.doesNotMatch(details[0], /data\['(?:live-over-mile-to-pharmacy|difficulty-traveling|dispensing-eligible|dispensing-accepted)'\]/);
});

test('training patient health card dates agree with their details', () => {
  const firstPage = readView('registrations-new-1.html');
  const journeys = firstPage.match(/<section\b[^>]*aria-labelledby="training-journeys-heading"[\s\S]*?<\/section>/);
  const names = [...journeys[0].matchAll(/<li><strong>([^<]+)<\/strong>/g)].map((match) => match[1]);
  const links = [...patientLinks(firstPage), ...patientLinks(readView('registrations-new-2.html'))];
  let checked = 0;
  for (const name of names) {
    const link = links.find((item) => item.name === name);
    const page = readView(link.href.endsWith('.html') ? link.href : `${link.href}.html`);
    const card = page.match(/European health insurance card details[\s\S]*?<\/details>/);
    if (!card) continue;
    const birthDate = page.match(/>Date of birth<\/p>\s*<p[^>]*>\s*([^<]+)/);
    assert.ok(birthDate, `${name} should have a date of birth`);
    const date = new Date(`${birthDate[1].trim()} 00:00:00 GMT`);
    assert.ok(!Number.isNaN(date.getTime()), `${name} should have a valid date of birth`);
    const formatted = new Intl.DateTimeFormat('en-GB', {
      day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC'
    }).format(date);
    assert.ok(card[0].includes(formatted), `${name}'s health card date should match their details`);
    checked++;
  }
  assert.ok(checked > 0);
});

test('training patient actions carry the selected name to shared journey pages', () => {
  const firstPage = readView('registrations-new-1.html');
  const journeys = firstPage.match(/<section\b[^>]*aria-labelledby="training-journeys-heading"[\s\S]*?<\/section>/);
  const names = [...journeys[0].matchAll(/<li><strong>([^<]+)<\/strong>/g)].map((match) => match[1]);
  const links = [...patientLinks(firstPage), ...patientLinks(readView('registrations-new-2.html'))];
  const layout = readView('_layout.html');

  for (const name of names) {
    const link = links.find((item) => item.name === name);
    assert.ok(link, `No patient link for ${name}`);
    const target = link.href.endsWith('.html') ? link.href : `${link.href}.html`;
    const page = readView(target);
    const actions = [...page.matchAll(/href="((?:process-registration|confirm-approved|under-review-reason|reject-reasons)(?:\?[^"]*)?)"/g)];
    assert.ok(actions.length, `No patient actions for ${name}`);
    for (const [, href] of actions) {
      assert.equal(new URL(href, 'http://localhost/').searchParams.get('redmoor-patient-name'), name);
    }
    assert.ok(layout.includes(`"${name}": "${target.replace(/\.html$/, '')}"`));
  }
});

test('household confirmations link to existing pages for the next step', () => {
  const underReview = readView('confirm-under-review-household.html');
  const approved = readView('confirm-approved-household-3.html');
  assert.match(underReview, /href="household-new-2-under-review-1"/);
  assert.match(approved, /href="registrations-new-1"/);
  assert.match(readView('household-new-2-under-review-1.html'), /Registrations under review/);
  assert.match(readView('registrations-new-1.html'), /New registrations/);
});

test('Redmoor footer links explain when prototype documents are unavailable', () => {
  const layout = readView('_layout.html');
  const information = readView('prototype-information.html');
  assert.match(information, /not available in this training prototype/);
  for (const section of ['terms-of-use', 'cookies', 'privacy-notice', 'accessibility']) {
    assert.ok(layout.includes(`/mpr/redmoor/prototype-information#${section}`));
    assert.ok(information.includes(`id="${section}"`));
  }
});
