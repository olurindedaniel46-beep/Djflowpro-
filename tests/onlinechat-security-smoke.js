const fs = require('node:fs');
const source = fs.readFileSync('onlinechat.js', 'utf8');

const checks = [
  ['Authenticated database requests attach the Firebase ID token', source.includes("?auth='+encodeURIComponent(token)")],
  ['Private profile data is written under the signed-in UID', source.includes("upd['private/'+uid]")],
  ['Friend request handler is present', source.includes('async function ocSendFriendRequest(')],
  ['Friend acceptance handler is present', source.includes('async function ocAcceptFriend(')],
  ['Friend decline handler is present', source.includes('async function ocDeclineFriend(')],
  ['Contact matching is honestly marked as requiring verified phone setup', source.includes('Phone contact matching requires verified phone-number setup.')]
];

let failed = false;
for (const [label, passed] of checks) {
  console.log((passed ? 'PASS' : 'FAIL') + ' - ' + label);
  if (!passed) failed = true;
}
if (failed) process.exit(1);
