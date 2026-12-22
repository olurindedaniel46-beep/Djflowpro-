const fs = require('node:fs');
const source = fs.readFileSync('onlinechat.js', 'utf8');
const securityDoc = fs.readFileSync('CHAT-SECURITY-STATUS.md', 'utf8');
const appSource = fs.readFileSync('index.html', 'utf8');

const worker = fs.readFileSync('chat-worker/worker.js', 'utf8');
const rules = JSON.parse(fs.readFileSync('firebase.database.rules.json', 'utf8'));

const checks = [
  ['Browser chat uses the separate Cloudflare API', /function ocApiRequest\\(/.test(source) && source.includes('/v1/action')],
  ['Browser does not write directly to Firebase', !/fetch\\([^\\n]*\\.json\\?auth=/.test(source) && !/ocDb\\('(PATCH|PUT|POST|DELETE)'/.test(source)],
  ['Registration uses the trusted profile endpoint', /ocApiRequest\\('\\/v1\\/profile','POST'/.test(source)],
  ['Friend requests use a server action', /ocApiAction\\('friend\\.request'/.test(source)],
  ['Friend acceptance uses a server action', /ocApiAction\\('friend\\.accept'/.test(source)],
  ['Friend decline uses a server action', /ocApiAction\\('friend\\.decline'/.test(source)],
  ['Group creation uses a server action', /ocApiAction\\('group\\.create'/.test(source)],
  ['Message sending uses a server action', /ocApiAction\\('message\\.send'/.test(source)],
  ['Presence writes use a server action', /ocApiAction\\('presence\\.update'/.test(source)],
  ['Chat API URL can be configured in Server settings', /id="ocChatApi"/.test(source)],
  ['Worker verifies Firebase ID tokens', /accounts:lookup/.test(worker)],
  ['Worker keeps service-account JSON server-side', /FIREBASE_SERVICE_ACCOUNT_JSON/.test(worker) && !/BEGIN PRIVATE KEY/.test(source)],
  ['Worker checks chat membership before reading messages', /await member\\(env,token,parts\\[1\\],user\\.uid\\)/.test(worker)],
  ['Worker checks chat membership before sending messages', /a==="message\\.send"[\\s\\S]*?await member\\(env,t,id,me\\)/.test(worker)],
  ['Worker requires friendship before direct messaging', /Friendship is required|accepted friendship/.test(worker)],
  ['Worker requires friendship before adding group members', /accepted your friend request/.test(worker)],
  ['Worker has no arbitrary database-path proxy', /Unsupported chat action/.test(worker) && /This data is not available to your account/.test(worker)],
  ['Firebase rules remain deny-all', rules.rules[".read"]===false && rules.rules[".write"]===false],
  ['Contact matching limitation is disclosed to users', source.includes('Phone contact matching requires verified phone-number setup.')],
  ['Notification limitation is disclosed to users', source.includes('Notifications work while the app/browser can run.')],
  ['Chat list rows have an open handler', /function ocOpenRow\\(/.test(source)],
  ['Public community chat stays hidden pending membership enforcement', /Public community chat is intentionally hidden until server-side membership and moderation checks exist/.test(source)],
  ['Admin role cannot be self-claimed from the browser', /Admin claiming is disabled until trusted server-side identity verification is installed/.test(source) && !/onclick="ocClaimAdmin\\(\\)"/.test(source)],
  ['Release notes explicitly prohibit public Firebase rules', /Do not solve this by enabling public access or broad authenticated writes/.test(securityDoc)],
  ['Release notes require two-account authorization tests', /Test with two separate test accounts/.test(securityDoc)],
  ['No service-account private key is embedded in browser source', !/BEGIN PRIVATE KEY|private_key\\s*[:=]/i.test(source + appSource)]
];;

let failed = false;
for (const [label, passed] of checks) {
  console.log((passed ? 'PASS' : 'FAIL') + ' - ' + label);
  if (!passed) failed = true;
}
if (failed) process.exit(1);

console.log('NOTE - These are source smoke checks only. They do not prove Firebase rules, authorization, privacy, or live browser behavior are secure.');
