// Shows the contact carried by the link and offers it as a vCard file.

import { describeContact } from '../lib/ndef.ts';
import { encodeVcard } from '../lib/payloads.ts';
import { contactFromHash } from '../lib/tagpages.ts';
import { $ } from './dom.ts';
import { fileName, offerFile, showDescription } from './tag-page.ts';

const save = $<HTMLAnchorElement>('#save-file');

function show(): void {
  const contact = contactFromHash(location.hash);
  const usable = contact?.name.trim() ? contact : null;
  showDescription(usable && describeContact(usable), 'Ce lien est abîmé : contact illisible.');
  offerFile(save, usable && encodeVcard(usable), 'text/vcard', fileName(usable?.name ?? '', 'vcf'));
}

// A second tag may reuse the open page: only the part after "#" changes then.
window.addEventListener('hashchange', show);
show();
