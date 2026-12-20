const fs = require('node:fs');
const source = fs.readFileSync('onlinechat.js', 'utf8');

const checks = [
  ['Firebase ID token is used for authenticated database requests', /auth=\'\+encodeURIComponent\(token\)/.test(source)],
  ['Private profile path is scoped by the signed-in UID', /private\/\'\+ocSession\.uid/.test(source)],
  ['Friend request code exists', /async function ocSendFriendRequest\(/.test(source)],
  ['Friend acceptance code exists', /async function ocAcceptFriend\(/.test(source)],
  ['Friend decline code exists', /async function ocDeclineFriend\(/.test(source)],
  ['No client-side phone contact matching is falsely implemented', /Phone contact matching requires verification|contact matching requires verification/i.test(source)]
];

let failed = false;
for (const [label, passed] of checks) {
  console.log((passed ? 'PASS' : 'FAIL') + ' - ' + label);
  if (!passed) failed = true;
}
if (failed) process.exit(1);
