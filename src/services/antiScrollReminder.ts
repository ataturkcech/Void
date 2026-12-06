/**
 * Helper to generate playful, cheeky reminder questions based on
 * the user's intended task selected when opening the app.
 */
export function getPlayfulReminderQuestion(intention?: string): string {
  const clean = (intention || '').trim().toLowerCase();
  if (!clean) {
    return 'Did you do what you came for, or did the feed trap you?';
  }
  if (clean.includes('message')) {
    return 'Did you send that message, or did you get lost in the scroll?';
  }
  if (clean.includes('post')) {
    return 'Did you post what you came for, or did the feed trap you?';
  }
  if (clean.includes('check') && !clean.includes('just')) {
    return 'Did you check what you needed, or did the algorithm win?';
  }
  if (clean.includes('just') || clean.includes('scroll')) {
    return 'Still "just checking", or did the void suck you in?';
  }
  if (clean.includes('watch') || clean.includes('video')) {
    return 'Was that really just one video, or did you get stuck in the loop?';
  }
  if (clean.includes('search')) {
    return 'Did you find what you searched for, or did you get lost here?';
  }
  return 'Did you actually do what you came for, or did the feed win?';
}
