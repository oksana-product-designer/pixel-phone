// Sends the next work events to the pixel clock from the owner's Google account.
// Only titles, start times and reminder times leave Google. The script can read events but not change them.
//   setup   makes a key, starts sending every 10 minutes, prints a code for Netlify
//   stop    stops sending and deletes the key
const CLOCK = 'https://CLOCK-ADDRESS'; // the clock's address. Never commit the real one

function setup() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('key')) props.setProperty('key', Utilities.getUuid() + Utilities.getUuid());
  removeTimer();
  ScriptApp.newTrigger('send').timeBased().everyMinutes(10).create();
  const hash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, props.getProperty('key'));
  console.log('Code for the clock (safe to share, it is not the key): ' + hash.map(b => ('0' + (b & 255).toString(16)).slice(-2)).join(''));
  console.log('Upcoming events found: ' + upcoming().length);
}

function stop() {
  removeTimer();
  PropertiesService.getScriptProperties().deleteProperty('key');
}

function removeTimer() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
}

function send() {
  const key = PropertiesService.getScriptProperties().getProperty('key');
  const r = UrlFetchApp.fetch(CLOCK + '/api/work-calendar', {
    method: 'post', contentType: 'application/json', headers: { Authorization: 'Bearer ' + key },
    payload: JSON.stringify({ events: upcoming() }), muteHttpExceptions: true, followRedirects: false,
  });
  console.log('The clock answered ' + r.getResponseCode()); // 204 is success, 401 means the code is not in Netlify yet
}

function upcoming() {
  const now = Date.now();
  const r = Calendar.Events.list('primary', {
    timeMin: new Date(now).toISOString(), timeMax: new Date(now + 40 * 3600e3).toISOString(),
    singleEvents: true, orderBy: 'startTime', maxResults: 100, eventTypes: ['default', 'fromGmail', 'outOfOffice'], // the owner's lunch is an out-of-office event
  });
  return pick(r.items || [], r.defaultReminders || [], now);
}

// Skips all-day, declined and already started events, and keeps three fields
function pick(items, defaults, now) {
  return items
    .filter(e => e.start && e.start.dateTime && e.status !== 'cancelled' && Date.parse(e.start.dateTime) > now)
    .filter(e => !(e.attendees || []).some(a => a.self && a.responseStatus === 'declined'))
    .slice(0, 30)
    .map(e => {
      const start = Date.parse(e.start.dateTime), own = e.reminders || {};
      const list = (own.useDefault ? defaults : own.overrides || []).filter(r => r.method === 'popup');
      return { title: e.summary || '', start, reminders: list.map(r => start - r.minutes * 60e3) };
    });
}
