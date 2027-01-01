/* flowai.js - Flow AI (online) for DJ Flow Pro */

let aiShare = true;
let flowHistory = [];

try {
  aiShare = (localStorage.getItem('djflow_ai_share') || '1') === '1';
} catch (e) {}

function aiSave(k, v) {
  try {
    localStorage.setItem(k, v);
  } catch (e) {}
}

/* FLOW CHAT */

function flowAdd(text, who, buttons) {
  const box = document.getElementById('flowMessages');
  if (!box) return null;

  const bubble = document.createElement('div');
  bubble.className = 'bubble ' + who;
  bubble.textContent = text;

  (buttons || []).forEach(item => {
    const btn = document.createElement('button');
    btn.textContent = item.label;
    btn.onclick = item.action;
    bubble.append(btn);
  });

  box.append(bubble);
  box.scrollTop = box.scrollHeight;
  return bubble;
}

function flowNewChat() {
  const box = document.getElementById('flowMessages');
  if (box) box.innerHTML = '';

  flowPending = null;
  flowHistory = [];
  flowHello();
}

function cleanAI(t) {
  return String(t || '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/^\s*[\*\-]\s+/gm, '• ')
    .replace(/^#+\s*/gm, '')
    .replace(/`/g, '')
    .trim();
}

/* FLOW BRAIN */

function flowReply(text) {
  const t = String(text || '').toLowerCase();
  const mins = flowMinutes(text);
  const cat = flowCategory(text);

  const nm = String(text).match(
    /(?:\bi am|\bi'm|\bim|my name is)\s+([a-z]+)/i
  );

  const notNames = /^(planning|looking|trying|going|ready|here|new|a|an|the|not|just|so|very|good|fine|ok|okay|back|wanting|needing)$/i;

  if (nm && !mins && !cat &&
      !notNames.test(nm[1]) &&
      String(text).split(/\s+/).length <= 6) {

    flowName = nm[1].charAt(0).toUpperCase() +
      nm[1].slice(1).toLowerCase();

    try {
      localStorage.setItem('djflow_name', flowName);
    } catch (e) {}

    flowAdd(
      'Nice to meet you, ' + flowName +
      '! 👋 I will remember your name in this app. What would you like help with?',
      'flow'
    );
    return;
  }

  if (/^(hi|hello|hey|yo|good (morning|afternoon|evening))[.!?]*$/.test(t)
      && !mins && !cat) {
    flowHello();
    return;
  }

  if (flowPending) {
    const n = t.match(/^\s*(\d+)\s*$/);

    if (n) {
      const c = flowPending.cat;
      flowPending = null;
      flowPlan(parseInt(n[1], 10), c);
      return;
    }
  }

  const wantsPlan = /plan|playlist|lineup|line-up|set ?list/.test(t);

  if (mins && (cat || wantsPlan || flowPending)) {
    const useCat = cat || (flowPending && flowPending.cat) || null;
    flowPending = null;
    flowPlan(mins, useCat);
    return;
  }

  if (/mix|crossfad|transition|blend/.test(t)) {
    flowAdd(
      "Here is how to mix with Deck A and Deck B on the Home tab:\n\n" +
      "1. Load a song in Deck A and press play.\n" +
      "2. Load your next song in Deck B (don't play it yet).\n" +
      "3. Slide the crossfader fully left so only Deck A is heard.\n" +
      "4. When Deck A is near the end, press play on Deck B and slowly slide the crossfader to the right.\n" +
      "5. When only Deck B is heard, load the next song in Deck A.\n\n" +
      "Tip: songs with a similar speed (BPM) blend more smoothly.",
      'flow',
      [{
        label: '🎧 Go to decks',
        action: () => showPage('home')
      }]
    );
    return;
  }

  if (cat) {
    flowPending = { cat: cat };

    if (/program|service/.test(t)) {
      flowAdd(
        "A church program usually flows like this:\n" +
        "1. Opening praise: lively, joyful songs\n" +
        "2. Worship: slower, deeper songs\n" +
        "3. Offering or response: soft and steady\n" +
        "4. Closing: uplifting songs\n\n" +
        "How many minutes should the music be? Just send a number, like 40.",
        'flow'
      );
    } else {
      flowAdd(
        'Got it, ' +
        (cat === 'Christian' ? 'praise and worship' : 'party') +
        ' music. How many minutes should I plan? Just send a number, like 30.',
        'flow'
      );
    }
    return;
  }

  if (/help|what can you do/.test(t)) {
    flowAdd(
      "I can help you plan church and party music, suggest songs from your library, explain DJ mixing, and answer general questions when you are online. 🎧\n\nTry asking me anything.",
      'flow'
    );
    return;
  }

  if (!navigator.onLine) {
    flowAdd(
      "You're offline right now. I can still help plan music from your library and explain mixing. Connect to the internet for other questions.",
      'flow'
    );
    return;
  }

  const waiting = flowAdd('Flow is thinking... 💭', 'flow');

  askFlowAI(text).then(answer => {
    if (waiting) waiting.textContent = answer;

    const box = document.getElementById('flowMessages');
    if (box) box.scrollTop = box.scrollHeight;

  }).catch(e => {
    if (waiting) {
      waiting.textContent =
        '😕 ' + (e.message ||
        'Flow could not connect. Check your internet and try again.');
    }
  });
}

/* SECURE CLOUDFLARE CONNECTION */

const FLOW_WORKER_URL =
  'https://lingering-paper-4862djflowpro-ai.olurindedaniel46.workers.dev';

function aiReady() {
  return typeof navigator !== 'undefined' && navigator.onLine === true;
}

function updateAIStatus(extra) {
  const el = document.getElementById('aiStatus');
  if (!el) return;

  el.textContent =
    (aiReady()
      ? '🟢 Internet connection detected. '
      : '🔴 You appear to be offline. ') +
    (extra || 'Flow AI uses the secure Cloudflare connection.');
}

/* MORE PAGE */

function buildMorePage() {
  const page = document.getElementById('page-more');
  if (!page) return;

  page.innerHTML = `
    <h2>☰ More</h2>

    <div class="chatbox">
      <h3 style="margin-top:0">🤖 Flow AI (online)</h3>

      <p id="aiStatus"
         style="font-size:13px;color:#aeb5ca"></p>

      <div class="chatnote">
        Flow AI connects through a secure Cloudflare service.
        The AI API secret stays on the server and is not stored
        in this app or on this phone.
        Connect to the internet to chat with Flow.
      </div>

      <label style="font-size:14px;display:flex;align-items:center;margin-top:10px">
        <input id="aiShare" type="checkbox"
          style="width:auto;margin:0 8px 0 0">
        Let Flow use my song names when suggesting music
      </label>
    </div>

    <div class="soon" style="margin-top:12px">
      Your music library, decks and playlists remain available here.
    </div>
  `;

  const share = document.getElementById('aiShare');

  if (share) {
    share.checked = aiShare;

    share.addEventListener('change', () => {
      aiShare = share.checked;

      try {
        localStorage.setItem(
          'djflow_ai_share',
          aiShare ? '1' : '0'
        );
      } catch (e) {}
    });
  }

  updateAIStatus();
}

/* SEND CONTEXT TO FLOW */

function flowContextForWorker(question) {
  const context = [];

  if (typeof flowName === 'string' && flowName) {
    context.push('The user’s name is ' + flowName + '.');
  }

  if (aiShare && Array.isArray(library) && library.length) {
    const songs = library.slice(0, 60)
      .map(x => x.name + (x.category ? ' (' + x.category + ')' : ''))
      .filter(Boolean);

    if (songs.length) {
      context.push(
        'The user’s music library includes: ' +
        songs.join('; ') + '.'
      );
    }
  }

  const recent = flowHistory.slice(-8);

  if (recent.length) {
    context.push(
      'Recent conversation: ' +
      recent.map(x =>
        (x.role === 'user' ? 'User: ' : 'Flow: ') + x.text
      ).join('\n')
    );
  }

  return (
    (context.length
      ? 'Context for Flow (use naturally; do not repeat it):\n' +
        context.join('\n') + '\n\n'
      : '') +

    'You are Flow, the friendly DJ assistant inside DJ Flow Pro. ' +
    'Help with church programs, parties, music planning, DJ mixing ' +
    'and general questions. Be accurate, admit uncertainty, use ' +
    'simple friendly English and keep answers concise unless asked ' +
    'for detail.\n\nUser: ' + question
  );
}

/* TALK TO CLOUDFLARE WORKER */

async function askFlowAI(question) {
  if (!aiReady()) {
    throw new Error(
      'You are offline. Connect to the internet and try again.'
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);

  try {
    const response = await fetch(FLOW_WORKER_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: flowContextForWorker(question)
      }),
      signal: controller.signal
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const message =
        typeof data.error === 'string'
          ? data.error
          : (data.error && data.error.message) ||
            'The AI service returned an error.';

      throw new Error(message + ' (HTTP ' + response.status + ')');
    }

    if (!data.reply || typeof data.reply !== 'string') {
      throw new Error(
        'The AI service responded without an answer. Please try again.'
      );
    }

    flowHistory.push({
      role: 'user',
      text: String(question)
    });

    flowHistory.push({
      role: 'assistant',
      text: data.reply
    });

    if (flowHistory.length > 16) {
      flowHistory = flowHistory.slice(-16);
    }

    return cleanAI(data.reply);

  } catch (error) {
    if (error && error.name === 'AbortError') {
      throw new Error(
        'Flow AI took too long to answer. Please try again.'
      );
    }

    if (error instanceof TypeError) {
      throw new Error(
        'Could not reach Flow AI. Check your internet connection.'
      );
    }

    throw error;

  } finally {
    clearTimeout(timer);
  }
}

/* SEND BUTTON */

function flowSend() {
  const input = document.getElementById('flowInput');
  if (!input) return;

  const message = input.value.trim();
  if (!message) return;

  input.value = '';
  flowAdd(message, 'me');
  flowReply(message);
}

/* QUICK PROMPTS */

function flowQuick(message) {
  if (!message) return;

  flowAdd(message, 'me');
  flowReply(message);
}

/* START FLOW */

buildMorePage();

/* END SECURE CLOUDFLARE FLOW AI */
