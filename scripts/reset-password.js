#!/usr/bin/env node
// Reset a Pawlog user's password without touching any other data.
//
// Usage:
//   node scripts/reset-password.js                     # interactive
//   node scripts/reset-password.js <username>          # prompt for password
//   node scripts/reset-password.js <username> <pw>     # one-liner (avoid: appears in shell history)
//   node scripts/reset-password.js --list              # list usernames
//
// Safe to run while the server is up — better-sqlite3 + WAL mode allow
// concurrent writes. The user's existing session cookie remains valid until
// it expires (1 hour by default); only the password hash is updated.

const path = require('path');
const readline = require('readline');

process.chdir(path.join(__dirname, '..'));
const auth = require('../auth');

function prompt(question, { silent = false } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    if (silent) {
      // Mask input by intercepting writes.
      const origWrite = rl._writeToOutput;
      rl._writeToOutput = function (str) {
        if (str.includes(question)) return origWrite.call(this, str);
        origWrite.call(this, '');
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (silent) process.stdout.write('\n');
      resolve(answer);
    });
  });
}

async function main() {
  const argv = process.argv.slice(2);

  if (argv.includes('--list') || argv.includes('-l')) {
    const users = auth.listUsernames();
    if (users.length === 0) {
      console.log('No users found. Run /setup in the app to create one.');
    } else {
      console.log('Users:');
      for (const u of users) console.log('  - ' + u);
    }
    return;
  }

  let username = argv[0];
  let newPassword = argv[1];

  if (!username) {
    const users = auth.listUsernames();
    if (users.length === 0) {
      console.error('No users found. Run /setup in the app to create one.');
      process.exit(1);
    }
    if (users.length === 1) {
      username = users[0];
      console.log(`Resetting password for: ${username}`);
    } else {
      console.log('Multiple users found:');
      for (const u of users) console.log('  - ' + u);
      username = (await prompt('Username: ')).trim();
    }
  }

  if (!newPassword) {
    const pw1 = await prompt('New password (min 8 chars): ', { silent: true });
    const pw2 = await prompt('Confirm new password: ', { silent: true });
    if (pw1 !== pw2) {
      console.error('Passwords do not match.');
      process.exit(1);
    }
    newPassword = pw1;
  }

  try {
    await auth.resetPasswordUnchecked(username, newPassword);
    console.log(`Password updated for "${username}".`);
    console.log('Existing sessions remain valid until they expire (or restart the server to clear in-memory sessions).');
  } catch (err) {
    console.error('Failed:', err.message);
    process.exit(1);
  }
}

main();
