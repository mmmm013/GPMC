/* Made-up mail and calendar for local tests (TRUDAZE_DEMO=1, never in production).
   Names are examples only. */
const sent = [];
export const demoSent = sent;

function at(daysFromNow, hour, minute = 0) {
  const d = new Date(); d.setDate(d.getDate() + daysFromNow); d.setHours(hour, minute, 0, 0); return d.toISOString();
}
function ago(hours) { return new Date(Date.now() - hours * 36e5).toISOString(); }

export function demoInbox(provider) {
  if (provider === 'microsoft') return [
    { id: 'm1', thread: 't1', subject: 'Meeting this week', preview: 'Hi Greg, can we meet Wednesday? 9 or 10 works for me. Let me know which.', fromName: 'Caden Brooks', fromEmail: 'caden@example.com', when: ago(20), unread: true, headers: {} },
    { id: 'm2', thread: 't2', subject: 'Please confirm your appointment', preview: 'This is Dr. Patel\'s office. Please confirm your appointment on Thursday at 2:30 PM. Reply yes to confirm.', fromName: 'Dr. Patel\'s Office', fromEmail: 'frontdesk@patelclinic.example', when: ago(5), unread: true, headers: {} },
    { id: 'm3', thread: 't3', subject: 'Your weekly deals', preview: 'Save 20% this weekend only', fromName: 'Big Store', fromEmail: 'deals@bigstore.example', when: ago(2), unread: true, headers: { 'list-unsubscribe': '<mailto:x@example.com>' } },
    { id: 'm4', thread: 't4', subject: 'Your bill is ready', preview: 'Your statement is available.', fromName: 'City Water', fromEmail: 'no-reply@citywater.example', when: ago(9), unread: true, headers: {} },
  ];
  return [
    { id: 'g1', thread: 'gt1', subject: 'Photos from Sunday', preview: 'Did you get the photos I sent? There are a few good ones from the lake.', fromName: 'Sam Ortiz', fromEmail: 'sam@example.com', when: ago(30), unread: false, headers: {} },
  ];
}

export function demoEvents(provider) {
  if (provider === 'microsoft') return [
    { id: 'e1', title: 'Studio call', allDay: false, start: at(0, 15), where: 'Phone', organizer: { name: 'Caden Brooks', email: 'caden@example.com' }, attendees: [] },
  ];
  return [
    { id: 'e2', title: 'Dinner with Jo', allDay: false, start: at(1, 18), where: 'Rosie\'s', organizer: { name: 'Jo Miller', email: 'jo@example.com' }, attendees: [] },
  ];
}

export function demoOriginal(messageId) {
  const all = [...demoInbox('microsoft'), ...demoInbox('google')];
  const m = all.find((x) => x.id === messageId);
  return m ? { subject: m.subject, fromEmail: m.fromEmail, fromName: m.fromName } : null;
}
