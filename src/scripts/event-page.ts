// Shows the event carried by the link and offers it as an iCalendar file or in Google Calendar.

import { encodeIcs, googleCalendarUrl, isLocalDate } from '../lib/calendar.ts';
import { describeEvent } from '../lib/ndef.ts';
import { eventFromHash } from '../lib/tagpages.ts';
import { $ } from './dom.ts';
import { fileName, isApple, offerFile, showDescription } from './tag-page.ts';

const save = $<HTMLAnchorElement>('#save-file');
const google = $<HTMLAnchorElement>('#google-calendar');

// Google Calendar on Android cannot import a file: its link comes first there. An iPhone adds
// the file to its own calendar.
if (!isApple()) {
  save.before(google);
  google.className = 'button primary';
  save.className = 'button secondary';
  save.textContent = 'Télécharger le fichier .ics';
}

function show(): void {
  const event = eventFromHash(location.hash);
  const usable = event?.title.trim() && isLocalDate(event.start) ? event : null;
  showDescription(usable && describeEvent(usable), 'Ce lien est abîmé : événement illisible.');
  offerFile(save, usable && encodeIcs(usable), 'text/calendar', fileName(usable?.title ?? '', 'ics'));
  google.hidden = !usable;
  google.href = usable ? googleCalendarUrl(usable) : '';
}

// A second tag may reuse the open page: only the part after "#" changes then.
window.addEventListener('hashchange', show);
show();
