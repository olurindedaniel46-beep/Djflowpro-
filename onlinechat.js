/* onlinechat.js - Online DJ Chat for DJ Flow Pro (Firebase free plan) */

let ocCfg=null;
let ocSession=null;
let ocToken='';
let ocTokenExp=0;
let ocProfile=null;
let ocAdmin=null;
let ocView='';
let ocMode='login';
let ocCurrent=null;
let ocMsgs=[];
let ocShown=new Set();
let ocLastTs=0;
let ocTick=0;
let ocPollCount=0;
let ocChats=[];
let ocNotifyEnabled=false;
let ocPresenceTimer=null;

try{ocCfg=JSON.parse(localStorage.getItem('djflow_fb')||'null')}catch(e){}
try{ocSession=JSON.parse(localStorage.getItem('djflow_session')||'null')}catch(e){}

function ocEl(id){return document.getElementById(id)}
function ocNote(t){const e=ocEl('ocNote');if(e)e.textContent=t||''}

function ocShow(view){
 ocView=view;
 ['Setup','Auth','Profile','List','Chat'].forEach(v=>{
  ocEl('oc'+v+'View').style.display=(v.toLowerCase()===view)?'block':'none';
 });
 ocNote('');
}

function ocFail(e){
 if(!navigator.onLine)return 'You are offline. Online chat needs internet.';
 if(e&&e.name==='TypeError')return 'Could not reach the server. Check your internet and the databaseURL in Server settings.';
 return (e&&e.message)||'Something went wrong.';
}

function ocAuthErr(data){
 const m=(data&&data.error&&data.error.message)||'';
 if(/EMAIL_EXISTS/.test(m))return 'That email is already registered. Try signing in.';
 if(/INVALID_EMAIL/.test(m))return 'That email does not look right.';
 if(/WEAK_PASSWORD/.test(m))return 'Password must be at least 6 characters.';
 if(/EMAIL_NOT_FOUND|INVALID_PASSWORD|INVALID_LOGIN_CREDENTIALS/.test(m))return 'Wrong email or password.';
 if(/TOO_MANY_ATTEMPTS/.test(m))return 'Too many tries. Wait a few minutes and try again.';
 if(/OPERATION_NOT_ALLOWED/.test(m))return 'Email/Password sign-in is not turned on in Firebase (Authentication, Sign-in method).';
 if(/API key not valid|API_KEY_INVALID/i.test(m))return 'The apiKey is not valid. Check Server settings.';
 return m?('Sign-in problem: '+m):'Something went wrong. Check your internet.';
}

/* ---------- Firebase sign-in (REST) ---------- */
async function ocAuthCall(endpoint,body){
 const res=await fetch(
  'https://identitytoolkit.googleapis.com/v1/accounts:'+endpoint+'?key='+encodeURIComponent(ocCfg.apiKey),
  {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}
 );
 const data=await res.json().catch(()=>({}));
 if(!res.ok)throw new Error(ocAuthErr(data));
 return data;
}

function ocSaveSession(){
 try{localStorage.setItem('djflow_session',JSON.stringify(ocSession))}catch(e){}
}

function ocSetSession(data){
 ocToken=data.idToken;
 ocTokenExp=Date.now()+Number(data.expiresIn||3600)*1000;
 ocSession={uid:data.localId,refresh:data.refreshToken,email:data.email||''};
 ocSaveSession();
}

async function ocRefresh(){
 const res=await fetch(
  'https://securetoken.googleapis.com/v1/token?key='+encodeURIComponent(ocCfg.apiKey),
  {
   method:'POST',
   headers:{'Content-Type':'application/x-www-form-urlencoded'},
   body:'grant_type=refresh_token&refresh_token='+encodeURIComponent(ocSession.refresh)
  }
 );
 const data=await res.json().catch(()=>({}));
 if(!res.ok)throw new Error('Your session ended. Please sign in again.');
 ocToken=data.id_token;
 ocTokenExp=Date.now()+Number(data.expires_in||3600)*1000;
 ocSession.refresh=data.refresh_token||ocSession.refresh;
 ocSession.uid=data.user_id||ocSession.uid;
 ocSaveSession();
}

async function ocGetToken(){
 if(!ocSession)throw new Error('Please sign in.');
 if(!ocToken||Date.now()>ocTokenExp-120000)await ocRefresh();
 return ocToken;
}

