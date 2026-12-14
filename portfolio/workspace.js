import {keystrokes,listAt} from './commands.js?v=33';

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
const card=get('#project-list');
const guide=card.querySelector('.guide');
const guideCommand='open '+guide.hostname;
const story=card.querySelector('.story');
const storyCommand='open story';
const cd=get('#cmd-cd');
const ls=get('#cmd-ls');
const firstLine=cd.parentElement;
const secondLine=ls.parentElement;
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
let cursor=0, draft='', path='~', rendered=-1, complete=false;
const dispatch=type=>station.dispatchEvent(new Event(type));

function setPath(next) {
  path=next;
  get('#title-path').textContent=next;
  get('#shell-form .dir').textContent=next;
  get('#suggestion').textContent=path==='~'?'cd projects':'open guide';
}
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
  setPath('~');
  renderIntro(0);
}

// This is called from the same animation frame that depresses each key.
// Only update the DOM when the visible command changes.
export function renderIntro(seconds) {
  if(complete) return;
  let count=0,first='',second='',enters=0;
  for(const {key,at} of keystrokes) {
    if(seconds<at) break;
    count++;
    if(key==='Enter') enters++;
    else if(enters===0) first+=key;
    else second+=key;
  }
  const listed=seconds>=listAt;
  if(count===rendered && !listed) return;
  rendered=count;
  const command=document.createElement('b');
  command.textContent=first.slice(0,2);
  cd.replaceChildren(command,first.slice(2));
  ls.textContent=second;
  firstLine.classList.toggle('active',enters===0);
  secondLine.hidden=enters===0;
  secondLine.classList.toggle('active',enters===1);
  if(enters && path==='~') setPath('~/projects');
  form.hidden=card.hidden=!listed;
  skip.hidden=listed;
  replay.hidden=!listed || !station.closest('.cinematic');
  if(listed) {
    complete=true;
    if(document.activeElement===skip) guide.focus({preventScroll:true});
    follow();
  }
}
skip.onclick=()=>{
  dispatch('skipintro');
  guide.focus({preventScroll:true});
};
replay.onclick=()=>{
  dismissNotice();
  dispatch('replayintro');
  skip.focus({preventScroll:true});
};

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
  const duck=link.querySelector('.duck') || dockGuide.querySelector('.duck');
  if(reduced.matches || !duck.animate || !duck.getClientRects().length) return;
  // On phones keep navigation inside the tap so Safari can open the tab.
  const nativeTap=passage.classList.contains('mobile');
  if(!nativeTap) event.preventDefault();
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
    // Retain target and rel without triggering this delegated handler again.
    if(!nativeTap) link.cloneNode(false).click();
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
function list() {
  if(path==='~') {
    write('').append(action('projects/','cd projects'));
    return;
  }
  const item=card.cloneNode(true);
  item.removeAttribute('id');
  log.append(item);
}
function showHelp() {
  const help=write('','output help');
  for(const [name,description,project] of [
    ['ls','List this directory'],
    [path==='~'?'cd projects':'cd ..',path==='~'?'Enter projects':'Go up one level'],
    [guideCommand,'Read the vibe coding guide',guide],
    [storyCommand,'A Story or Two on the App Store',story],
    ['pwd','Show the current path'],
    ['whoami','About Andrew'],
    ['contact','Get in touch'],
    ['clear','Clear the terminal']
  ]) {
    const text=document.createElement('span');
    text.textContent=description;
    const link=project ? project.cloneNode(false) : action(name,name);
    link.textContent=name;
    help.append(link,text);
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
  dir.textContent=path;
  line.append(dir,document.createTextNode(cmd));
  const key=cmd.replace(/\s+/g,' ').replace(/\/$/,'').toLowerCase();
  switch(key) {
    case 'help': case '?': showHelp();break;
    case 'ls': case 'ls .': list();break;
    case 'cd': case 'cd ..': case 'cd ~': setPath('~');break;
    case 'cd .': break;
    case 'cd projects': case 'cd ./projects': case 'cd ~/projects':
      setPath('~/projects');break;
    case 'pwd': write('/Users/andrew'+path.slice(1));break;
    case 'whoami': write('Andrew Deitrick · I build AI tools and code experiments.');break;
    case 'contact': get('.shell-tools .message').click();break;
    case guideCommand: case guide.hostname: case 'open guide': case 'guide':
    case 'open projects/'+guide.hostname: case 'open ~/projects/'+guide.hostname:
      (pane.classList.contains('zoomed') ? guide : dockGuide).click();
      break;
    case storyCommand: case 'story': case 'open storyortwo': case 'open story-or-two':
    case 'open a story or two': case 'open a story or two.app':
    case 'open projects/story': case 'open ~/projects/story':
      story.click();
      break;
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
    const options=['cd projects','cd ..','ls',guideCommand,'open guide',storyCommand,'help','whoami','pwd','clear','contact'];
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
function showProjects() {
  showTerminal();
  if(path!=='~/projects') run('cd projects');
  if(terminal.classList.contains('used') || intro.hidden) run('ls');
  else {
    follow();
    guide.focus({preventScroll:true});
  }
}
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
get('#show-files').onclick=get('#projects-folder').onclick=showProjects;
const menus={
  system:[['About Andrew',()=>command('whoami')],['Contact Andrew',()=>command('contact')],['Back to top',()=>location.hash='top']],
  app:[['Show Terminal',showTerminal],['Projects',showProjects],['Hide Terminal',minimize]],
  shell:[['New session',replayTyping],['List files',()=>command('ls')],['Working directory',()=>command('pwd')]],
  edit:[['Clear command',()=>{ showTerminal(); input.value=''; input.focus({preventScroll:true}); }],['Clear screen',()=>command('clear')]],
  view:[['Zoom',zoom],['Show projects',showProjects]],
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
