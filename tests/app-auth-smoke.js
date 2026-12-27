const fs=require('node:fs');
const app=fs.readFileSync('index.html','utf8');
const auth=fs.readFileSync('app-auth.js','utf8');
const chat=fs.readFileSync('onlinechat.js','utf8');
const checks=[
 ['App-wide sign-in gate exists',app.includes('id="appAuthGate"')],
 ['App-wide auth script is loaded',app.includes('src="app-auth.js"')],
 ['Registration and sign-in share Firebase auth helpers',auth.includes("ocAuthCall('signUp'")&&auth.includes("ocAuthCall('signInWithPassword'")],
 ['Chat no longer renders a separate sign-in or registration screen',!chat.includes('id="ocAuthView"')&&!chat.includes('id="ocProfileView"')],
 ['Chat reuses the app session',chat.includes("localStorage.getItem('djflow_session')")&&chat.includes('async function ocGetToken()')],
 ['Chat sign-out signs out of the whole app',chat.includes("if(typeof appSignOut==='function'){appSignOut();return}")],
 ['App account provides global sign-out',auth.includes('function appSignOut()')],
 ['Registration creates the server-side DJ profile',auth.includes('await ocCreateProfile(name,username,phone,ocSession.email)')],
 ['Username is optional and auto-generated from name plus account ID',auth.includes('function appAuthMakeUsername(name)')&&auth.includes("||'dj'")&&auth.includes('ocSession&&ocSession.uid')],
 ['Usernames accept letters, numbers, dots, hyphens and underscores',auth.includes("/^[a-z0-9][a-z0-9._-]{0,29}$/")],
 
 ['Existing offline music storage remains in place',app.includes("indexedDB.open('djflow_db',1)")],
 ['No service-account private key is added to frontend',!(/BEGIN PRIVATE KEY/.test(app+auth+chat))]
];
let failed=false;for(const [name,ok] of checks){console.log((ok?'PASS':'FAIL')+' - '+name);if(!ok)failed=true}
if(failed)process.exit(1);
