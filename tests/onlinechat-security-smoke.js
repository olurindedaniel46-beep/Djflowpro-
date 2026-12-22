const fs = require('node:fs');
const source = fs.readFileSync('onlinechat.js', 'utf8');

const checks = [
  ['Firebase REST calls include the signed-in ID token', /\.json\?auth='\+encodeURIComponent\(token\)/.test(source)],
  ['Profile records are written under the current UID', /upd\['profiles\/\'\+uid\]/.test(source)],
  ['Private profile records are written under the current UID', /upd\['private\/\'\+uid\]/.test(source)],
  ['Friend request send flow exists', /async function ocSendFriendRequest\(/.test(source)],
  ['Friend request acceptance flow exists', /async function ocAcceptFriend\(/.test(source)],
  ['Friend request decline flow exists', /async function ocDeclineFriend\(/.test(source)],
  ['DJ discovery flow exists', /async function ocDiscoverDjs\(/.test(source)],
  ['Contact matching limitation is disclosed to users', source.includes('Phone contact matching requires verified phone-number setup.')],
  ['Notification limitation is disclosed to users', source.includes('Notifications work while the app/browser can run.')],
  ['Chat list rows have an open handler', /function ocOpenRow\(/.test(source)],
  ['Public community chat stays hidden pending membership enforcement', /Public community chat is intentionally hidden until server-side membership and moderation checks exist/.test(source)],
  ['Admin role cannot be self-claimed from the browser', /Admin claiming is disabled until trusted server-side identity verification is installed/.test(source) && !/onclick="ocClaimAdmin\(\)"/.test(source)],
  ['Permission errors do not tell users to make Firebase rules public', /The database is locked intentionally; do not make Firebase rules public/.test(source)]
];

let failed = false;
for (const [label, passed] of checks) {
  console.log((passed ? 'PASS' : 'FAIL') + ' - ' + label);
  if (!passed) failed = true;
}
if (failed) process.exit(1);

console.log('NOTE - These are source smoke checks only. They do not prove Firebase rules, authorization, privacy, or live browser behavior are secure.');
