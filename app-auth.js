/* DJ Flow Pro — one app-wide Firebase account shared with Online Chat. */
let appAuthMode='login';
function appAuthEl(id){return document.getElementById(id)}
function appAuthMessage(message){const el=appAuthEl('appAuthMessage');if(el)el.textContent=message||''}
function appShowAuth(message){
 const gate=appAuthEl('appAuthGate');if(gate)gate.classList.add('show');
 appAuthTab('login');appAuthMessage(message||'Sign in or create your DJ Flow Pro account.');
}
function appShowProfile(){
 const gate=appAuthEl('appAuthGate');if(gate)gate.classList.add('show');
 appAuthMode='profile';
 appAuthEl('appAuthTabs').style.display='none';
 appAuthEl('appAuthLoginFields').style.display='none';
 appAuthEl('appAuthProfileFields').style.display='block';
 appAuthEl('appAuthForgot').style.display='none';
 appAuthEl('appAuthSubmit').textContent='Save my profile';
 appAuthEl('appAuthSubtitle').textContent='Finish setting up your DJ Flow Pro account. This profile is also used by Online Chat.';
 appAuthMessage('Choose the name and username other DJs will see.');
}
function appAuthTab(mode){
 appAuthMode=mode;
 appAuthEl('appAuthGate').classList.add('show');
 appAuthEl('appAuthTabs').style.display='flex';
 appAuthEl('appAuthLoginFields').style.display='block';
 appAuthEl('appAuthProfileFields').style.display=mode==='register'?'block':'none';
 appAuthEl('appAuthForgot').style.display=mode==='login'?'block':'none';
 appAuthEl('appLoginTab').classList.toggle('active',mode==='login');
 appAuthEl('appRegisterTab').classList.toggle('active',mode==='register');
 appAuthEl('appAuthSubmit').textContent=mode==='login'?'Sign in':'Create my account';
 appAuthEl('appAuthSubtitle').textContent='One account for your music, DJ tools and Online Chat.';
 appAuthMessage('');
}
function appAccountRefresh(){
 const name=appAuthEl('appAccountName'),email=appAuthEl('appAccountEmail');
 if(name)name.textContent=(ocProfile&&ocProfile.name)||(ocSession&&ocSession.email)||'Not signed in';
 if(email)email.textContent=(ocSession&&ocSession.email)||'';
}
function appAuthUnlock(){
 appAuthEl('appAuthGate').classList.remove('show');
 appAccountRefresh();
 showPage('home');
}
function appAuthMakeUsername(name){
 const typed=appAuthEl('appAuthUsername').value.trim().toLowerCase().replace(/^@/,'').replaceAll(' ','').replace(/[^a-z0-9._-]/g,'').replace(/^[._-]+|[._-]+$/g,'').slice(0,30);
 if(typed)return typed;
 const base=name.toLowerCase().replace(/[^a-z0-9]+/g,'.').split('.').filter(Boolean).join('.').slice(0,18)||'dj';
 const uid=String((ocSession&&ocSession.uid)||'user').replace(/[^a-z0-9]/gi,'').slice(-6).toLowerCase()||'member';
 return (base+'.'+uid).slice(0,30);
}
async function appCompleteProfile(){
 const name=appAuthEl('appAuthName').value.trim();
 const username=appAuthMakeUsername(name);
 const phone=appAuthEl('appAuthPhone').value.trim();
 if(!name){appAuthMessage('Enter your name.');return}
 if(!/^[a-z0-9][a-z0-9._-]{0,29}$/.test(username)){appAuthMessage('Use letters, numbers, dots, hyphens or underscores for your username.');return}
 const btn=appAuthEl('appAuthSubmit');btn.disabled=true;appAuthMessage('Saving your profile...');
 try{
  try{await ocCreateProfile(name,username,phone,ocSession.email)}catch(createError){
   const existing=await ocApiProfile();
   if(!existing.profile)throw createError;
  }
  ocProfile=(await ocApiProfile()).profile;
  if(!ocProfile)throw new Error('Your DJ profile could not be loaded. Try again.');
  try{localStorage.setItem('djflow_name',name)}catch(e){}
  if(typeof flowName!=='undefined')flowName=name;
  appAuthUnlock();await ocEnterApp();appAccountRefresh();appAuthMessage('');
 }catch(e){appAuthMessage((e&&e.message)||'Could not save your profile. Check your connection and try again.')}
 finally{btn.disabled=false}
}
async function appSubmitAuth(){
 if(appAuthMode==='profile'){await appCompleteProfile();return}
 const email=appAuthEl('appAuthEmail').value.trim(),password=appAuthEl('appAuthPassword').value;
 if(!email||!password){appAuthMessage('Enter your email and password.');return}
 const btn=appAuthEl('appAuthSubmit');btn.disabled=true;
 try{
  if(appAuthMode==='register'){
   const name=appAuthEl('appAuthName').value.trim();
   const username=appAuthMakeUsername(name);
   const phone=appAuthEl('appAuthPhone').value.trim();
   if(!name)throw new Error('Enter your full name.');
   if(!/^[a-z0-9][a-z0-9._-]{0,29}$/.test(username))throw new Error('Use letters, numbers, dots, hyphens or underscores for your username.');
   if(password.length<6)throw new Error('Password must contain at least 6 characters.');
   appAuthMessage('Creating your account...');
   const data=await ocAuthCall('signUp',{email,password,returnSecureToken:true});ocSetSession(data);
   appAuthEl('appAuthName').value=name;appAuthEl('appAuthUsername').value=appAuthEl('appAuthUsername').value.trim();appAuthEl('appAuthPhone').value=phone;
   appAuthMode='profile';await appCompleteProfile();return;
  }
  appAuthMessage('Signing in...');
  const data=await ocAuthCall('signInWithPassword',{email,password,returnSecureToken:true});ocSetSession(data);
  appAuthUnlock();
  const profileStatus=await ocEnterApp();
  if(profileStatus===false){appShowProfile()}
  if(ocProfile&&typeof flowName!=='undefined'){flowName=ocProfile.name;try{localStorage.setItem('djflow_name',flowName)}catch(e){}}
  appAccountRefresh();
  appAuthEl('appAuthPassword').value='';
 }catch(e){appAuthMessage((e&&e.message)||'Sign-in failed. Check your connection and try again.')}
 finally{btn.disabled=false}
}
async function appForgotPassword(){
 const email=appAuthEl('appAuthEmail').value.trim();
 if(!email){appAuthMessage('Enter your email address first.');return}
 try{await ocAuthCall('sendOobCode',{requestType:'PASSWORD_RESET',email});appAuthMessage('If that email is registered, a password reset link has been sent.')}
 catch(e){appAuthMessage('If that email is registered, a password reset link has been sent.')}
}
function appSignOut(){
 if(typeof ocPresenceTimer!=='undefined'&&ocPresenceTimer){clearInterval(ocPresenceTimer);ocPresenceTimer=null}
 if(typeof ocTick!=='undefined'&&ocTick){clearInterval(ocTick);ocTick=0}
 ocSession=null;ocToken='';ocTokenExp=0;ocProfile=null;ocCurrent=null;ocChats=[];
 try{localStorage.removeItem('djflow_session')}catch(e){}
 appAccountRefresh();appShowAuth('You have signed out of DJ Flow Pro.');
}
function appAuthInit(){
 if(ocSession){
  appAuthEl('appAuthGate').classList.remove('show');
  appAccountRefresh();
  ocToken='';ocEnterApp().then(()=>{if(ocProfile&&typeof flowName!=='undefined'){flowName=ocProfile.name;try{localStorage.setItem('djflow_name',flowName)}catch(e){}}appAccountRefresh()});
 }else appShowAuth('Create an account or sign in to continue.');
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',appAuthInit,{once:true});
else appAuthInit();
