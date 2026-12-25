/* chatui.js - WhatsApp-style chat list with Flow AI pinned */
let ocFilter='all';
let ocQuery='';
let ocFlowFrom='dj';
let ocChatUIBuilt=false;

function buildChatUI(){
 if(ocChatUIBuilt||!ocEl('ocListView')||!ocEl('ocChatView'))return;
 ocChatUIBuilt=true;

 const style=document.createElement('style');
 style.textContent=\`
  .wa-top{display:flex;align-items:center;justify-content:space-between}
  .wa-title{font-size:28px;margin:8px 0}
  .wa-icon{background:none;color:white;font-size:24px;padding:6px 12px}
  .wa-menu{background:#202438;border:1px solid #343a53;border-radius:12px;padding:12px;margin:8px 0}
  .wa-search{display:flex;align-items:center;gap:8px;background:#202438;border-radius:26px;padding:0 16px;margin:8px 0}
  .wa-search input{background:transparent;border:0;margin:0;padding:14px 0;outline:none}
  .wa-chips{display:flex;gap:8px;margin:6px 0 10px;flex-wrap:wrap}
  .wa-chips button{background:#202438;color:#d6dbe9;font-weight:normal;padding:8px 16px;border-radius:20px;font-size:14px;border:1px solid #343a53}
  .wa-chips button.active{background:#1f6f60;color:#42e8c5;border-color:#42e8c5}
  #ocChatList .chatitem,#ocAskRow .chatitem{background:transparent;border-bottom:1px solid #1d2335;border-radius:0;margin:0;padding:12px 4px}
  #ocChatList .avatar,#ocAskRow .avatar{width:54px;height:54px;font-size:20px}
  .flowav{background:linear-gradient(135deg,#b66dff,#42e8c5);color:white;font-size:24px}
  .vbadge{display:inline-block;background:#2f9bff;color:white;border-radius:50%;width:16px;height:16px;font-size:11px;line-height:16px;text-align:center;margin-left:5px;vertical-align:middle}
  .wa-fab{position:fixed;right:16px;bottom:88px;z-index:120;width:58px;height:58px;border-radius:18px;padding:0;background:#42e8c5;color:#10121b;font-size:30px;box-shadow:0 6px 18px rgba(0,0,0,.45)}
  .wa-flowfab{position:fixed;right:20px;bottom:158px;z-index:120;width:50px;height:50px;border-radius:50%;padding:0;background:#1b2338;border:2px solid #b66dff;color:white;font-size:22px;box-shadow:0 6px 18px rgba(0,0,0,.45)}
  .wa-sheet{position:fixed;left:12px;right:12px;bottom:92px;z-index:150;background:#202438;border:1px solid #42e8c5;border-radius:16px;padding:14px}
  #ocFlowView{padding:8px 0}
 \`;
 document.head.append(style);

 ocEl('ocListView').innerHTML=\`
  <div class="wa-top"><h2 class="wa-title">DJ Chat</h2><button class="wa-icon" onclick="ocToggleMenu()">⋮</button></div>
  <div id="ocMenu" class="wa-menu" style="display:none">
   <div class="convohead" style="margin-bottom:8px"><div class="avatar" id="ocMeAvatar"></div><div class="chatinfo"><strong id="ocMeName"></strong><small id="ocMeUser"></small></div></div>
   <div id="ocAdminBanner" class="chatnote" style="display:none">Admin setup is locked until trusted server-side verification is installed.</div>
   <button onclick="ocSignOut()" style="background:#2f3a5c;color:white">Sign out</button>
  </div>
  <div class="wa-search"><span>🔍</span><input id="ocSearch" placeholder="Ask Flow or search" autocomplete="off" oninput="ocSearchChanged()" onkeydown="if(event.key==='Enter')ocAskFromSearch()"></div>
  <div class="wa-chips">
   <button class="active" data-f="all" onclick="ocSetFilter('all')">All</button>
   <button data-f="personal" onclick="ocSetFilter('personal')">Personal</button>
   <button data-f="group" onclick="ocSetFilter('group')">Groups</button>
  </div>
  <div id="ocAskRow"></div><div id="ocChatList"></div>
  <div class="chatnote">Online text chat is protected by the DJ Flow Pro chat server. Never share passwords or private details.</div>
  <div id="ocNewSheet" class="wa-sheet" style="display:none">
   <strong>New chat</strong><p style="font-size:13px;color:#aeb5ca;margin:6px 0">Type another DJ's username to send a friend request.</p>
   <div class="chatrow"><input id="ocFind" placeholder="@username" autocapitalize="none"><button onclick="ocStartFromSheet()">Find DJ</button></div>
   <button onclick="ocToggleSheet()" style="margin-top:8px;background:#2f3a5c;color:white">Close</button>
  </div>
  <button class="wa-flowfab" aria-label="Open Flow AI" onclick="openFlowChat('list')">✨</button>
  <button class="wa-fab" aria-label="New chat" onclick="ocToggleSheet()">＋</button>
 \`;

 const flowView=document.createElement('div');
 flowView.id='ocFlowView';
 flowView.style.display='none';
 flowView.innerHTML=\`
  <div class="convohead"><button onclick="ocFlowBack()">←</button><div class="avatar flowav">✨</div>
   <div class="chatinfo"><strong>Flow AI <span class="vbadge">✔</span></strong><small id="ocFlowSub"></small></div>
  </div><div id="ocFlowHost"></div>
 \`;
 ocEl('ocChatView').after(flowView);

 const cb=document.querySelector('#page-dj .chatbox');
 if(cb)ocEl('ocFlowHost').append(cb);

 const heads=document.querySelectorAll('#page-dj h2');
 if(heads[0])heads[0].textContent='🎧 DJ Hub';
 if(heads[1])heads[1].textContent='Chat and AI';
 const soon=document.querySelector('#page-dj .soon');
 if(soon)soon.innerHTML=\`
  <button onclick="openFlowChat('dj')" style="width:100%">🤖 Flow AI assistant</button>
  <button onclick="openOnlineChat()" style="width:100%;margin-top:8px">💬 DJ Chats (Flow + other DJs)</button>
  <button onclick="openChats()" style="width:100%;margin-top:8px;background:#2f3a5c;color:white">📴 Notes chat (this phone only)</button>
 \`;
}

/* Screens */
function ocShow(view){
 ocView=view;
 ['Setup','Auth','Profile','List','Chat','Flow'].forEach(v=>{
  const el=ocEl('oc'+v+'View');
  if(el)el.style.display=(v.toLowerCase()===view)?'block':'none';
 });
 const top=document.querySelector('#page-online > .chattop');
 if(top)top.style.display=(view==='list'||view==='flow'||view==='chat')?'none':'flex';
 ocNote('');
 ocCloseMenu();
}
function ocToggleMenu(){const m=ocEl('ocMenu');if(m)m.style.display=m.style.display==='none'?'block':'none'}
function ocCloseMenu(){const m=ocEl('ocMenu');if(m)m.style.display='none'}
function ocToggleSheet(){const s=ocEl('ocNewSheet');if(!s)return;s.style.display=s.style.display==='none'?'block':'none';if(s.style.display==='block')ocEl('ocFind').focus()}
function ocStartFromSheet(){ocEl('ocNewSheet').style.display='none';ocFindUser()}

/* Flow AI inside chat */
function openFlowChat(from){
 ocFlowFrom=from||'dj';showPage('online');
 const nb=document.querySelector('#nav button[data-page="dj"]');if(nb)nb.classList.add('active');
 ocShow('flow');
 const sub=ocEl('ocFlowSub');
 if(sub)sub.textContent=(typeof aiReady==='function'&&aiReady())?'Online: ask me anything':'Your DJ assistant';
 const box=ocEl('flowMessages');if(box)box.scrollTop=box.scrollHeight;
}
function ocFlowBack(){if(ocFlowFrom==='list'&&ocSession&&ocProfile){ocShow('list');ocLoadList()}else showPage('dj')}
function ocFlowPreview(){
 const bubbles=document.querySelectorAll('#flowMessages .bubble');
 if(bubbles.length){const b=bubbles[bubbles.length-1];const t=((b.firstChild&&b.firstChild.nodeValue)||'').replace(/\\s+/g,' ').trim();if(t)return t.slice(0,60)}
 return 'Hey, I can do more than plan music. Ask me anything!';
}

/* Search and filters */
function ocSearchChanged(){
 ocQuery=ocEl('ocSearch').value;const ask=ocEl('ocAskRow');ask.innerHTML='';const q=ocQuery.trim();
 if(q){const row=document.createElement('div');row.className='chatitem';const av=document.createElement('div');av.className='avatar flowav';av.textContent='✨';const info=document.createElement('div');info.className='chatinfo';const t=document.createElement('strong');t.textContent='Ask Flow';const s=document.createElement('small');s.textContent='"'+q+'"';info.append(t,s);row.append(av,info);row.onclick=ocAskFromSearch;ask.append(row)}
 ocRenderList();
}
function ocAskFromSearch(){const q=ocEl('ocSearch').value.trim();if(!q)return;ocEl('ocSearch').value='';ocSearchChanged();openFlowChat('list');flowQuick(q)}
function ocSetFilter(f){ocFilter=f;document.querySelectorAll('.wa-chips button').forEach(b=>b.classList.toggle('active',b.dataset.f===f));ocRenderList()}

/* WhatsApp-style chat list */
function ocRenderList(){
 const box=ocEl('ocChatList');if(!box)return;box.innerHTML='';
 const rows=[{kind:'flow',title:'Flow AI',sub:ocFlowPreview(),ts:0,pin:-2,type:'ai'}];
 (ocChats||[]).forEach(c=>{
  const isGroup=c.type==='group';
  rows.push({kind:isGroup?'group':'dm',id:c.id,otherUid:c.uid,members:c.members,title:c.name||'DJ',username:c.username,sub:c.last||(isGroup?'Group chat':'Say hello 👋'),ts:c.ts||0,isAdmin:c.uid===ocAdmin,pin:c.uid===ocAdmin?0:2,type:isGroup?'group':'personal'});
 });
 rows.sort((a,b)=>a.pin-b.pin||(b.ts||0)-(a.ts||0));
 const q=ocQuery.trim().toLowerCase();
 const shown=rows.filter(r=>{
  if(ocFilter==='personal'&&r.type!=='personal')return false;
  if(ocFilter==='group'&&r.type!=='group')return false;
  return !q||(r.title||'').toLowerCase().includes(q)||(r.username||'').toLowerCase().includes(q);
 });
 if(!shown.length){box.innerHTML='<p style="color:#aeb5ca">No chats match.</p>';return}
 shown.forEach(r=>{
  const row=document.createElement('div');row.className='chatitem';
  const av=document.createElement('div');av.className='avatar'+(r.kind==='group'?' group':'')+(r.kind==='flow'?' flowav':'');
  av.textContent=r.kind==='flow'?'✨':(r.kind==='group'?'👥':(r.title||'?').charAt(0).toUpperCase());
  const info=document.createElement('div');info.className='chatinfo';const nm=document.createElement('strong');nm.textContent=r.title+(r.isAdmin?' 👑 Admin':'');
  if(r.kind==='flow'){const badge=document.createElement('span');badge.className='vbadge';badge.textContent='✔';nm.append(badge)}
  const sm=document.createElement('small');sm.textContent=r.sub;info.append(nm,sm);
  const tm=document.createElement('span');tm.className='chattime';tm.textContent=r.ts?chatTime(r.ts):'';
  row.append(av,info,tm);row.onclick=()=>ocOpenRow(r);box.append(row);
 });
}
function ocOpenRow(r){
 if(r.kind==='flow'){openFlowChat('list')}
 else if(r.kind==='group'){ocOpenChat({kind:'group',id:r.id,members:r.members,path:'chats/'+r.id+'/messages',title:r.title,sub:'DJ group'})}
 else{ocOpenChat({kind:'dm',id:r.id,otherUid:r.otherUid,path:'chats/'+r.id+'/messages',title:r.title+(r.isAdmin?' 👑 Admin':''),sub:r.username?'@'+r.username:''})}
}

function initChatUI(){buildChatUI()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initChatUI,{once:true});
else initChatUI();
