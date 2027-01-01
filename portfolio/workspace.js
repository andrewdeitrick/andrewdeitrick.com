import {question,keystrokes,answerAt} from './commands.js?v=39';

const app=document.querySelector('.desktop');
const get=selector=>app.querySelector(selector);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const pane=get('.console');
const terminal=get('#terminal');
const shell=get('#shell');
const input=get('#prompt');
const form=get('#shell-form');
const log=get('#history');
const intro=get('#intro');
const answer=get('#whoami');
const typed=get('#cmd-whoami');
const line=typed.parentElement;
const replay=get('#replay');
const skip=get('#skip');
// Simulate a local Terminal session. All displayed times are browser-local.
const now=new Date();
get('#login').textContent='Last login: '+now.toDateString().slice(0,10)+' '+now.toTimeString().slice(0,8)+' on ttys000';
const clock=new Intl.DateTimeFormat('en-US',{weekday:'short',hour:'numeric',minute:'2-digit'});
function updateClock() { get('#clock').textContent=clock.format(new Date()); }
updateClock();
setInterval(updateClock,15000);

// Wait until the monitor faces the visitor before showing the notice.
const notice = get('#visit-notice');
const station=app.closest('.workstation');
let arrival;
let inView=false;
function arrivalNotice() {
  clearTimeout(arrival);
  if (!inView || station.hasAttribute('inert')) return;
  arrival = setTimeout(() => {
    stopWatching();
    notice.hidden = false;
  }, 350);
}
const monitor = new IntersectionObserver(([entry])=>{
  inView=entry.intersectionRatio>=.5;
  arrivalNotice();
},{threshold:.5});
station.addEventListener('availabilitychange',arrivalNotice);
function stopWatching() {
  monitor.disconnect();
  station.removeEventListener('availabilitychange',arrivalNotice);
}
monitor.observe(app);

function dismissNotice() {
  clearTimeout(arrival);
  stopWatching();
  notice.hidden = true;
}
get('#visit-notice button').onclick = dismissNotice;
notice.addEventListener('animationend',dismissNotice);

const commands=[];
let cursor=0, draft='', rendered=-1, complete=false;
const dispatch=type=>station.dispatchEvent(new Event(type));

function follow() {
  shell.scrollTop=shell.scrollHeight;
}

// iOS can resize just the visual viewport when its keyboard slides in.
// Fit the glass above it without changing the page's scroll distance.
const viewport=window.visualViewport;
const passage=station.closest('.passage');
function fitKeyboard() {
  const typing=passage.classList.contains('mobile') && document.activeElement===input && viewport.scale===1;
  passage.style.setProperty('--visible-height',typing ? viewport.height+'px' : '');
  passage.style.setProperty('--keyboard-top',typing ? viewport.offsetTop+'px' : '');
}
if(viewport) {
  viewport.addEventListener('resize',fitKeyboard);
  viewport.addEventListener('scroll',fitKeyboard);
  input.addEventListener('focus',fitKeyboard);
  input.addEventListener('blur',fitKeyboard);
}
new ResizeObserver(()=>{
  if(complete && passage.classList.contains('mobile')) follow();
}).observe(shell);

export function resetIntro() {
  rendered=-1;
  complete=false;
  commands.length=0;
  cursor=0;
  draft=input.value='';
  intro.hidden=false;
  terminal.classList.remove('used');
  log.replaceChildren();
  shell.scrollTop=0;
  renderIntro(0);
}

// This is called from the same animation frame that depresses each key.
// Only update the DOM when the visible command changes.
export function renderIntro(seconds) {
  if(complete) return;
  let count=0,text='';
  for(const {key,at} of keystrokes) {
    if(seconds<at) break;
    count++;
    if(key!=='Enter') text+=key;
  }
  const answered=seconds>=answerAt;
  if(count===rendered && !answered) return;
  rendered=count;
  typed.textContent=text;
  typed.classList.toggle('known',text===question);
  line.classList.toggle('active',count<keystrokes.length);
  form.hidden=answer.hidden=!answered;
  skip.hidden=answered;
  replay.hidden=!answered || !station.closest('.cinematic');
  if(answered) {
    complete=true;
    if(document.activeElement===skip) shell.focus({preventScroll:true});
    follow();
  }
}
// Focusing the prompt here would open the keyboard on a touch screen.
skip.onclick=()=>{
  dispatch('skipintro');
  shell.focus({preventScroll:true});
};
replay.onclick=()=>{
  dismissNotice();
  dispatch('replayintro');
  skip.focus({preventScroll:true});
};

