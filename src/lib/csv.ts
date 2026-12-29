import type { SavedContact } from './types';

function escapeCsvCell(value: string): string {
  // Guard against CSV formula injection in spreadsheet apps while keeping readable text.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function contactsToCsv(contacts: SavedContact[]): string {
  const headers = [
    'Full Name',
    'Title',
    'Company',
    'Location',
    'Primary Email',
    'All Emails',
    'Phones',
    'LinkedIn URL',
    'Source',
    'Status',
    'Notes',
    'Saved At',
  ];

  const rows = contacts.map((c) => {
    const emails = c.enrichment?.emails.map((e) => e.address) ?? [];
    const primaryEmail = emails[0] ?? '';
    const phones = c.enrichment?.phones ?? [];
    const source = c.enrichment
      ? c.enrichment.isDemo
        ? `${c.enrichment.provider} (demo)`
        : c.enrichment.provider
      : 'profile-only';
    return [
      c.fullName,
      c.title,
      c.company,
      c.location,
      primaryEmail,
      emails.join('; '),
      phones.join('; '),
      c.linkedinUrl,
      source,
      c.status,
      c.notes,
      c.savedAt,
    ]
      .map((cell) => escapeCsvCell(String(cell ?? '')))
      .join(',');
  });

  return [headers.join(','), ...rows].join('\r\n');
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
