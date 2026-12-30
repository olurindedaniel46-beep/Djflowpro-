/**
 * DJ Flow Pro Online Chat API — separate from the existing Flow AI Worker.
 * All privileged database access stays here. Never expose the service account.
 */
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
const b64url=v=>btoa(String.fromCharCode(...new TextEncoder().encode(v))).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
const validUser=v=>typeof v==="string"&&/^[a-z0-9][a-z0-9._-]{0,29}$/.test(v);
const cleanId=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,160}$/.test(v);
async function auth(req,env){
 const m=(req.headers.get("authorization")||"").match(/^Bearer (.+)$/i);if(!m)throw new Error("Sign in is required.");
 const r=await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key="+encodeURIComponent(env.FIREBASE_WEB_API_KEY),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({idToken:m[1]})});
 const d=await r.json().catch(()=>({}));if(!r.ok||!d.users?.[0]?.localId)throw new Error("Your sign-in token is invalid or expired. Sign in again.");
 return {uid:d.users[0].localId,email:d.users[0].email||""};
}
async function adminToken(env){
 const sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);if(sa.project_id!==env.FIREBASE_PROJECT_ID||!sa.client_email||!sa.private_key)throw new Error("Firebase service-account configuration does not match.");
 const now=Math.floor(Date.now()/1000),enc=new TextEncoder(),head=b64url(JSON.stringify({alg:"RS256",typ:"JWT"})),body=b64url(JSON.stringify({iss:sa.client_email,sub:sa.client_email,aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600,scope:"https://www.googleapis.com/auth/firebase.database"})),unsigned=head+"."+body;
 const pem=sa.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,""),key=await crypto.subtle.importKey("pkcs8",Uint8Array.from(atob(pem),c=>c.charCodeAt(0)),{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
 const sig=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,enc.encode(unsigned)),jwt=unsigned+"."+btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
 const r=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:jwt})}),d=await r.json().catch(()=>({}));if(!r.ok||!d.access_token)throw new Error("Chat server could not authenticate with Firebase.");return d.access_token;
}
async function db(env,t,path,method="GET",value){
 if(path && path.split("/").some(p=>!p||p==="."||p===".."))throw new Error("Invalid database path.");
 const url=env.FIREBASE_DATABASE_URL.replace(/\/$/,"")+"/"+path+".json",r=await fetch(url,{method,headers:{authorization:"Bearer "+t,...(value===undefined?{}:{"content-type":"application/json"})},...(value===undefined?{}:{body:JSON.stringify(value)})});
 const raw=await r.text();let d=null;try{d=raw?JSON.parse(raw):null;}catch{}if(!r.ok){const detail=typeof d?.error==="string"?d.error:(typeof d?.error?.message==="string"?d.error.message:"Firebase returned an unreadable error.");throw new Error("Database operation failed ("+r.status+"): "+String(detail).slice(0,240));}return d;
}
const dmId=(a,b)=>"dm_"+[a,b].sort().join("_");
async function profile(env,t,uid){return uid?db(env,t,"profiles/"+uid):null;}
async function member(env,t,id,uid){if(!cleanId(id))return false;const m=await db(env,t,"chats/"+id+"/meta");return !!(m&&m.members&&m.members[uid]===true);}
async function action(env,t,u,body){
 const a=body?.action,p=body?.payload||{},me=u.uid;
 if(a==="friend.request"){
  const to=p.uid;if(!cleanId(to)||to===me)throw new Error("Invalid DJ account.");
  const [mine,their,already]=await Promise.all([profile(env,t,me),profile(env,t,to),db(env,t,"friends/"+me+"/"+to)]);
  if(!mine||!their)throw new Error("DJ profile not found.");if(already)throw new Error("You are already friends.");
  const pending=await db(env,t,"friendRequests/"+to+"/"+me);if(pending)throw new Error("Your request is already pending.");
  const reverse=await db(env,t,"friendRequests/"+me+"/"+to);if(reverse)throw new Error("This DJ has already requested you. Accept it in Friends & requests.");
  const req={uid:me,name:mine.name,username:mine.username,ts:{".sv":"timestamp"}},sent={uid:to,name:their.name,username:their.username,ts:{".sv":"timestamp"}};
  await db(env,t,"","PATCH",{["friendRequests/"+to+"/"+me]:req,["sentRequests/"+me+"/"+to]:sent});return {ok:true};
 }
 if(a==="friend.accept"){
  const other=p.uid;if(!cleanId(other)||other===me)throw new Error("Invalid friend request.");
  const req=await db(env,t,"friendRequests/"+me+"/"+other);if(!req||req.uid!==other)throw new Error("That friend request is no longer available.");
  const [mine,their]=await Promise.all([profile(env,t,me),profile(env,t,other)]);if(!mine||!their)throw new Error("DJ profile missing.");
  const left={uid:other,name:their.name,username:their.username,ts:{".sv":"timestamp"}},right={uid:me,name:mine.name,username:mine.username,ts:{".sv":"timestamp"}},id=dmId(me,other),members={[me]:true,[other]:true};
  const myChat={type:"dm",uid:other,name:their.name,username:their.username,ts:{".sv":"timestamp"}},theirChat={type:"dm",uid:me,name:mine.name,username:mine.username,ts:{".sv":"timestamp"}};
  await db(env,t,"","PATCH",{["friends/"+me+"/"+other]:left,["friends/"+other+"/"+me]:right,["friendRequests/"+me+"/"+other]:null,["friendRequests/"+other+"/"+me]:null,["sentRequests/"+me+"/"+other]:null,["sentRequests/"+other+"/"+me]:null,["chats/"+id+"/meta"]:{type:"dm",members},["userChats/"+me+"/"+id]:myChat,["userChats/"+other+"/"+id]:theirChat});
  return {ok:true,id};
 }
 if(a==="friend.decline"){
  const other=p.uid;if(!cleanId(other))throw new Error("Invalid friend request.");
  const req=await db(env,t,"friendRequests/"+me+"/"+other);if(!req||req.uid!==other)throw new Error("That friend request is no longer available.");
  await db(env,t,"","PATCH",{["friendRequests/"+me+"/"+other]:null,["sentRequests/"+other+"/"+me]:null});return {ok:true};
 }
 if(a==="group.create"){
  const name=typeof p.name==="string"?p.name.trim():"",ids=Array.isArray(p.members)?[...new Set(p.members)]:[];
  if(!name||name.length>50||ids.length<1||ids.length>30||ids.some(x=>!cleanId(x)||x===me))throw new Error("Enter a group name and 1–30 valid DJ members.");
  const mine=await profile(env,t,me);if(!mine)throw new Error("Complete your DJ profile first.");
  const all=[me,...ids],ps=await Promise.all(all.map(id=>profile(env,t,id)));if(ps.some(x=>!x))throw new Error("One or more DJ profiles could not be found.");
  const friendChecks=await Promise.all(ids.map(id=>db(env,t,"friends/"+me+"/"+id)));if(friendChecks.some(x=>!x))throw new Error("You can only add DJs who have accepted your friend request.");
  const members=Object.fromEntries(all.map(id=>[id,true])),id="group_"+crypto.randomUUID().replace(/-/g,"");
  const updates={["chats/"+id+"/meta"]:{type:"group",name,members,createdBy:me,ts:{".sv":"timestamp"}}};
  all.forEach((uid,i)=>updates["userChats/"+uid+"/"+id]={type:"group",name,members,ts:{".sv":"timestamp"}});
  await db(env,t,"","PATCH",updates);return {ok:true,id,members,name};
 }
 if(a==="message.send"){
  const id=p.chatId,text=typeof p.text==="string"?p.text.trim():"";if(!cleanId(id)||!text||text.length>1000)throw new Error("Message must contain 1–1000 characters.");
  if(!await member(env,t,id,me))throw new Error("You are not a member of this chat.");
  const meta=await db(env,t,"chats/"+id+"/meta");if(meta.type==="dm"){
   const other=Object.keys(meta.members||{}).find(x=>x!==me);if(!other||!await db(env,t,"friends/"+me+"/"+other))throw new Error("Private chat requires an accepted friendship.");
  }
  const prof=await profile(env,t,me);if(!prof)throw new Error("Complete your DJ profile first.");
  await db(env,t,"chats/"+id+"/messages","POST",{uid:me,name:prof.name,text,ts:{".sv":"timestamp"}});return {ok:true};
 }
 if(a==="presence.update"){
  const prof=await profile(env,t,me);if(!prof)throw new Error("Complete your DJ profile first.");
  await db(env,t,"presence/"+me,"PUT",{name:prof.name,username:prof.username,lastSeen:{".sv":"timestamp"}});return {ok:true};
 }
 throw new Error("Unsupported chat action.");
}
export default {async fetch(req,env){
 const origin=req.headers.get("origin")||"",allowed=(env.ALLOWED_ORIGIN||"").split(",").map(x=>x.trim()).filter(Boolean),okOrigin=allowed.includes(origin);
 const cors={"access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":"authorization, content-type","vary":"Origin"};
 if(okOrigin)cors["access-control-allow-origin"]=origin;
 const reply=(d,s=200)=>{const r=json(d,s),h=new Headers(r.headers);Object.entries(cors).forEach(([k,v])=>h.set(k,v));return new Response(r.body,{status:s,headers:h});};
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(Number(req.headers.get("content-length")||0)>12000)return reply({error:"Request is too large."},413);
 if(origin&&!okOrigin)return reply({error:"Origin not allowed."},403);
 const url=new URL(req.url);if(url.pathname==="/health"&&req.method==="GET")return reply({ok:true,service:"DJ Flow Pro Chat API",stage:"secure-chat-v1"});
 try{
  const user=await auth(req,env),token=await adminToken(env);
  if(url.pathname==="/v1/profile"&&req.method==="GET"){const p=await profile(env,token,user.uid);return reply({profile:p||null});}
  if(url.pathname==="/v1/profile"&&req.method==="POST"){
   const b=await req.json(),name=typeof b.name==="string"?b.name.trim():"",username=typeof b.username==="string"?b.username.trim().toLowerCase():"",phone=typeof b.phone==="string"?b.phone.trim().slice(0,30):"";
   if(!name||name.length>40||!validUser(username))return reply({error:"Enter your name (max 40 characters) and use a username with letters, numbers, dots, hyphens or underscores."},400);
   if(await profile(env,token,user.uid))return reply({error:"This account already has a profile."},409);
   const path="usernames/"+username,claimUrl=env.FIREBASE_DATABASE_URL.replace(/\/$/,"")+"/"+path+".json",check=await fetch(claimUrl,{headers:{authorization:"Bearer "+token,"X-Firebase-ETag":"true"}}),current=await check.json().catch(()=>null),etag=check.headers.get("etag");
   if(!check.ok)throw new Error("Could not check username availability.");if(current)return reply({error:"That username is already taken."},409);
   const claim=await fetch(claimUrl,{method:"PUT",headers:{authorization:"Bearer "+token,"if-match":etag||"null_etag","content-type":"application/json"},body:JSON.stringify(user.uid)});
   if(claim.status===412)return reply({error:"That username was just taken. Choose another."},409);if(!claim.ok)throw new Error("Could not reserve that username.");
   await db(env,token,"","PATCH",{["profiles/"+user.uid]:{name,username},["private/"+user.uid]:{email:user.email,phone,phoneVerified:false}});return reply({ok:true,profile:{name,username}},201);
  }
  if(url.pathname==="/v1/djs"&&req.method==="GET"){
   const username=(url.searchParams.get("username")||"").replace(/^@/,"").toLowerCase();if(!validUser(username))return reply({error:"Enter a valid username."},400);
   const uid=await db(env,token,"usernames/"+username),p=uid?await profile(env,token,uid):null;return reply({dj:p?{uid,name:p.name,username:p.username}:null});
  }
  if(url.pathname==="/v1/directory"&&req.method==="GET"){
   const all=await db(env,token,"profiles")||{},djs=Object.entries(all).filter(([id,p])=>id!==user.uid&&p&&p.name&&p.username).map(([uid,p])=>({uid,name:p.name,username:p.username}));return reply({djs:djs.slice(0,200)});
  }
  if(url.pathname==="/v1/data"&&req.method==="GET"){
   const path=url.searchParams.get("path")||"",parts=path.split("/");
   let data=null;
   if(parts[0]==="profiles"&&parts.length===2&&cleanId(parts[1])){const p=await profile(env,token,parts[1]);data=p?{name:p.name,username:p.username}:null;}
   else if(parts[0]==="usernames"&&parts.length===2&&validUser(parts[1]))data=await db(env,token,path);
   else if(["friends","friendRequests","sentRequests","userChats"].includes(parts[0])&&parts.length===2&&parts[1]===user.uid)data=await db(env,token,path);
   else if(parts[0]==="userChats"&&parts.length===3&&parts[1]===user.uid)data=await db(env,token,path);
   else if(parts[0]==="chats"&&parts.length===3&&parts[2]==="messages"&&await member(env,token,parts[1],user.uid)){
    const meta=await db(env,token,"chats/"+parts[1]+"/meta");if(meta.type==="dm"){const other=Object.keys(meta.members||{}).find(x=>x!==user.uid);if(!other||!await db(env,token,"friends/"+user.uid+"/"+other))return reply({error:"Friendship is required."},403);}
    data=await db(env,token,path);
   }else if(parts[0]==="presence"&&parts.length===2&&parts[1]===user.uid)data=await db(env,token,path);
   else if(parts[0]==="chats"&&parts.length===3&&parts[2]==="meta"&&await member(env,token,parts[1],user.uid))data=await db(env,token,path);
   else return reply({error:"This data is not available to your account."},403);
   return reply(data);
  }
  if(url.pathname==="/v1/action"&&req.method==="POST"){const b=await req.json();return reply(await action(env,token,user,b));}
  return reply({error:"Route not found."},404);
 }catch(e){const message=e?.message||"Request failed.";const status=/sign in is required|token is invalid|expired/i.test(message)?401:400;return reply({error:message},status);}
}};