// The work lives further down the page. Move focus along with the view.
function visit(id) {
  const scene=document.getElementById(id);
  scene.focus({preventScroll:true});
  scene.scrollIntoView();
}

// Keep real links for keyboard navigation, modifier clicks and reduced
// motion. A normal launch takes two hops, with a shorter second arc.
const dockGuide=get('.shell-tools .guide');
let launching=false;
app.addEventListener('click',async event=>{
  const link=event.target.closest('a.guide');
  if(!link || event.defaultPrevented || event.button!==0 ||
     event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if(launching) {
    event.preventDefault();
    return;
  }
  dismissNotice();
  const duck=link.querySelector('.duck');
  if(reduced.matches || !duck.animate || !duck.getClientRects().length) return;
  event.preventDefault();
  launching=true;
  const origin=duck.closest('a');
  origin.classList.add('launching');
  try {
    await duck.animate([
      {offset:0,transform:'none'},
      {offset:.08,transform:'scale(1.13,.84)',easing:'ease-out'},
      {offset:.30,transform:'translateY(-79%) rotate(-10deg)',easing:'ease-in'},
      {offset:.53,transform:'scale(1.12,.86)',easing:'ease-out'},
      {offset:.71,transform:'translateY(-43%) rotate(7deg)',easing:'ease-in'},
      {offset:.89,transform:'scale(1.07,.93)',easing:'ease-out'},
      {offset:1,transform:'none'}
    ],660).finished;
    visit('projects');
  } finally {
    origin.classList.remove('launching');
    launching=false;
  }
});

app.addEventListener('keydown',e=>{
  if(e.key!=='Escape') return;
  if(!menu.hidden) hideMenu();
  else if(pane.classList.contains('zoomed')) pane.classList.remove('zoomed');
  else if(!notice.hidden) dismissNotice();
  else input.blur();
});

// A small local command interpreter. It only knows portfolio entries,
// never invokes an OS shell and always echoes visitors' input as text.
function write(text,kind='output') {
  const line=document.createElement('div');
  line.className=kind;
  line.textContent=text;
  log.append(line);
  return line;
}
function action(label,command) {
  const button=document.createElement('button');
  button.type='button';
  button.textContent=label;
  button.onclick=()=>run(command);
  return button;
}
function whoami() {
  const copy=answer.cloneNode(true);
  copy.removeAttribute('id');
  log.append(copy);
}
function list() {
  const line=write('','output files');
  line.append(action('guide','guide'),action('story','story'),action('contact','contact'));
}
function showHelp() {
  const help=write('','output help');
  for(const [name,description] of [
    ['whoami','The short answer'],
    ['work','See what Andrew makes'],
    ['guide','A(i) Poignant Guide to Vibe Coding'],
    ['story','A Story or Two'],
    ['contact','Get in touch'],
    ['clear','Clear the terminal']
  ]) {
    const text=document.createElement('span');
    text.textContent=description;
    help.append(action(name,name),text);
  }
}
function run(raw) {
  const cmd=raw.trim() || get('#suggestion').textContent;
  if(!cmd) return;
  dismissNotice();
  commands.push(cmd);
  cursor=commands.length;
  draft=input.value='';
  terminal.classList.add('used');
  const line=write('','command');
  const dir=document.createElement('span');
  dir.className='dir';
  dir.textContent='~';
  line.append(dir,document.createTextNode(cmd));
  const key=cmd.replace(/\s+/g,' ').replace(/\/$/,'').toLowerCase();
  switch(key) {
    case 'help': case '?': showHelp();break;
    case 'ls': case 'ls .': case 'ls -la': list();break;
    case 'cd': case 'cd ..': case 'cd ~': case 'cd projects':
      write('There is nowhere to go but down. ').append(action('work','work'));break;
    case 'pwd': write('/Users/andrew');break;
    case question: case 'about': case 'about andrew': whoami();break;
    case 'contact': case 'email': case 'hire andrew': case 'sudo hire andrew':
      get('.shell-tools .message').click();break;
    case 'x': case 'twitter': case 'follow': get('.shell-tools .x-app').click();break;
    case 'work': case 'projects': visit('projects');break;
    case 'guide': case 'open guide': case 'pip': case 'duck': dockGuide.click();break;
    case 'story': case 'open story': case 'a story or two': visit('story');break;
    case 'clear':
      intro.hidden=true;
      log.replaceChildren();
      terminal.classList.remove('used');
      break;
    default: write('Command not found. Type help for commands.');
  }
  follow();
}
terminal.addEventListener('click',event=>{
  if(complete && !event.target.closest('a,button,input') && !window.getSelection().toString()) input.focus({preventScroll:true});
});
form.onsubmit=e=>{
  e.preventDefault();
  run(input.value);
};
input.addEventListener('keydown',e=>{
  if(e.key==='ArrowUp' || e.key==='ArrowDown') {
    e.preventDefault();
    if(cursor===commands.length) draft=input.value;
    cursor=Math.max(0,Math.min(commands.length,cursor+(e.key==='ArrowDown'?1:-1)));
    input.value=commands[cursor]??draft;
  } else if(e.key==='Tab' && input.value && !e.shiftKey) {
    const options=['whoami','work','guide','story','contact','help','ls','pwd','clear'];
    const match=options.filter(v=>v.startsWith(input.value));
    if(match.length===1 && match[0]!==input.value) {
      e.preventDefault();
      input.value=match[0];
    }
  }
});

// Window and Dock actions are scoped to the simulated desktop.
const menu=get('#menu');
let activeMenu;
function showTerminal() {
  pane.hidden=false;
  if(!complete) dispatch('skipintro');
}
const showWork=()=>visit('projects');
function minimize() {
  pane.hidden=true;
  if(!pane.classList.contains('zoomed')) get('#restore').focus({preventScroll:true});
}
function zoom() {
  pane.hidden=false;
  pane.classList.toggle('zoomed');
  follow();
}
function command(cmd) {
  showTerminal();
  run(cmd);
}
function replayTyping() {
  showTerminal();
  if(replay.hidden) { resetIntro(); dispatch('skipintro'); }
  else replay.click();
}
get('#minimize').onclick=minimize;
get('#close-window').onclick=()=>{
  minimize();
  pane.classList.remove('zoomed');
  resetIntro();
  dispatch('skipintro');
};
get('#zoom').onclick=zoom;
get('.window-title').ondblclick=zoom;
get('#restore').onclick=()=>{ showTerminal(); shell.focus({preventScroll:true}); };
get('#help').onclick=()=>command('help');
get('#trash').onclick=()=>command('clear');
get('#show-files').onclick=get('#projects-folder').onclick=showWork;
const menus={
  system:[['About Andrew',()=>command('whoami')],['Contact Andrew',()=>command('contact')],['Back to top',()=>location.hash='top']],
  app:[['Show Terminal',showTerminal],['See the work',showWork],['Hide Terminal',minimize]],
  shell:[['New session',replayTyping],['List files',()=>command('ls')],['Working directory',()=>command('pwd')]],
  edit:[['Clear command',()=>{ showTerminal(); input.value=''; input.focus({preventScroll:true}); }],['Clear screen',()=>command('clear')]],
  view:[['Zoom',zoom],['See the work',showWork]],
  window:[['Minimize',minimize],['Zoom',zoom],['Bring to front',showTerminal]]
};
function hideMenu() {
  menu.hidden=true;
  activeMenu?.setAttribute('aria-expanded','false');
  activeMenu=null;
}
for(const button of app.querySelectorAll('[data-menu]')) {
  button.setAttribute('aria-expanded','false');
  button.onclick=()=>{
    const closing=activeMenu===button;
    hideMenu();
    if(closing) return;
    dismissNotice();
    activeMenu=button;
    menu.replaceChildren();
    for(const [label,fn] of menus[button.dataset.menu]) {
      const item=document.createElement('button');
      item.textContent=label;
      item.onclick=()=>{ hideMenu(); fn(); };
      menu.append(item);
    }
    button.setAttribute('aria-expanded','true');
    menu.style.left=button.offsetLeft+'px';
    menu.hidden=false;
    menu.firstElementChild.focus({preventScroll:true});
  };
}
document.addEventListener('pointerdown',e=>{
  if(activeMenu && !e.target.closest('[data-menu],#menu')) hideMenu();
});
app.addEventListener('focusout',e=>{
  if(activeMenu && !menu.contains(e.relatedTarget) && !activeMenu.contains(e.relatedTarget)) hideMenu();
});
station.addEventListener('availabilitychange',()=>{
  if(station.hasAttribute('inert')) hideMenu();
  else pane.hidden=false;
});