/* ---------- Database (REST) ---------- */
async function ocDb(method,path,body,query){
 if(method!=='GET')throw new Error('Direct database writes are disabled; use the secure chat API.');
 const base=(ocCfg.chatApi||'').replace(/\/+$/,'');if(!base)throw new Error('Secure Chat API URL is missing. Open Server settings.');
 const token=await ocGetToken();const r=await fetch(base+'/v1/data?path='+encodeURIComponent(path),{headers:{Authorization:'Bearer '+token}});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Chat server request failed.');return d;
 /* legacy direct Firebase access intentionally removed */
 /*
 const token=await ocGetToken();
 let url=ocCfg.dbUrl+'/'+path+'.json?auth='+encodeURIComponent(token);
 if(query)url+='&'+query;
 const opts={method:method};
 if(body!==undefined){
  opts.headers={'Content-Type':'application/json'};
  opts.body=JSON.stringify(body);
 }
 const res=await fetch(url,opts);
 const data=await res.json().catch(()=>null);
 if(!res.ok){
  const msg=(data&&data.error)||'';
  const err=new Error(
   (res.status===401||/permission/i.test(msg))
    ?'Chat access is still being secured. The database is locked intentionally; do not make Firebase rules public. The secure chat server must be connected first.'
    :'Server error ('+res.status+'). '+msg
  );
  err.status=res.status;
  throw err;
 }
 return data;
}

async function ocPublicGet(path){
 const base=(ocCfg.chatApi||'').replace(/\/+$/,'');if(!base)throw new Error('Secure Chat API URL is missing.');const token=await ocGetToken();
 const parts=path.split('/');if(parts[0]==='usernames'){const r=await fetch(base+'/v1/djs?username='+encodeURIComponent(parts[1]),{headers:{Authorization:'Bearer '+token}});const d=await r.json();if(!r.ok)throw new Error(d.error||'DJ lookup failed.');return d.dj?d.dj.uid:null;}
 if(parts[0]==='profiles'&&parts[1]){const r=await fetch(base+'/v1/data?path='+encodeURIComponent(path),{headers:{Authorization:'Bearer '+token}});const d=await r.json();if(!r.ok)throw new Error(d.error||'Profile lookup failed.');return d;}
 throw new Error('Unsupported public lookup.');
}
/*
 const res=await fetch(ocCfg.dbUrl+'/'+path+'.json');
 if(!res.ok)throw new Error('Could not check the username. Check the rules and Server settings.');
 return await res.json();
}


async function ocApiRequest(route,method='GET',body){
 const base=(ocCfg.chatApi||'').replace(/\\/+$/,'');if(!base)throw new Error('Secure Chat API URL is missing. Open Server settings.');
 const token=await ocGetToken(),r=await fetch(base+route,{method,headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Chat server request failed.');return d;
}
async function ocApiAction(action,payload){return ocApiRequest('/v1/action','POST',{action,payload});}
async function ocApiProfile(){return ocApiRequest('/v1/profile');}
async function ocApiDirectory(){return (await ocApiRequest('/v1/directory')).djs||[];}

function ocDmId(a,b){
 return 'dm_'+[a,b].sort().join('_');
}

/* ---------- Build the page ---------- */
function buildOnlinePage(){
 const style=document.createElement('style');
 style.textContent=`
  .octabs{display:flex;gap:6px;margin-bottom:8px}
  .octabs button{
   background:#2f3a5c;color:white;font-weight:normal;
   padding:8px 14px;border-radius:16px;font-size:14px
  }
  .octabs button.active{background:#42e8c5;color:#10121b;font-weight:bold}
  .ocerr{color:#ffb86b;font-size:13px;min-height:18px;margin:6px 0}
  .ocmsgs{
   height:52vh;overflow-y:auto;
   display:flex;flex-direction:column;gap:6px;padding:8px;
   background:#10121b;border:1px solid #343a53;border-radius:12px
  }
  .ocemoji{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0;padding:8px;background:#191c2b;border-radius:10px}
  .ocemoji button{padding:6px 8px;background:#2f3a5c;color:white;font-size:19px}
  .ocstatus{font-size:11px;color:#42e8c5}
 `;
 document.head.append(style);

 const page=document.createElement('section');
 page.className='page';
 page.id='page-online';
 page.innerHTML=`
  <div class="chattop">
   <h2>🌍 Online DJ Chat</h2>
   <button onclick="ocBackToDJ()">← Flow</button>
  </div>
  <p id="ocNote" class="ocerr"></p>

  <div id="ocSetupView" style="display:none">
   <div class="chatbox">
    <h3 style="margin-top:0">Connect to the chat server</h3>
    <p style="font-size:13px;color:#aeb5ca">Paste the two values from your Firebase web app: the apiKey and the databaseURL.</p>
    <input id="ocApiKey" placeholder="apiKey (starts with AIza...)" autocapitalize="none">
    <input id="ocDbUrl" placeholder="databaseURL (https://...)" autocapitalize="none">
    <input id="ocChatApi" placeholder="Chat API URL (Cloudflare Worker URL)" autocapitalize="none">
    <button onclick="ocSaveSetup()">Save and continue</button>
    <p id="ocSetupMsg" class="ocerr"></p>
    <button id="ocSetupBack" onclick="ocShow('auth')" style="display:none;background:#2f3a5c;color:white">Back</button>
   </div>
  </div>

  <div id="ocAuthView" style="display:none">
   <div class="chatbox">
    <div class="octabs">     <button id="ocTabLogin" class="active" onclick="ocAuthTab('login')">Sign in</button>
     <button id="ocTabReg" onclick="ocAuthTab('register')">Register</button>
    </div>
    <div id="ocRegFields" style="display:none">
     <input id="ocName" placeholder="Your name (shown in chats)" maxlength="40">
     <input id="ocUser" placeholder="Username (letters, numbers, _ )" maxlength="20" autocapitalize="none">
     <input id="ocPhone" type="tel" placeholder="Phone number (optional, not verified)">
    </div>
    <input id="ocEmail" type="email" placeholder="Email" autocapitalize="none">
    <input id="ocPass" type="password" placeholder="Password (6 or more characters)">
    <button id="ocGo" onclick="ocSubmitAuth()">Sign in</button>
    <div class="actions" style="margin-top:8px">
     <button id="ocForgot" onclick="ocForgot()" style="background:#2f3a5c;color:white">Forgot password</button>
     <button onclick="ocOpenSetup()" style="background:#2f3a5c;color:white">⚙️ Server settings</button>
    </div>
    <div class="chatnote">Your email is only used to sign in. It is never shown to other DJs. Your phone number is saved as "not verified" and is also never shown.</div>
   </div>
  </div>

  <div id="ocProfileView" style="display:none">
   <div class="chatbox">
    <h3 style="margin-top:0">Finish your profile</h3>
    <input id="ocPName" placeholder="Your name (shown in chats)" maxlength="40">
    <input id="ocPUser" placeholder="Username (letters, numbers, _ )" maxlength="20" autocapitalize="none">
    <input id="ocPPhone" type="tel" placeholder="Phone number (optional, not verified)">
    <button onclick="ocSaveProfile()">Save profile</button>
   </div>
  </div>

  <div id="ocListView" style="display:none">
   <div class="chatbox">
    <div class="convohead" style="margin-bottom:0">
     <div class="avatar" id="ocMeAvatar"></div>
     <div class="chatinfo"><strong id="ocMeName"></strong><small id="ocMeUser"></small></div>
     <button onclick="ocSignOut()" style="background:#2f3a5c;color:white">Sign out</button>
    </div>
   </div>
   <div id="ocAdminBanner" class="chatnote" style="display:none">
    Admin setup is temporarily locked until trusted server-side verification is installed. This prevents anyone from claiming the DJ DO admin role.
   </div>
   <p style="margin:12px 0 0;font-size:13px;color:#aeb5ca">Find a DJ by username and send a friend request:</p>
   <div class="chatrow">
    <input id="ocFind" placeholder="@username" autocapitalize="none">
    <button onclick="ocFindUser()">Send request</button>
   </div>
   <div class="actions" style="margin:10px 0">
    <button onclick="ocCreateGroupPrompt()">👥 Create group</button>
    <button onclick="ocShowFriends()">🤝 Friends & requests</button>
    <button onclick="ocDiscoverDjs()">🔎 Discover DJs</button>
    <button onclick="ocAddFromContacts()">📱 Add from contacts</button>
    <button onclick="ocEnableNotifications()" style="background:#2f3a5c;color:white">🔔 Enable notifications</button>
   </div>
   <div id="ocChatList"></div>
   <div class="chatnote">Online text chat with friend requests, DJ groups and emojis. Phone contact matching requires verified phone-number setup. Notifications work while the app/browser can run.</div>
  </div>

  <div id="ocChatView" style="display:none">
   <div class="convohead">
    <button onclick="ocCloseChat()">←</button>
    <div class="avatar" id="ocChatAvatar"></div>
    <div class="chatinfo"><strong id="ocChatTitle"></strong><small id="ocChatSub"></small></div>
   </div>
   <div id="ocMsgs" class="ocmsgs"></div>
   <div id="ocEmojiTray" class="ocemoji" style="display:none"></div>
   <div class="chatrow" style="margin-top:8px">
    <button onclick="ocToggleEmoji()" style="background:#2f3a5c;color:white">😊</button>
    <input id="ocInput" placeholder="Type a message" maxlength="1000"
     onkeydown="if(event.key==='Enter')ocSend()">
    <button onclick="ocSend()">Send</button>
   </div>
  </div>
 `;
 document.querySelector('main').append(page);

 const soon=document.querySelector('#page-dj .soon');
 if(soon){
  soon.innerHTML=`
   Chat with DJ DO and other DJs.
   <br><br>
   <button onclick="openOnlineChat()">🌍 Online DJ Chat</button>
   <button onclick="openChats()" style="margin-top:8px;background:#2f3a5c;color:white">📴 Notes chat (this phone only)</button>
  `;
 }
}

/* ---------- Opening and settings ---------- */
function openOnlineChat(){
 showPage('online');
 const nb=document.querySelector('#nav button[data-page="dj"]');
 if(nb)nb.classList.add('active');
 if(!ocCfg){ocOpenSetup();return}
 if(!ocSession){ocAuthTab(ocMode);ocShow('auth');return}
 if(ocView==='list'||ocView==='chat')return;
 ocEnterApp();
}

function ocBackToDJ(){
 showPage('dj');
}

function ocOpenSetup(){
 ocEl('ocApiKey').value=ocCfg?ocCfg.apiKey:'';
 ocEl('ocDbUrl').value=ocCfg?ocCfg.dbUrl:'';
 ocEl('ocChatApi').value=ocCfg?ocCfg.chatApi||'':'';
 ocEl('ocSetupMsg').textContent='';
 ocEl('ocSetupBack').style.display=ocCfg?'block':'none';
 ocShow('setup');
}

function ocSaveSetup(){
 const key=ocEl('ocApiKey').value.trim();
 const url=ocEl('ocDbUrl').value.trim().replace(/\/+$/,'');
 const chatApi=ocEl('ocChatApi').value.trim().replace(/\/+$/,'');
 if(!key||!/^https:\/\/.+/.test(url)||!/^https:\/\/.+/.test(chatApi)){
  ocEl('ocSetupMsg').textContent='Paste all three values. Both URLs must start with https://';
  return;
 }
 ocCfg={apiKey:key,dbUrl:url,chatApi:chatApi};
 try{localStorage.setItem('djflow_fb',JSON.stringify(ocCfg))}catch(e){}
 ocSession=null;
 ocToken='';
 try{localStorage.removeItem('djflow_session')}catch(e){}
 ocAuthTab('login');
 ocShow('auth');
}

function ocAuthTab(mode){
 ocMode=mode;
 ocEl('ocTabLogin').classList.toggle('active',mode==='login');
 ocEl('ocTabReg').classList.toggle('active',mode==='register');
 ocEl('ocRegFields').style.display=mode==='register'?'block':'none';
 ocEl('ocForgot').style.display=mode==='login'?'inline-block':'none';
 ocEl('ocGo').textContent=mode==='login'?'Sign in':'Create account';
}

/* ---------- Register, sign in, profile ---------- */
async function ocCreateProfile(name,username,phone,email){
 const base=(ocCfg.chatApi||'').replace(/\/+$/,'');const token=await ocGetToken();const r=await fetch(base+'/v1/profile',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({name,username,phone:phone||''})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Could not save profile.');return;
 /*
 const uid=ocSession.uid;
 const upd={};
 upd['usernames/'+username]=uid;
 upd['profiles/'+uid]={name:name,username:username};
 upd['private/'+uid]={email:email,phone:phone||''};
 await ocDb('PATCH','',upd);
}

async function ocSubmitAuth(){
 const email=ocEl('ocEmail').value.trim();
 const pass=ocEl('ocPass').value;
 if(!email||!pass){ocNote('Type your email and password.');return}
 const btn=ocEl('ocGo');
 btn.disabled=true;
 ocNote(ocMode==='login'?'Signing in...':'Creating your account...');
 try{
  if(ocMode==='register'){
   const name=ocEl('ocName').value.trim();
   const username=ocEl('ocUser').value.trim().toLowerCase().replace(/^@/,'');
   const phone=ocEl('ocPhone').value.trim();
   if(!name){ocNote('Type your name.');return}
   if(!/^[a-z0-9_]{3,20}$/.test(username)){
    ocNote('Username: 3 to 20 letters, numbers or underscores.');
    return;
   }
   if(pass.length<6){ocNote('Password must be at least 6 characters.');return}
   const taken=await ocPublicGet('usernames/'+username);
   if(taken){ocNote('The username @'+username+' is taken. Try another.');return}
   const data=await ocAuthCall('signUp',{email:email,password:pass,returnSecureToken:true});
   ocSetSession(data);
   ocProfile=null;
   try{
    await ocCreateProfile(name,username,phone,email);
   }catch(e){
    ocEl('ocPName').value=name;
    ocEl('ocPUser').value=username;
    ocEl('ocPPhone').value=phone;
    ocShow('profile');
    ocNote('Your account was created, but the profile could not be saved: '+ocFail(e)+' Check the username and tap Save profile.');
    return;
   }
  }else{
   const data=await ocAuthCall('signInWithPassword',{email:email,password:pass,returnSecureToken:true});
   ocSetSession(data);
  }
  ocEl('ocPass').value='';
  await ocEnterApp(); }catch(e){
  ocNote(ocFail(e));
 }finally{
  btn.disabled=false;
 }
}

async function ocSaveProfile(){
 const name=ocEl('ocPName').value.trim();
 const username=ocEl('ocPUser').value.trim().toLowerCase().replace(/^@/,'');
 const phone=ocEl('ocPPhone').value.trim();
 if(!name){ocNote('Type your name.');return}
 if(!/^[a-z0-9_]{3,20}$/.test(username)){
  ocNote('Username: 3 to 20 letters, numbers or underscores.');
  return;
 }
 try{
  const taken=await ocPublicGet('usernames/'+username);
  if(taken){ocNote('The username @'+username+' is taken. Try another.');return}
  await ocCreateProfile(name,username,phone,ocSession.email);
  await ocEnterApp();
 }catch(e){
  ocNote(ocFail(e));
 }
}

async function ocForgot(){
 const email=ocEl('ocEmail').value.trim();
 if(!email){ocNote('Type your email above first.');return}
 try{
  await ocAuthCall('sendOobCode',{requestType:'PASSWORD_RESET',email:email});
  ocNote('If that email is registered, a reset link was sent. Check your inbox and spam.');
 }catch(e){
  ocNote('If that email is registered, a reset link was sent. Check your inbox and spam.');
 }
}

function ocSignOut(){
 if(ocPresenceTimer){clearInterval(ocPresenceTimer);ocPresenceTimer=null}
 ocSession=null;
 ocToken='';
 ocTokenExp=0;
 ocProfile=null;
 ocCurrent=null;
 ocChats=[];
 try{localStorage.removeItem('djflow_session')}catch(e){}
 ocAuthTab('login');
 ocShow('auth');
}

/* ---------- Entering the app ---------- */
function ocSetMe(){
 const isAdmin=ocAdmin&&ocSession.uid===ocAdmin;
 ocEl('ocMeAvatar').textContent=(ocProfile.name||'?').charAt(0).toUpperCase();
 ocEl('ocMeName').textContent=ocProfile.name+(isAdmin?' 👑 Admin':'');
 ocEl('ocMeUser').textContent='@'+ocProfile.username;
 ocEl('ocAdminBanner').style.display=ocAdmin?'none':'block';
}

async function ocEnterApp(){
 ocNote('Loading...');
 try{
  ocProfile=(await ocApiProfile()).profile;
  if(!ocProfile){
   ocShow('profile');
   ocNote('Choose your name and username to finish.');
   return;
  }
  ocAdmin=null;
  ocShow('list');
  ocSetMe();
  await ocEnsureAdminDm();
  await ocLoadList();
  ocHeartbeat();
  if(ocPresenceTimer)clearInterval(ocPresenceTimer);
  ocPresenceTimer=setInterval(ocHeartbeat,30000);
 }catch(e){
  const msg=ocFail(e);
  if(ocView!=='list'){
   ocShow('auth');
  }
  ocNote(msg);
 }
}

async function ocClaimAdmin(){
 ocNote('Admin claiming is disabled until trusted server-side identity verification is installed.');
}

/* ---------- Chat list ---------- */
async function ocCreateDm(otherUid,otherName,otherUsername){
 const me=ocSession.uid;
 const id=ocDmId(me,otherUid);
 const members={};
 members[me]=true;
 members[otherUid]=true;
 try{
  await ocDb('PUT','chats/'+id+'/meta',{type:'dm',members:members});
 }catch(e){}
 const upd={};
 upd['userChats/'+me+'/'+id]={
  type:'dm',uid:otherUid,name:otherName,username:otherUsername,
  ts:{'.sv':'timestamp'}
 };
 upd['userChats/'+otherUid+'/'+id]={
  type:'dm',uid:me,name:ocProfile.name,username:ocProfile.username,
  ts:{'.sv':'timestamp'}
 };
 await ocDb('PATCH','',upd);
 return id;
}

async function ocEnsureAdminDm(){
 if(!ocAdmin||ocAdmin===ocSession.uid)return;
 const id=ocDmId(ocSession.uid,ocAdmin);
 const mine=await ocDb('GET','userChats/'+ocSession.uid+'/'+id);
 if(mine)return;
 const p=await ocDb('GET','profiles/'+ocAdmin);
 if(!p)return;
 await ocCreateDm(ocAdmin,p.name,p.username);
}

async function ocLoadList(){
 try{
  const data=(await ocDb('GET','userChats/'+ocSession.uid))||{};
  ocChats=Object.keys(data).map(id=>Object.assign({id:id},data[id]));
  ocRenderList();
 }catch(e){
  ocNote(ocFail(e));
 }
}

function ocRenderList(){
 const box=ocEl('ocChatList');
 if(!box)return;
 box.innerHTML='';
 const rows=[];
 // Public community chat is intentionally hidden until server-side membership and moderation checks exist.
 ocChats.forEach(c=>{
  if(c.type==='group'){
   rows.push({kind:'group',id:c.id,members:c.members,title:c.name||'DJ group',sub:'Group chat',ts:c.ts||0,pin:2});
  }else{
   const isAdmin=c.uid===ocAdmin;
   rows.push({kind:'dm',id:c.id,otherUid:c.uid,title:c.name||'DJ',username:c.username,
    sub:c.last||'Say hello 👋',ts:c.ts||0,isAdmin:isAdmin,pin:isAdmin?0:2});
  }
 });
 rows.sort((a,b)=>a.pin-b.pin||(b.ts||0)-(a.ts||0));
 rows.forEach(r=>{
  const row=document.createElement('div');
  row.className='chatitem';
  const av=document.createElement('div');
  av.className='avatar'+(['community','group'].includes(r.kind)?' group':'');
  av.textContent=['community','group'].includes(r.kind)?'👥':(r.title||'?').charAt(0).toUpperCase();
  const info=document.createElement('div');
  info.className='chatinfo';
  const nm=document.createElement('strong');
  nm.textContent=r.title+(r.isAdmin?' 👑 Admin':'');
  const sm=document.createElement('small');
  sm.textContent=r.sub;
  info.append(nm,sm);
  const tm=document.createElement('span');
  tm.className='chattime';
  tm.textContent=r.ts?chatTime(r.ts):'';
  row.append(av,info,tm);
  row.onclick=()=>ocOpenRow(r);
  box.append(row);
 });
}

function ocOpenRow(r){
 if(r.kind==='community'){
  ocOpenChat({kind:'community',path:'community/messages',title:'DJ Flow Community',sub:'Everyone on DJ Flow Pro'});
 }else if(r.kind==='group'){
  ocOpenChat({kind:'group',id:r.id,members:r.members,path:'chats/'+r.id+'/messages',title:r.title,sub:'DJ group'});
 }else{
  ocOpenChat({
   kind:'dm',id:r.id,otherUid:r.otherUid,path:'chats/'+r.id+'/messages',
   title:r.title+(r.isAdmin?' 👑 Admin':''),sub:r.username?'@'+r.username:''
  });
 }
}

/* Friends and DJ discovery */
async function ocFindUser(){
 const username=ocEl('ocFind').value.trim().toLowerCase().replace(/^@/,'');
 if(!/^[a-z0-9_]{3,20}$/.test(username)){ocNote('Enter a valid username.');return}
 try{
  const uid=await ocPublicGet('usernames/'+username);
  if(!uid){ocNote('No DJ found with @'+username+'.');return}
  if(uid===ocSession.uid){ocNote('That is your own username.');return}
  const p=await ocPublicGet('profiles/'+uid);
  if(!p){ocNote('DJ profile not found.');return}
  await ocSendFriendRequest(uid,p);
 }catch(e){ocNote(ocFail(e))}
}
async function ocSendFriendRequest(uid,p){
 try{
  if(await ocDb('GET','friends/'+ocSession.uid+'/'+uid)){ocNote('You are already friends with @'+p.username+'.');return}
  if(await ocDb('GET','friendRequests/'+uid+'/'+ocSession.uid)){ocNote('Your request is already pending.');return}
  if(await ocDb('GET','friendRequests/'+ocSession.uid+'/'+uid)){ocNote('This DJ has already requested you. Accept it in Friends & requests.');return}
  const req={uid:ocSession.uid,name:ocProfile.name,username:ocProfile.username,ts:{'.sv':'timestamp'}};
  const u={};u['friendRequests/'+uid+'/'+ocSession.uid]=req;
  u['sentRequests/'+ocSession.uid+'/'+uid]={uid:uid,name:p.name,username:p.username,ts:{'.sv':'timestamp'}};
  await ocDb('PATCH','',u);
  ocNote('Friend request sent. They must accept before private chat opens.');
 }catch(e){ocNote(ocFail(e))}
}
async function ocShowFriends(){
 try{
  const [friends,incoming,sent]=await Promise.all([
   ocDb('GET','friends/'+ocSession.uid),
   ocDb('GET','friendRequests/'+ocSession.uid),
   ocDb('GET','sentRequests/'+ocSession.uid)
  ]);
  const box=ocEl('ocChatList');box.innerHTML='';
  const heading=t=>{const h=document.createElement('h3');h.textContent=t;box.append(h)};
  const rowFor=(p,action,label)=>{
   const row=document.createElement('div');row.className='chatitem';
   const info=document.createElement('div');info.className='chatinfo';
   const name=document.createElement('strong');name.textContent=p.name||'DJ';
   const user=document.createElement('small');user.textContent='@'+(p.username||'unknown');
   info.append(name,user);row.append(info);
   if(action){const b=document.createElement('button');b.textContent=label;b.onclick=action;row.append(b)}
   box.append(row);return row;
  };
  heading('Incoming friend requests');
  const requests=Object.values(incoming||{});
  if(!requests.length){const p=document.createElement('p');p.textContent='No pending requests.';box.append(p)}
  requests.forEach(p=>{
   const row=rowFor(p,()=>ocAcceptFriend(p.uid,p),'Accept');
   const decline=document.createElement('button');decline.textContent='Decline';decline.style.background='#2f3a5c';
   decline.onclick=()=>ocDeclineFriend(p.uid);row.append(decline);
  });
  heading('Friends');
  const list=Object.values(friends||{});
  if(!list.length){const p=document.createElement('p');p.textContent='No friends yet. Discover DJs or search by username.';box.append(p)}
  list.forEach(p=>rowFor(p,()=>ocOpenFriendChat(p),'Chat'));
  heading('Requests sent');
  const outgoing=Object.values(sent||{});
  if(!outgoing.length){const p=document.createElement('p');p.textContent='No outgoing requests.';box.append(p)}
  outgoing.forEach(p=>rowFor(p,null,'Pending'));
  const back=document.createElement('button');back.textContent='← Back to chats';back.onclick=ocLoadList;box.append(back);
 }catch(e){ocNote(ocFail(e))}
}
async function ocAcceptFriend(uid,p){
 try{
  const mine={uid:uid,name:p.name,username:p.username,ts:{'.sv':'timestamp'}};
  const other={uid:ocSession.uid,name:ocProfile.name,username:ocProfile.username,ts:{'.sv':'timestamp'}};
  const u={};u['friends/'+ocSession.uid+'/'+uid]=mine;u['friends/'+uid+'/'+ocSession.uid]=other;
  u['friendRequests/'+ocSession.uid+'/'+uid]=null;u['friendRequests/'+uid+'/'+ocSession.uid]=null;
  u['sentRequests/'+ocSession.uid+'/'+uid]=null;u['sentRequests/'+uid+'/'+ocSession.uid]=null;
  await ocDb('PATCH','',u);
  const id=await ocCreateDm(uid,p.name,p.username);
  await ocLoadList();
  ocOpenChat({kind:'dm',id:id,otherUid:uid,path:'chats/'+id+'/messages',title:p.name,sub:'@'+p.username});
  ocNote('Request accepted. You can now chat.');
 }catch(e){ocNote(ocFail(e))}
}
async function ocDeclineFriend(uid){
 try{
  const u={};u['friendRequests/'+ocSession.uid+'/'+uid]=null;u['sentRequests/'+uid+'/'+ocSession.uid]=null;
  await ocDb('PATCH','',u);await ocShowFriends();ocNote('Request declined.');
 }catch(e){ocNote(ocFail(e))}
}
async function ocOpenFriendChat(p){
 try{
  const id=ocDmId(ocSession.uid,p.uid);
  if(!await ocDb('GET','userChats/'+ocSession.uid+'/'+id)){ocNote('Friend chat is not ready. Refresh and try again.');return}
  ocOpenChat({kind:'dm',id:id,otherUid:p.uid,path:'chats/'+id+'/messages',title:p.name,sub:'@'+p.username});
 }catch(e){ocNote(ocFail(e))}
}
async function ocDiscoverDjs(){
 try{
  const directory=await ocApiDirectory();const profiles=directory;const box=ocEl('ocChatList');box.innerHTML='';
  const h=document.createElement('h3');h.textContent='Discover DJs';box.append(h);
  const entries=(profiles||[]).map(p=>[p.uid,p]).filter(([uid,p])=>uid!==ocSession.uid&&p&&p.username);
  entries.sort((a,b)=>a[1].username.localeCompare(b[1].username));
  if(!entries.length){const p=document.createElement('p');p.textContent='No other DJs found yet.';box.append(p)}
  entries.forEach(([uid,p])=>{
   const row=document.createElement('div');row.className='chatitem';
   const info=document.createElement('div');info.className='chatinfo';
   const n=document.createElement('strong');n.textContent=p.name||'DJ';
   const un=document.createElement('small');un.textContent='@'+p.username;info.append(n,un);row.append(info);
   const b=document.createElement('button');b.textContent='Add friend';b.onclick=()=>ocSendFriendRequest(uid,p);row.append(b);box.append(row);
  });
  const back=document.createElement('button');back.textContent='← Back to chats';back.onclick=ocLoadList;box.append(back);
 }catch(e){ocNote('Could not load DJ directory. '+ocFail(e))}
}
async function ocAddFromContacts(){
 if(!navigator.contacts||!navigator.contacts.select){ocNote('This browser does not support contact selection. Search DJs by username instead.');return}
 try{
  const contacts=await navigator.contacts.select(['name','tel'],{multiple:true});
  ocNote(contacts.length?'Contacts selected. Phone matching is not enabled because phone numbers are not verified. Search their DJ username to add them.':'No contacts selected.');
 }catch(e){ocNote(e.name==='AbortError'?'Contact selection cancelled.':'Could not open contacts.')}
}

/* Groups */
async function ocCreateGroupPrompt(){
 const name=prompt('Enter a name for your DJ group:');if(!name||!name.trim())return;
 const raw=prompt('Enter registered DJ usernames, separated by commas:');if(!raw)return;
 const names=[...new Set(raw.split(',').map(x=>x.trim().toLowerCase().replace(/^@/,'')).filter(Boolean))];
 try{
  const members={};members[ocSession.uid]=true;const profiles={};
  profiles[ocSession.uid]={name:ocProfile.name,username:ocProfile.username};
  for(const username of names){
   const uid=await ocPublicGet('usernames/'+username);if(!uid||uid===ocSession.uid)continue;
   const p=await ocPublicGet('profiles/'+uid);if(p){members[uid]=true;profiles[uid]=p}
  }
  if(Object.keys(members).length<2){ocNote('Add at least one registered DJ.');return}
  const id='group_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,7);
  const meta={type:'group',name:name.trim().slice(0,50),members:members,createdBy:ocSession.uid,ts:{'.sv':'timestamp'}};
  const u={};u['chats/'+id+'/meta']=meta;
  Object.keys(profiles).forEach(uid=>{u['userChats/'+uid+'/'+id]={type:'group',name:meta.name,members:members,ts:{'.sv':'timestamp'}}});
  await ocDb('PATCH','',u);await ocLoadList();
  ocOpenChat({kind:'group',id:id,members:members,path:'chats/'+id+'/messages',title:meta.name,sub:'DJ group'});
 }catch(e){ocNote(ocFail(e))}
}

/* Message handling */
function chatTime(v){const n=Number(v||0);return n?new Date(n).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):''}
function ocOpenChat(c){
 ocCurrent=c;ocMsgs=[];ocShown.clear();ocLastTs=0;
 ocEl('ocChatAvatar').textContent=(c.title||'D').charAt(0).toUpperCase();
 ocEl('ocChatTitle').textContent=c.title||'Chat';ocEl('ocChatSub').textContent=c.sub||'';
 ocShow('chat');ocLoadMessages();if(ocTick)clearInterval(ocTick);ocTick=setInterval(ocLoadMessages,5000);
}
function ocCloseChat(){if(ocTick){clearInterval(ocTick);ocTick=0}ocCurrent=null;ocShow('list');ocLoadList()}
async function ocLoadMessages(){
 if(!ocCurrent||!ocSession)return;
 try{
  const data=await ocDb('GET',ocCurrent.path);const entries=Object.entries(data||{}).sort((a,b)=>(Number(a[1].ts)||0)-(Number(b[1].ts)||0));
  const box=ocEl('ocMsgs');box.innerHTML='';
  entries.slice(-150).forEach(([id,m])=>{
   const row=document.createElement('div');row.style.cssText='max-width:85%;padding:8px 10px;border-radius:12px;background:'+(m.uid===ocSession.uid?'#174d48':'#252b40')+';align-self:'+(m.uid===ocSession.uid?'flex-end':'flex-start');
   const who=document.createElement('strong');who.textContent=m.name||'DJ';who.style.cssText='font-size:11px;display:block';
   const body=document.createElement('div');body.textContent=m.text||'';body.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';
   const time=document.createElement('small');time.textContent=chatTime(m.ts);time.style.opacity='.65';
   row.append(who,body,time);box.append(row);
  });box.scrollTop=box.scrollHeight;
 }catch(e){ocNote(ocFail(e))}
}
async function ocSend(){
 if(!ocCurrent)return;const input=ocEl('ocInput');const value=input.value.trim();if(!value)return;
 input.disabled=true;
 try{await ocApiAction('message.send',{chatId:ocCurrent.id,text:value.slice(0,1000)});input.value='';await ocLoadMessages()}
 catch(e){ocNote(ocFail(e))}finally{input.disabled=false;input.focus()}
}
function ocToggleEmoji(){
 const tray=ocEl('ocEmojiTray');
 if(tray.style.display!=='none'){tray.style.display='none';return}
 tray.innerHTML='';
 ['😀','😂','😍','🙏','🔥','🎧','🎵','🎶','👏','❤️','💃','🕺','🙌','👍','🎉','😎','🤝','✨'].forEach(em=>{
  const b=document.createElement('button');b.type='button';b.textContent=em;b.onclick=()=>{ocEl('ocInput').value+=em;ocEl('ocInput').focus()};tray.append(b)
 });tray.style.display='flex';
}

/* Presence and browser notifications */
async function ocHeartbeat(){
 if(!ocSession||!ocProfile)return;
 try{await ocApiAction('presence.update',{})}catch(e){}
}
async function ocEnableNotifications(){
 if(!('Notification' in window)){ocNote('Notifications are not supported in this browser.');return}
 try{
  const p=await Notification.requestPermission();ocNotifyEnabled=p==='granted';
  if(ocNotifyEnabled){localStorage.setItem('oc_notifications','1');ocNote('Notifications enabled while DJ Flow Pro is open.')}
  else ocNote('Notification permission was not granted.');
 }catch(e){ocNote('Could not enable notifications.')}
}
async function ocPollNotifications(){
 if(!ocSession||!ocNotifyEnabled||document.hidden)return;
 try{
  const [requests,chats]=await Promise.all([ocDb('GET','friendRequests/'+ocSession.uid),ocDb('GET','userChats/'+ocSession.uid)]);
  const count=Object.keys(requests||{}).length;
  if(count>ocPollNotifications.requestCount&&'Notification' in window&&Notification.permission==='granted')new Notification('DJ Flow Pro',{body:'You have a new friend request.'});
  ocPollNotifications.requestCount=count;
  for(const [id,c] of Object.entries(chats||{}).slice(0,20)){
   const data=await ocDb('GET','chats/'+id+'/messages');
   const latest=Object.values(data||{}).sort((a,b)=>(Number(b.ts)||0)-(Number(a.ts)||0))[0];
   if(latest&&latest.uid!==ocSession.uid){
    const ts=Number(latest.ts)||0;
    if(ts>0&&ts>(ocPollNotifications.seen[id]||0)){
     ocPollNotifications.seen[id]=ts;
     if('Notification' in window&&Notification.permission==='granted')new Notification(latest.name||'DJ Flow message',{body:String(latest.text||'New message').slice(0,100)});
    }
   }
  }
 }catch(e){}
}
ocPollNotifications.seen={};ocPollNotifications.requestCount=0;
let ocNotifyTimer=null;
function ocStartNotificationPolling(){
 ocNotifyEnabled=localStorage.getItem('oc_notifications')==='1'&&'Notification' in window&&Notification.permission==='granted';
 if(ocNotifyTimer)clearInterval(ocNotifyTimer);ocNotifyTimer=setInterval(ocPollNotifications,15000);
}

/* Startup */
function ocInit(){
 if(!document.getElementById('page-online'))buildOnlinePage();
 if(ocSession&&ocCfg){ocToken='';ocEnterApp()}
 else if(ocCfg){ocAuthTab(ocMode);ocShow('auth')}
 else{ocShow('setup')}
 ocStartNotificationPolling();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ocInit,{once:true});
else ocInit();
