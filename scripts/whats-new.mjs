// Shared by the "What's new" poster and its test (no Firebase imports).

export const ANNOUNCER = { uid: 'family-games', name: 'Family Games' };

/** Returns the note as { id, text } or throws a readable error. */
export function checkNote(note) {
  if (!note || typeof note !== 'object') throw new Error('whats-new.json must be an object');
  const { id, text } = note;
  if (typeof id !== 'string' || !id.trim()) throw new Error('whats-new.json needs an "id" (e.g. the date)');
  if (typeof text !== 'string' || !text.trim()) throw new Error('whats-new.json needs a "text"');
  if (text.length > 1000) throw new Error(`whats-new.json "text" is ${text.length} characters; the chat allows 1000`);
  return { id: id.trim(), text: text.trim() };
}

/** True when this note hasn't been posted yet. */
export function isNew(note, lastPostedId) {
  return note.id !== lastPostedId;
}
