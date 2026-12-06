import { getPlayfulReminderQuestion } from '../services/antiScrollReminder';

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

export function runAntiScrollTests() {
  console.log('Running Anti-Scroll Reminder tests...');

  // 1. Playful question reminder tests
  const msgQ = getPlayfulReminderQuestion('Message someone');
  assert(msgQ === 'Did you send that message, or did you get lost in the scroll?', `Expected message question, got "${msgQ}"`);

  const postQ = getPlayfulReminderQuestion('Post something');
  assert(postQ === 'Did you post what you came for, or did the feed trap you?', `Expected post question, got "${postQ}"`);

  const checkQ = getPlayfulReminderQuestion('Check something specific');
  assert(checkQ === 'Did you check what you needed, or did the algorithm win?', `Expected check question, got "${checkQ}"`);

  const justQ = getPlayfulReminderQuestion('Just checking');
  assert(justQ === 'Still "just checking", or did the void suck you in?', `Expected just checking question, got "${justQ}"`);

  const emptyQ = getPlayfulReminderQuestion('');
  assert(emptyQ === 'Did you do what you came for, or did the feed trap you?', `Expected fallback question, got "${emptyQ}"`);

  const customQ = getPlayfulReminderQuestion('Reply to boss');
  assert(customQ.includes('Did you actually do what you came for'), `Expected custom fallback question, got "${customQ}"`);

  console.log('All Anti-Scroll Reminder question tests passed successfully!');
}

runAntiScrollTests();
