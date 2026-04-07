export function splitOrderNotes(notes = '') {
  return String(notes || '')
    .split('|')
    .map((segment) => segment.trim())
    .filter(Boolean);
}

export function readNoteSegment(notes = '', label) {
  const segment = splitOrderNotes(notes).find((part) => part.startsWith(`${label}:`));
  return segment ? segment.replace(`${label}:`, '').trim() : '';
}
