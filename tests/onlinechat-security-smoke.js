const fs=require('node:fs');
const source=fs.readFileSync('onlinechat.js','utf8');
const securityDoc=fs.readFileSync('CHAT-SECURITY-STATUS.md','utf8');
const app=fs.readFileSync('index.html','utf8');
const auth=fs.readFileSync('app-auth.js','utf8');
const worker=fs.readFileSync('chat-worker/worker.js','utf8');
const rules=JSON.parse(fs.readFileSync('firebase.database.rules.json','utf8'));
const checks=[
 ['Browser chat uses the separate Cloudflare API',source.includes('async function ocApiRequest(')&&source.includes('/v1/action')],
 ['Browser has no direct Firebase REST writes',!source.includes('.json?auth=')&&!source.includes("ocDb('PATCH'")&&!source.includes("ocDb('PUT'")&&!source.includes("ocDb('POST'")],
 ['Registration uses the trusted profile endpoint',source.includes("ocApiRequest('/v1/profile','POST'")],
 ['Friend requests use server actions',source.includes("ocApiAction('friend.request'")],
 ['Friend acceptance uses a server action',source.includes("ocApiAction('friend.accept'")],
 ['Friend decline uses a server action',source.includes("ocApiAction('friend.decline'")],
 ['Group creation uses a server action',source.includes("ocApiAction('group.create'")],
 ['Message sending uses a server action',source.includes("ocApiAction('message.send'")],
 ['Presence writes use a server action',source.includes("ocApiAction('presence.update'")],
 ['Server settings are hidden from ordinary users',!source.includes('Server settings')&&!source.includes('ocOpenSetup')&&!source.includes('ocSaveSetup')],
 ['Fresh installs receive the project chat connection settings automatically',source.includes("chatApi:'https://wandering-darkness-46f6djflowpro-chat-api.olurindedaniel46.workers.dev'")],
 ['Previously saved Firebase web config is restored on the phone',source.includes("localStorage.getItem('djflow_fb')")&&source.includes('Object.assign({},ocDefaultFirebaseConfig')],
 ['The official Chat Worker URL remains fixed',source.includes('ocCfg.chatApi=ocDefaultFirebaseConfig.chatApi')],
 ['Firebase API key and referrer errors have specific explanations',source.includes('API_KEY_HTTP_REFERRER_BLOCKED')&&source.includes('API_KEY_SERVICE_BLOCKED')&&source.includes('API_KEY_INVALID')],
 ['Sign-in retries the bundled key when the saved key is rejected',source.includes('ocDefaultFirebaseConfig.apiKey')&&source.includes('ocCfg.apiKey=apiKey')],
 ['App-wide registration makes the username optional and auto-generates one',auth.includes('function appAuthMakeUsername(name)')&&auth.includes('ocSession&&ocSession.uid')&&auth.includes('appAuthUsername')],
 ['One app-wide account gate is present',app.includes('id="appAuthGate"')&&app.includes('src="app-auth.js"')],
 ['Online Chat has no separate auth or profile screens',!source.includes('id="ocAuthView"')&&!source.includes('id="ocProfileView"')],
 ['Chat navigation safely skips removed auth/profile elements',source.includes('if(el)el.style.display')],
 ['Online Chat uses the shared app sign-out',source.includes("if(typeof appSignOut==='function'){appSignOut();return}")],
 ['Usernames allow dots, hyphens and underscores up to 30 characters',auth.includes('{0,29}')&&worker.includes('{0,29}')],
 ['Worker verifies Firebase ID tokens',worker.includes('accounts:lookup')],
 ['Worker keeps the service-account credential server-side',worker.includes('FIREBASE_SERVICE_ACCOUNT_JSON')&&!source.includes('BEGIN PRIVATE KEY')],
 ['Worker checks membership before message reads',worker.includes('await member(env,token,parts[1],user.uid)')],
 ['Worker checks membership before message sends',worker.includes('a==="message.send"')&&worker.includes('await member(env,t,id,me)')],
 ['Worker requires friendship before direct messaging',worker.includes('Friendship is required')],
 ['Worker requires friendship before adding group members',worker.includes('accepted your friend request')],
 ['Worker restricts database reads to explicit paths',worker.includes('This data is not available to your account')],
 ['Firebase rules remain deny-all',rules.rules[".read"]===false&&rules.rules[".write"]===false],
 ['Contact matching limitation is disclosed to users',source.includes('Phone contact matching requires verified phone-number setup.')],
 ['Notification limitation is disclosed to users',source.includes('Notifications work while the app/browser can run.')],
 ['Chat list rows have an open handler',source.includes('function ocOpenRow(')],
 ['Public community chat stays hidden pending membership enforcement',source.includes('Public community chat is intentionally hidden until server-side membership and moderation checks exist')],
 ['Admin role cannot be self-claimed from the browser',source.includes('Admin claiming is disabled until trusted server-side identity verification is installed')&&!source.includes('onclick="ocClaimAdmin()"')],
 ['Release notes prohibit public Firebase rules',securityDoc.includes('Never solve permission errors by enabling public reads/writes or broad authenticated access')],
 ['Release notes require two-account authorization tests',securityDoc.includes('two-account end-to-end tests')],
 ['No service-account private key is embedded in frontend',!(/BEGIN PRIVATE KEY|private_key\\s*[:=]/i.test(source+app+auth))]
];
let failed=false;for(const [name,ok] of checks){console.log((ok?'PASS':'FAIL')+' - '+name);if(!ok)failed=true}
if(failed)process.exit(1);
console.log('NOTE - Source smoke checks do not prove live Firebase authorization or two-account behavior.');
