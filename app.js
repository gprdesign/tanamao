(() => {
  'use strict';

  const CLOUD = window.NMM_SUPABASE || {};
  const CLOUD_READY = Boolean(CLOUD.url && CLOUD.publishableKey);
  const GOOGLE_CALENDAR_CLIENT_ID = String(window.TNM_GOOGLE_CALENDAR_CLIENT_ID||'').trim();
  const TASKS_KEY = 'tnm.weekly.tasks.v1';
  const NOTES_KEY = 'tnm.weekly.notes.v1';
  const LOGS_KEY = 'tnm.weekly.logs.v1';
  const FINANCE_KEY = 'tnm.weekly.finance.v1';
  const BANK_TRANSACTIONS_KEY = 'tnm.weekly.bankTransactions.v1';
  const FINANCE_STATE_KEY = 'tnm.weekly.financeState.v1';
  const FINANCE_ENTRY_TAG_ID = 'flow-entry';
  const FINANCE_EXIT_TAG_ID = 'flow-exit';
  const FINANCE_MONTH_KEY = 'tnm.weekly.financeMonth.v1';
  const LOG_RANGE_KEY = 'tnm.weekly.logsRange.v1';
  const VIEW_MODE_KEY = 'tnm.weekly.layoutPreference.v1';
  const USER_SETTINGS_KEY = 'tnm.weekly.userSettings.v1';
  const HOUSEHOLD_BILL_SCOPE_PREFIX = 'tnm.weekly.householdBills.v1.';
  const PRIVATE_VAULT_KEY = 'tnm.weekly.privateVault.v1';
  const PRIVATE_ROWS_KEY = 'tnm.weekly.privateRows.v1';
  const SESSION_KEY = 'naMinhaMao.supabase.session.v1';
  const SESSION_REFRESH_LOCK = 'tnm-supabase-refresh-token-v1';
  const RESET_KEY = 'tnm.weekly.reset.v1';
  const TAGS_KEY = 'tnm.weekly.tags.v1';
  const TAG_FILTER_KEY = 'tnm.weekly.filterTag.v1';
  const PAGE_FILTERS_KEY = 'tnm.weekly.filterTagsByPage.v1';
  const FILTER_PAGES = ['home','tasks','notes','dashboard','finance'];
  const LAST_TAG_KEY = 'tnm.weekly.lastTag.v1';
  const AUTO_BACKUP_KEY = 'tnm.weekly.autobackup.v1';
  const CALENDAR_EVENTS_KEY = 'tnm.weekly.calendarEvents.v1';
  const GOOGLE_CALENDARS_CACHE_KEY = 'tnm.googleCalendar.calendars.v1';
  const CALENDAR_SYNC_META_KEY = 'tnm.weekly.calendarSync.v1';
  const GOOGLE_CALENDAR_TOKEN_KEY = 'tnm.googleCalendar.access.v1';
  const AUTO_BACKUP_EVERY = 5*60*1000;
  const WEEK_KEY = 'tnm.weekly.week.v1';
  const PAGE_KEY = 'tnm.weekly.page.v1';
  const HOME_GALLERY_KEY = 'tnm.weekly.homeGallery.v2';
  const RESET_CUTOFF = '2026-10-18T14:27:00.000Z';
  // The original built-in bills become initial values only when no list has ever been saved.
  const DEFAULT_HOUSEHOLD_BILLS = [{id:'fut-terca',title:'Fut terça',day:7,amount:105.70},{id:'s24',title:'Parcela S24 — pai',day:10,amount:207,knownUntil:'2027-07-10'},{id:'zapia',title:'ZAPIA',day:20,amount:60},{id:'mei',title:'MEI',day:20,amount:87}];
  const DEFAULT_TAGS = [
    {id:'vida',name:'VIDA',color:'#73d6a2',createdAt:'2026-10-18T00:00:00.000Z',updatedAt:'2026-10-18T00:00:00.000Z'},
    {id:'trabalho',name:'TRABALHO',color:'#8bafff',createdAt:'2026-10-18T00:00:00.000Z',updatedAt:'2026-10-18T00:00:00.000Z'},
    {id:'outro',name:'OUTRO',color:'#ffc46b',createdAt:'2026-10-18T00:00:00.000Z',updatedAt:'2026-10-18T00:00:00.000Z'},
    {id:'flow-entry',name:'ENTRADA',color:'#73d6a2',createdAt:'2026-10-21T00:00:00.000Z',updatedAt:'2026-10-21T00:00:00.000Z'},
    {id:'flow-exit',name:'SAÍDA',color:'#ff8b8b',createdAt:'2026-10-21T00:00:00.000Z',updatedAt:'2026-10-21T00:00:00.000Z'}
  ];
  const DAY_LABELS = ['SEG','TER','QUA','QUI','SEX','SÁB','DOM'];
  const LEGACY_KEYS = [
    'naMinhaMao.tasks.v1','naMinhaMao.notes.v1','naMinhaMao.notesSearchHistory.v1','naMinhaMao.timer.v1',
    'naMinhaMao.taskOrder.v1','naMinhaMao.taskOrderUpdatedAt.v1','naMinhaMao_task_order','naMinhaMao_task_order_updated_at',
    'naMinhaMao_task_categories','naMinhaMao.taskArea.v1','naMinhaMao.taskCategory.v1','naMinhaMao.plannerWeek.v1',
    'naMinhaMao.planTrayOpen.v1','naMinhaMao.zoom.v1','naMinhaMao.view','naMinhaMao.page','naMinhaMao.supabase.sync.v1'
  ];
  const $ = id => document.getElementById(id);
  const nowISO = () => new Date().toISOString();
  const makeId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  let tasks = [];
  let notes = [];
  let logs = readStored(LOGS_KEY,[]);
  let finances = [];
  let bankTransactions = readStored(BANK_TRANSACTIONS_KEY,[]);
  if(!Array.isArray(bankTransactions))bankTransactions=[];
  let realtimeClient=null,realtimeChannel=null,realtimeRefreshTimer=null,realtimeReconnectTimer=null,realtimePullInFlight=false,realtimeConnected=false;
  let financeSummaryDialogMonth = '';
  let financeState = normalizeFinanceState(readStored(FINANCE_STATE_KEY,{}));
  let financeMonth = /^\d{4}-\d{2}$/.test(localStorage.getItem(FINANCE_MONTH_KEY)||'')?localStorage.getItem(FINANCE_MONTH_KEY):todayKey().slice(0,7);
  if(!Array.isArray(logs))logs=[];
  let logRange = ['7d','30d','12w','all'].includes(localStorage.getItem(LOG_RANGE_KEY))?localStorage.getItem(LOG_RANGE_KEY):'7d';
  const storedUserSettings=readStored(USER_SETTINGS_KEY,{calendarIds:[]});
  let userSettings = normalizeUserSettings(storedUserSettings);
  if(!Object.prototype.hasOwnProperty.call(storedUserSettings&&typeof storedUserSettings==='object'?storedUserSettings:{},'householdBills'))localStorage.setItem(USER_SETTINGS_KEY,JSON.stringify(userSettings));
  let unscopedHouseholdBillState={householdBills:normalizeHouseholdBills(userSettings.householdBills),householdBillCycles:normalizeUserSettings({householdBills:[],householdBillCycles:userSettings.householdBillCycles}).householdBillCycles,updatedAt:String(userSettings.householdBillsUpdatedAt||'1970-01-01T00:00:00.000Z')};
  let householdBillScopeOwner='';
  let householdBillScopeSnapshot=null;
  let householdBillScopeReady=false;
  let privateVault = normalizePrivateVault(readStored(PRIVATE_VAULT_KEY,null));
  let privateCipherRows = readStored(PRIVATE_ROWS_KEY,[]);
  if(!Array.isArray(privateCipherRows))privateCipherRows=[];
  privateCipherRows=privateCipherRows.map(normalizePrivateRow).filter(Boolean);
  let privateCryptoKey = null;
  let privateNotes = [];
  let privateLogs = [];
  const unlockedLogIds = new Set();
  let pendingLogLockId = '';
  let pendingLogUnlockId = '';
  let pendingLogAddTagId = '';
  let privateNotesUnlocked = false;
  let privateNotesMode = false;
  let privateNoteDirty = false;
  let privateHiddenAt = 0;
  let pendingPrivateMoveId = '';
  let tags = [];
  let calendarEvents = readStored(CALENDAR_EVENTS_KEY,[]);
  if(!Array.isArray(calendarEvents))calendarEvents=[];
  let availableGoogleCalendars=readStored(GOOGLE_CALENDARS_CACHE_KEY,[]);if(!Array.isArray(availableGoogleCalendars))availableGoogleCalendars=[];availableGoogleCalendars=availableGoogleCalendars.filter(item=>item&&item.id).map(item=>({id:String(item.id),summary:String(item.summary||item.id),primary:Boolean(item.primary),accessRole:String(item.accessRole||'reader')}));
  let googleCalendarAccessToken='';
  let googleCalendarAccessTokenExpiresAt=0;
  try{const cached=JSON.parse(sessionStorage.getItem(GOOGLE_CALENDAR_TOKEN_KEY)||'null');if(cached?.accessToken&&Number(cached.expiresAt)>Date.now()+60000){googleCalendarAccessToken=String(cached.accessToken);googleCalendarAccessTokenExpiresAt=Number(cached.expiresAt);}}catch{}
  let calendarSyncInProgress=false;
  let calendarSyncStartedAt=0;
  let calendarSyncRunId=0;
  let calendarListLoadInProgress=false;
  let calendarStatusMessage='';
  let calendarStatusFailed=false;
  let calendarLastSyncAt=String(readStored(CALENDAR_SYNC_META_KEY,'')||'');
  let calendarAutoSyncTimer=null;
  let dashboardCountdownTimer=null;
  let dashboardClockTimer=null;
  let session = readStored(SESSION_KEY,null);
  if(session?.user?.id)activateHouseholdBillScope(session.user.id);
  const savedLayoutPreference=localStorage.getItem(VIEW_MODE_KEY);
  let layoutPreference=['auto','pc','mobile'].includes(savedLayoutPreference)?savedLayoutPreference:'auto';
  const compactViewportQuery=window.matchMedia('(max-width: 700px)');
  let viewMode=layoutPreference==='auto'?(compactViewportQuery.matches?'mobile':'pc'):layoutPreference;
  const storedPage = localStorage.getItem(PAGE_KEY);
  const pageUrl=new URL(window.location.href),routeView=pageUrl.searchParams.get('view');
  if(routeView==='basecamp'){pageUrl.searchParams.delete('view');history.replaceState(null,'',pageUrl.pathname+pageUrl.search+pageUrl.hash);}
  let currentPage = storedPage==='log'?'finance':['tasks','notes','dashboard','finance','settings','home'].includes(storedPage)?storedPage:'tasks';
  let pageTagFilters = loadPageFilters();
  let filterTagIds = [...(pageTagFilters[filterPageKey(currentPage)]||[])];
  let weekStart = (()=>{const current=startOfWeek(todayKey()),saved=localStorage.getItem(WEEK_KEY),selected=saved?startOfWeek(saved):current;return selected<current?current:selected;})();
  let observedToday=todayKey();
  let observedCurrentWeek=startOfWeek(observedToday);
  let dragTaskId = '';
  let draggingReminderId='';let reminderTouch=null;
  let dragTaskFromMyDay = false;
  let noteDragId = '';
  let checklistDragId = '';
  let checklistDragGroup = '';
  let expandedSection = '';
  let planningVisibleLimit = 12;
  let completedVisibleLimit = 6;
  let floatingActionMenu = null;
  let pointerDrag = null;
  let touchDragPending = null;
  let activeDayKind = 'day';
  let activeDayDate = '';
  let pendingDayTaskCompletionId = '';
  let pendingKanbanCompletionId='';let pendingKanbanAddState='';let pendingTaskFolderId='';let activeWorkFolderId='';let showArchivedNotes=false;let refreshingArchivedNotes=false;let googleTaskListId='@default';let googleTasksCache=[];let googleTasksStatus='';let googleWriteScopesGranted=false;try{googleWriteScopesGranted=sessionStorage.getItem('tnm.googleWriteScopes.v1')==='1';}catch{}
  let dayDialogTouchStart = null;
  let authBusy = false;
  let taskDialogDirty = false;
  let lastTasksForegroundSyncAt = 0;
  let noteDialogDirty = false;
  let financeDialogDirty = false;
  let lastTaskCtrlEnterAt = 0;
  let lastNoteCtrlEnterAt = 0;
  let authMessage = '';
  let syncStatus = '';
  let syncTimer = null;
  let syncInFlight = false;
  let syncQueued = false;
  let checklistSyncQueue = Promise.resolve();
  let taskPullInFlight = false;
  let toastTimer = null;

  function readStored(key,fallback) {
    try { const value=localStorage.getItem(key); return value ? JSON.parse(value) : fallback; }
    catch { return fallback; }
  }
  function readFilterTags() {
    const raw=localStorage.getItem(TAG_FILTER_KEY);
    if (!raw) return [];
    try { const parsed=JSON.parse(raw); return Array.isArray(parsed)?parsed.map(String):[String(parsed)]; }
    catch { return [raw]; }
  }
  function filterPageKey(page=currentPage) { return FILTER_PAGES.includes(page)?page:'home'; }
  function loadPageFilters() {
    const saved=readStored(PAGE_FILTERS_KEY,null);
    if(saved&&typeof saved==='object'&&!Array.isArray(saved))return Object.fromEntries(FILTER_PAGES.map(page=>[page,Array.isArray(saved[page])?Array.from(new Set(saved[page].map(String))):[]]));
    const migrated={home:[],tasks:[],notes:readFilterTags(),dashboard:[],finance:[]};
    localStorage.setItem(PAGE_FILTERS_KEY,JSON.stringify(migrated));return migrated;
  }
  function persistPageFilters() {
    pageTagFilters[filterPageKey(currentPage)]=[...filterTagIds];
    localStorage.setItem(PAGE_FILTERS_KEY,JSON.stringify(pageTagFilters));
  }
  function selectedPageTags(page=currentPage) { return pageTagFilters[filterPageKey(page)]||[]; }
  function prunePageFilters() {
    const activeIds=new Set(tags.filter(tag=>!tag.deletedAt).map(tag=>tag.id));
    for(const page of FILTER_PAGES)pageTagFilters[page]=(pageTagFilters[page]||[]).filter(id=>activeIds.has(id));
    filterTagIds=[...selectedPageTags(currentPage)];localStorage.setItem(PAGE_FILTERS_KEY,JSON.stringify(pageTagFilters));
  }
  function resetOldBrowserData() {
    if (localStorage.getItem(RESET_KEY) === 'done') return;
    // Preserve old local data; never automatically delete the only remaining copy.
    localStorage.setItem(RESET_KEY,'done');
  }
  function validTagColor(value) { return /^#[0-9a-f]{6}$/i.test(String(value || '')); }
  function normalizeLink(value) {
    const text=String(value||'').trim().slice(0,2048);
    if(!text)return '';
    try{const url=new URL(text);return ['http:','https:'].includes(url.protocol)?url.href:'';}catch{return '';}
  }
  function normalizeLinks(values,legacy='') {
    const source=Array.isArray(values)?values:[];
    return Array.from(new Set([...source,legacy].map(normalizeLink).filter(Boolean)));
  }
  function noteLinks(note) { return normalizeLinks(note?.links,note?.link); }
  function linkInputValues(containerId) { return Array.from($(containerId)?.querySelectorAll('[data-note-link-input]')||[]).map(input=>input.value); }
  function renderLinkInputs(containerId,values=[]) {
    const list=$(containerId);if(!list)return;
    list.innerHTML=values.map((value,index)=>`<div class="note-link-editor-row"><input type="url" data-note-link-input maxlength="2048" value="${escapeHTML(value)}" placeholder="https://…" aria-label="Endereço do link ${index+1}"><button class="btn small note-link-remove" type="button" data-remove-note-link="${index}" aria-label="Remover link ${index+1}" title="Remover link">×</button></div>`).join('');
  }
  function addLinkInput(containerId) {
    const values=linkInputValues(containerId);values.push('');renderLinkInputs(containerId,values);
    const inputs=$(containerId)?.querySelectorAll('[data-note-link-input]');if(inputs?.length)inputs[inputs.length-1].focus();
  }
  function collectNoteLinks(containerId) {
    const raw=linkInputValues(containerId),invalid=raw.some(value=>String(value||'').trim()&&!normalizeLink(value));
    return {links:normalizeLinks(raw),invalid};
  }
  function noteLinkInputsHaveValue(containerId) { return linkInputValues(containerId).some(value=>String(value||'').trim()); }
  function removeLinkInput(containerId,index) {
    const values=linkInputValues(containerId);values.splice(Number(index),1);renderLinkInputs(containerId,values);
  }
  function linksPreview(links) {
    const safe=normalizeLinks(links);
    return safe.map((link,index)=>`<a class="item-link" href="${escapeHTML(link)}" target="_blank" rel="noopener noreferrer">↗ ${safe.length===1?'Abrir link':`Link ${index+1}`}</a>`).join('');
  }
  function normalizeCalendarEvent(value) {
    if(!value||typeof value!=='object')return null;
    const title=String(value.summary||value.title||'').trim().slice(0,180);
    const rawStart=value.start?.dateTime||value.start?.date||value.startAt||value.start;
    if(!title||!rawStart)return null;
    const allDay=/^\d{4}-\d{2}-\d{2}$/.test(String(rawStart)),rawEnd=value.end?.dateTime||value.end?.date||value.endAt||value.end;
    const startDate=allDay?null:new Date(rawStart);
    if(!allDay&&(!startDate||!Number.isFinite(startDate.getTime())))return null;
    const startAt=allDay?String(rawStart):startDate.toISOString();let endAt='';
    if(rawEnd){if(allDay&&/^\d{4}-\d{2}-\d{2}$/.test(String(rawEnd)))endAt=String(rawEnd);else if(!allDay){const endDate=new Date(rawEnd);if(Number.isFinite(endDate.getTime()))endAt=endDate.toISOString();}}
    return {id:String(value.id||`${title}:${startAt}`),title,startAt,endAt,allDay,location:String(value.location||'').trim().slice(0,300),description:String(value.description||'').trim().slice(0,1000),url:normalizeLink(value.htmlLink||value.url||'')};
  }
  function calendarEventIsPast(event){const today=todayKey();if(event.allDay){const start=String(event.startAt||''),end=String(event.endAt||'');return isDateKey(end)&&end>start?end<=today:start<today;}const end=Date.parse(event.endAt||event.startAt);return Number.isFinite(end)&&end<=Date.now();}
  function calendarEventClass(event,date){return calendarEventIsPast(event)||(date&&date<todayKey())?' is-past':'';}
  function calendarEventOrder(a,b){return Number(calendarEventIsCompleted(a))-Number(calendarEventIsCompleted(b))||String(a.startAt).localeCompare(String(b.startAt))||String(a.title).localeCompare(String(b.title),'pt-BR');}
  // Google Calendar all-day end dates are exclusive; absent/invalid ends represent just the start day.
  function allDayEventIncludesDate(event,date){
    const start=String(event.startAt||'').slice(0,10),end=String(event.endAt||'').slice(0,10);
    if(!isDateKey(start)||!isDateKey(date))return false;
    return date>=start&&(isDateKey(end)&&end>start?date<end:date===start);
  }
  function getCalendarEventsForDate(date){return calendarEvents.map(normalizeCalendarEvent).filter(Boolean).filter(event=>!calendarEventIsDismissed(event)&&(event.allDay?allDayEventIncludesDate(event,date):dateKey(new Date(event.startAt))===date)).sort(calendarEventOrder);}
  function calendarEventTimeLabel(event){if(event.allDay)return '';const date=new Date(event.startAt);return Number.isFinite(date.getTime())?date.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'';}
  function googleCalendarDayUrl(dateKeyValue){if(!isDateKey(dateKeyValue))return '';const [year,month,day]=dateKeyValue.split('-').map(Number),path=`calendar/u/0/r/day/${year}/${month}/${day}`,ua=navigator.userAgent||'';return `https://calendar.google.com/${path}`;}
  function getUpcomingCalendarEvents(){const today=todayKey(),now=Date.now();return calendarEvents.map(normalizeCalendarEvent).filter(Boolean).filter(event=>!calendarEventIsDismissed(event)&&(event.allDay?(isDateKey(event.startAt)&&(event.startAt>=today||allDayEventIncludesDate(event,today))):Date.parse(event.startAt)>=now)).sort(calendarEventOrder);}
  function mergeCalendarEventStates(...sources){const merged={};for(const source of sources){if(!source||typeof source!=='object')continue;for(const [id,value] of Object.entries(source)){const state=value&&typeof value==='object'?value:{completed:Boolean(value),updatedAt:''},candidate={...state,updatedAt:String(state.updatedAt||'1970-01-01T00:00:00.000Z')},current=merged[id];if(!current||Date.parse(candidate.updatedAt)>Date.parse(current.updatedAt)||Date.parse(candidate.updatedAt)===Date.parse(current.updatedAt)&&(candidate.completed||candidate.dismissed))merged[id]=candidate;}}return Object.fromEntries(Object.entries(merged).sort(([a],[b])=>a.localeCompare(b)));}
  function mergeCalendarEventCompletions(...sources){return mergeCalendarEventStates(...sources);}
  function calendarEventIsCompleted(event){return Boolean(userSettings.calendarEventCompletions?.[String(event?.id||'')]?.completed);}
  function calendarEventIsDismissed(event){return Boolean(userSettings.calendarEventDismissals?.[String(event?.id||'')]?.dismissed);}
  function calendarEventCompleteButton(event,{dismiss=false}={}){const id=String(event?.id||''),completed=calendarEventIsCompleted(event),complete=`<button class="calendar-event-complete kanban-complete-btn${completed?' is-completed':''}" type="button" data-calendar-event-complete="${escapeHTML(id)}" aria-pressed="${completed}" aria-label="${completed?'Reabrir':'Concluir'} evento ${escapeHTML(event.title)}" title="${completed?'Reabrir evento':'Concluir evento'}">✓</button>`;return dismiss?`<span class="calendar-event-buttons"><button class="calendar-event-dismiss" type="button" data-calendar-event-dismiss="${escapeHTML(id)}" aria-label="Remover ${escapeHTML(event.title)} da visão de eventos" title="Remover da visão">❌</button>${complete}</span>`:complete;}
  function plannerCalendarEventRow(event,date,{details=false}={}){const time=calendarEventTimeLabel(event),completed=calendarEventIsCompleted(event),past=calendarEventClass(event,date);if(!details)return `<div class="planner-calendar-event${past}${completed?' is-completed':''}">📅${time?` ${escapeHTML(time)} ·`:''} ${escapeHTML(event.title)}</div>`;const end=event.endAt&&!event.allDay?`–${new Date(event.endAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}`:'',location=String(event.location||'').trim(),description=String(event.description||'').trim();return `<article class="day-live-event${completed?' is-completed':''}"><div class="day-live-event-head"><time>${escapeHTML(event.allDay?'Dia todo':time+end)}</time><strong>${escapeHTML(event.title)}</strong>${calendarEventCompleteButton(event)}</div><div class="day-live-countdown" data-day-live-event="${escapeHTML(event.id)}">${escapeHTML(dashboardCountdownLabel(event))}</div>${location?`<p><b>Local:</b> ${escapeHTML(location)}</p>`:''}${description?`<p><b>Descrição:</b> ${escapeHTML(description)}</p>`:''}</article>`;}
  function toggleCalendarEventCompletion(eventId){const id=String(eventId||'');if(!id)return;const current=userSettings.calendarEventCompletions?.[id],completed=!Boolean(current?.completed),updatedAt=new Date(Math.max(Date.now(),(Date.parse(current?.updatedAt||'')||0)+1)).toISOString();userSettings.calendarEventCompletions={...userSettings.calendarEventCompletions,[id]:{completed,updatedAt}};saveUserSettings(false);renderTasks();renderHome();renderDashboard();if(session?.user?.id){void syncCloudAndWait().then(ok=>showToast(ok?`Evento ${completed?'concluído':'reaberto'} e sincronizado.`:`Estado salvo neste aparelho; sincronização pendente.`));}else showToast(`Evento ${completed?'concluído':'reaberto'} salvo neste aparelho. Entre na sua conta para sincronizar entre aparelhos.`);}
  function dismissCalendarEvent(eventId){const id=String(eventId||'');if(!id||calendarEventIsDismissed({id}))return;const current=userSettings.calendarEventDismissals?.[id],updatedAt=new Date(Math.max(Date.now(),(Date.parse(current?.updatedAt||'')||0)+1)).toISOString();userSettings.calendarEventDismissals={...userSettings.calendarEventDismissals,[id]:{dismissed:true,updatedAt}};saveUserSettings(false);renderTasks();renderHome();renderDashboard();if(session?.user?.id){void syncCloudAndWait().then(ok=>showToast(ok?'Evento removido da visão e sincronizado.':'Evento removido neste aparelho; sincronização pendente.'));}else showToast('Evento removido da visão neste aparelho. Entre na sua conta para sincronizar entre aparelhos.');}
  function setCalendarEvents(values){calendarEvents=(Array.isArray(values)?values:[]).map(normalizeCalendarEvent).filter(Boolean);localStorage.setItem(CALENDAR_EVENTS_KEY,JSON.stringify(calendarEvents));renderHomeEvents();if(currentPage==='home')renderHome();if(currentPage==='tasks'||currentPage==='dashboard')renderTasks();renderDashboard();}
  window.TNMCalendarBridge=Object.freeze({replaceEvents:setCalendarEvents});
  function persistGoogleCalendarToken(){try{if(googleCalendarAccessToken&&googleCalendarAccessTokenExpiresAt>Date.now()+60000)sessionStorage.setItem(GOOGLE_CALENDAR_TOKEN_KEY,JSON.stringify({accessToken:googleCalendarAccessToken,expiresAt:googleCalendarAccessTokenExpiresAt}));else sessionStorage.removeItem(GOOGLE_CALENDAR_TOKEN_KEY);}catch{}}
  function clearGoogleCalendarToken(){googleCalendarAccessToken='';googleCalendarAccessTokenExpiresAt=0;try{sessionStorage.removeItem(GOOGLE_CALENDAR_TOKEN_KEY);}catch{}}
  function calendarTokenIsValid(){return Boolean(googleCalendarAccessToken&&Date.now()<googleCalendarAccessTokenExpiresAt-60000);}
  function setCalendarStatus(message,failed=false){calendarStatusMessage=String(message||'');calendarStatusFailed=Boolean(failed);const node=$('calendarStatus');if(node){node.textContent=calendarStatusMessage;node.classList.toggle('is-error',calendarStatusFailed);}}
  function renderCalendarFilters(){
    const list=$('calendarFilters');if(!list)return;
    if(calendarTokenIsValid()&&!availableGoogleCalendars.length&&!calendarListLoadInProgress){calendarListLoadInProgress=true;setCalendarStatus('Carregando agendas autorizadas nesta aba…');void loadGoogleCalendars(googleCalendarAccessToken).catch(error=>{if(/401|unauthorized|invalid credentials/i.test(String(error?.message||'')))clearGoogleCalendarToken();setCalendarStatus(`Não consegui carregar as agendas: ${error?.message||'erro desconhecido'}`,true);}).finally(()=>{calendarListLoadInProgress=false;if(!calendarStatusFailed){const last=calendarLastSyncAt?new Date(calendarLastSyncAt):null;setCalendarStatus(last&&!Number.isNaN(last.getTime())?`Última sincronização: ${last.toLocaleString('pt-BR')}. Toque em Sincronizar para atualizar.`:'Agendas carregadas. Toque em Sincronizar para atualizar.');}renderCalendarSyncUI();});return;}
    if(!availableGoogleCalendars.length){list.innerHTML='<p class="muted calendar-picker-empty">Nenhum calendário carregado nesta aba. Conecte sua conta para listar e selecionar os calendários.</p><button type="button" class="btn small" data-connect-calendar>Conectar / carregar calendários</button>';return;}
    list.closest('.kanban-calendar-choices')?.querySelector('[data-connect-calendar]')?.remove();
    const selected=new Set(userSettings.calendarIds);
    list.innerHTML=availableGoogleCalendars.map(calendar=>{
      const meta=calendar.primary?'Agenda principal':calendar.accessRole==='owner'?'Sua agenda':calendar.accessRole==='reader'?'Compartilhada · leitura':'Compartilhada · edição';
      return `<label class="calendar-filter-row"><input type="checkbox" data-calendar-id="${escapeHTML(calendar.id)}"${selected.has(calendar.id)?' checked':''}><span><span class="calendar-filter-name">${escapeHTML(calendar.summary)}</span><small class="calendar-filter-meta">${escapeHTML(meta)}</small></span></label>`;
    }).join('');
  }
  function renderCalendarSyncUI(){
    const connect=$('calendarConnectBtn'),sync=$('calendarSyncBtn');if(!connect||!sync)return;
    const needsAuth=Boolean(GOOGLE_CALENDAR_CLIENT_ID&&!calendarTokenIsValid()&&availableGoogleCalendars.length);
    if(!calendarStatusMessage||(!calendarStatusFailed&&!calendarSyncInProgress&&needsAuth&&!calendarStatusMessage.startsWith('Autorização necessária nesta aba.'))){
      const last=calendarLastSyncAt?new Date(calendarLastSyncAt):null,valid=last&&!Number.isNaN(last.getTime());
      const lastLabel=valid?` Última sincronização: ${last.toLocaleString('pt-BR')}.`:'';
      setCalendarStatus(!GOOGLE_CALENDAR_CLIENT_ID?'Falta configurar a conexão OAuth do Google Calendar.':calendarTokenIsValid()?`Google Calendar autorizado nesta aba.${lastLabel}`:needsAuth?`Autorização necessária nesta aba.${lastLabel} Conecte novamente para atualizar.`:`Conecte sua conta para carregar as agendas.${lastLabel}`);
    }
    connect.disabled=!GOOGLE_CALENDAR_CLIENT_ID;connect.textContent=calendarTokenIsValid()?'Atualizar agendas':'Conectar Google Calendar';
    sync.disabled=!GOOGLE_CALENDAR_CLIENT_ID||!userSettings.calendarIds.length||calendarSyncInProgress;sync.textContent=calendarSyncInProgress?'Sincronizando…':'Sincronizar agora';
    renderCalendarFilters();
  }
  function requestGoogleCalendarAccessToken(){
    if(!GOOGLE_CALENDAR_CLIENT_ID)return Promise.reject(new Error('Client ID do Google Calendar não configurado.'));
    const oauth=window.google?.accounts?.oauth2;if(!oauth)return Promise.reject(new Error('O serviço de autorização do Google não carregou. Atualize a página e tente novamente.'));
    return new Promise((resolve,reject)=>{
      let settled=false,returnedToApp=false,focusTimer=0,flowTimer=0;
      const cleanup=()=>{clearTimeout(focusTimer);clearTimeout(flowTimer);document.removeEventListener('visibilitychange',onVisible);window.removeEventListener('focus',onFocus);window.removeEventListener('blur',onBlur);};
      const finish=(error,token)=>{if(settled)return;settled=true;cleanup();if(error)reject(error);else resolve(token);};
      const checkReturn=()=>{if(document.visibilityState==='hidden'){returnedToApp=true;return;}if(!returnedToApp)return;clearTimeout(focusTimer);focusTimer=setTimeout(()=>{if(!settled)finish(new Error('O Google não devolveu a autorização ao TNM. Aguarde o Google retornar ao TNM sem fechar a janela de login; depois tente novamente.'))},4000);};
      const onVisible=()=>{if(document.visibilityState==='hidden'){returnedToApp=true;clearTimeout(focusTimer);}else checkReturn();};
      const onFocus=()=>checkReturn(),onBlur=()=>{returnedToApp=true;};
      document.addEventListener('visibilitychange',onVisible);window.addEventListener('focus',onFocus);window.addEventListener('blur',onBlur);
      flowTimer=setTimeout(()=>finish(new Error('A autorização do Google expirou sem retornar ao TNM. Toque em Conectar e conclua a etapa de permissão na mesma janela.')),90000);
      try{
        const client=oauth.initTokenClient({client_id:GOOGLE_CALENDAR_CLIENT_ID,scope:'https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/tasks',callback:response=>{
          if(response?.error||!response?.access_token){clearGoogleCalendarToken();const code=String(response?.error||'');finish(new Error(response?.error_description|| (code==='access_denied'?'O acesso foi negado na tela do Google.':code==='popup_closed'?'A tela do Google foi fechada antes de concluir a autorização.':code||'O Google não concluiu a autorização.')));return;}
          googleCalendarAccessToken=String(response.access_token);googleCalendarAccessTokenExpiresAt=Date.now()+Math.max(60,Number(response.expires_in)||3600)*1000;persistGoogleCalendarToken();finish(null,googleCalendarAccessToken);
        },error_callback:error=>{const kind=String(error?.type||'');finish(new Error(kind==='popup_closed'?'A tela do Google foi fechada antes de concluir a autorização. Volte ao TNM e tente novamente.':kind==='popup_failed_to_open'?'O navegador bloqueou a janela do Google. Permita pop-ups para o TNM e tente novamente.':error?.message||'Não consegui abrir a janela de autorização do Google.'));}});
        client.requestAccessToken({prompt:googleWriteScopesGranted?'':'consent'});
      }catch(error){finish(error);}
    });
  }
  async function googleCalendarApi(url,token,options={}){
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);let response;
    try{response=await fetch(url,{...options,signal:controller.signal,headers:{Authorization:`Bearer ${token}`,Accept:'application/json',...(options.headers||{})}});}catch(error){if(error?.name==='AbortError')throw new Error('A chamada ao Google Calendar passou de 20 segundos. Tente sincronizar de novo.');throw error;}finally{clearTimeout(timeout);}
    let data={};try{data=await response.json();}catch{}
    if(!response.ok){if(response.status===401)clearGoogleCalendarToken();throw new Error(data.error?.message||`Google API respondeu ${response.status}.`);}
    return data;
  }
  async function ensureGoogleWriteToken(){if(!googleWriteScopesGranted||!calendarTokenIsValid())await requestGoogleCalendarAccessToken();if(!calendarTokenIsValid())throw new Error('Autorize novamente o Google para criar eventos e lembretes.');googleWriteScopesGranted=true;try{sessionStorage.setItem('tnm.googleWriteScopes.v1','1');}catch{}return googleCalendarAccessToken;}
  async function createGoogleCalendarEvent(title,startAt,endAt,description=''){const token=await ensureGoogleWriteToken(),body={summary:String(title).trim(),start:{dateTime:startAt,timeZone:'America/Sao_Paulo'},end:{dateTime:endAt,timeZone:'America/Sao_Paulo'},description:String(description||'').trim()};return googleCalendarApi('https://www.googleapis.com/calendar/v3/calendars/primary/events',token,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});}
  async function createGoogleTask(title,due,notes=''){const token=await ensureGoogleWriteToken();await loadGoogleTasks();const task={title:String(title).trim(),notes:String(notes||'').trim()};if(due)task.due=`${due}T00:00:00.000Z`;return googleCalendarApi(`https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(googleTaskListId)}/tasks`,token,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(task)});}
  async function loadGoogleTasks(){const token=await ensureGoogleWriteToken(),lists=await googleCalendarApi('https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=100',token),list=(lists.items||[]).find(item=>item.id===googleTaskListId)||(lists.items||[])[0];if(!list)return [];googleTaskListId=list.id;const params=new URLSearchParams({showCompleted:'false',showHidden:'false',maxResults:'100'}),items=[];for(let page=0;page<20;page++){const data=await googleCalendarApi(`https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(list.id)}/tasks?${params.toString()}`,token);items.push(...(data.items||[]));if(!data.nextPageToken)break;params.set('pageToken',data.nextPageToken);}return items.map(item=>({...item,taskListId:list.id}));}
  async function completeGoogleTask(taskId){const item=googleTasksCache.find(row=>row.id===String(taskId));if(!item)return;const token=await ensureGoogleWriteToken(),sourceId=taskIdFromGoogleTask(item),source=tasks.find(task=>task.id===sourceId&&!task.deletedAt);await googleCalendarApi(`https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(item.taskListId||googleTaskListId)}/tasks/${encodeURIComponent(item.id)}`,token,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'completed'})});googleTasksCache=googleTasksCache.filter(row=>row.id!==item.id);let message='Lembrete concluído no Google Tasks.';if(source&&!source.completedAt){const nextDate=toggleComplete(source.id,true),nextTask=nextDate?tasks.find(task=>task.id!==source.id&&!task.deletedAt&&!task.completedAt&&task.recurrence?.seriesId===source.recurrence?.seriesId&&task.executionDate===nextDate):null;if(nextTask){const created=await googleCalendarApi(`https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(item.taskListId||googleTaskListId)}/tasks`,token,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(googleTaskPayload(nextTask,nextDate))});if(!created?.id)throw new Error(`Lembrete concluído no TNM, mas o Google não confirmou a próxima ocorrência de “${nextTask.title}”.`);googleTasksCache.push({...created,taskListId:item.taskListId||googleTaskListId});const map={...(userSettings.googleTaskMigrationMap||{}),[nextTask.id]:{id:created.id,nextDate}};putGoogleMigrationMap(map);message='Concluído no Google e no TNM; próxima ocorrência criada.';}else message='Lembrete concluído no Google e no TNM.';}refreshGoogleTaskViews();showToast(message);}
  function googleTaskDetails(task){const lines=[],content=String(task.content||'').trim();if(content)lines.push(content);const subtasks=Array.isArray(task.subtasks)?task.subtasks:[];if(subtasks.length){lines.push('Checklist:');for(const item of subtasks){lines.push(`${item.completed?'[x]':'[ ]'} ${String(item.text||'').trim()}`);for(const comment of item.comments||[])if(String(comment.text||'').trim())lines.push(`  • ${String(comment.text).trim()}`);}}if(task.link)lines.push(`Link: ${task.link}`);if(task.recurrence){const r=normalizeRecurrence(task.recurrence,task.executionDate,task.id),labels={daily:'diariamente',weekly:'semanalmente',monthly:'mensalmente',yearly:'anualmente'},days=(r?.weekdays||[]).map(day=>['','segunda','terça','quarta','quinta','sexta','sábado','domingo'][day]).filter(Boolean);lines.push(`Recorrência do TNM: ${labels[r?.frequency]||r?.frequency||'recorrente'}${r?.interval>1?` a cada ${r.interval} ${r.frequency==='weekly'?'semanas':r.frequency==='monthly'?'meses':r.frequency==='yearly'?'anos':'dias'}`:''}${days.length?` · ${days.join(', ')}`:''}${r?.until?` · até ${r.until}`:''}. A API do Google Tasks não configura regras de repetição; o TNM criará a próxima ocorrência quando esta for concluída.`);}return lines.join('\n').slice(0,8000);}
  function googleTaskMarker(taskId){return `TNM-REMINDER-ID:${taskId}`;}
  function googleTaskMappedIds(id){const value=userSettings.googleTaskMigrationMap?.[id];return typeof value==='string'?[value]:Array.isArray(value?.ids)?value.ids:value?.id?[value.id]:[]}
  function taskIdFromGoogleTask(item){const line=String(item?.notes||'').split(/\r?\n/).find(text=>text.startsWith('TNM-REMINDER-ID:'));return line?line.slice('TNM-REMINDER-ID:'.length):'';}
  function googleTaskDate(task){return String(task?.due||'').slice(0,10);}
  function googleTaskPlannerVisible(item,localTasks=tasks){if(!item||item.completed||item.status==='completed'||item.deleted||item.hidden)return false;const date=googleTaskDate(item),sourceId=taskIdFromGoogleTask(item);if(!isDateKey(date))return false;return !localTasks.some(task=>!task.deletedAt&&!task.completedAt&&task.executionDate===date&&(task.id===sourceId||googleTaskMappedIds(task.id).includes(item.id)));}
  function googleTasksForDate(date,localTasks=tasks,cache=googleTasksCache){return cache.filter(item=>googleTaskPlannerVisible(item,localTasks)&&googleTaskDate(item)===date).sort((a,b)=>String(a.title||'').localeCompare(String(b.title||''),'pt-BR'));}
  function plannerGoogleTaskCard(item,date){const id=escapeHTML(item.id),title=escapeHTML(item.title||'Lembrete do Google Tasks'),badge=escapeHTML(formatDate(date,{day:'2-digit',month:'2-digit'}));return `<div class="kanban-quote-task kanban-reminder-row kanban-google-reminder-row week-google-task" data-reminder-row="${id}"><article class="task-card" draggable="false"><div class="task-main"><div class="task-title-row"><button class="task-open task-title" type="button" data-google-task-id="${id}" aria-label="Abrir detalhes de ${title}"><span class="kanban-reminder-badge">GOOGLE · ${badge}</span>${title}</button></div></div><div class="task-actions"><details class="task-menu reminder-popup-menu"><summary aria-label="Mais ações para ${title}" title="Mais ações">⋮</summary><div class="task-menu-popover"><button class="menu-action menu-complete" type="button" data-google-task-done="${id}">CONCLUIR</button><button class="menu-action menu-edit" type="button" data-google-task-edit="${id}">EDITAR</button><button class="menu-action menu-delete" type="button" data-google-task-delete="${id}">EXCLUIR</button></div></details></div></article></div>`;}
  function refreshGoogleTaskViews(){if(currentPage==='tasks')renderTasks();else renderKanban();refreshMobileKanbanDialog();}
  function googleTaskPayload(task,date){return {title:task.title,notes:[googleTaskMarker(task.id),googleTaskDetails(task)].filter(Boolean).join('\n'),...(date?{due:`${date}T00:00:00.000Z`}:{})};}
  function putGoogleMigrationMap(map){userSettings.googleTaskMigrationMap=map;userSettings.updatedAt=nowISO();saveUserSettings();}
  function recurrenceOccursOnDate(task,date){const rule=normalizeRecurrence(task?.recurrence,task?.executionDate,task?.id);if(!rule||!isDateKey(date)||date<rule.anchorDate||rule.until&&date>rule.until)return false;if(rule.frequency==='daily')return (dateOrdinal(date)-dateOrdinal(rule.anchorDate))%rule.interval===0;if(rule.frequency==='weekly'){const weeks=(dateOrdinal(startOfWeek(date))-dateOrdinal(startOfWeek(rule.anchorDate)))/7;return weeks>=0&&weeks%rule.interval===0&&rule.weekdays.includes(getIsoWeekday(date));}if(rule.frequency==='monthly'){const a=dateAtNoon(rule.anchorDate),d=dateAtNoon(date),months=(d.getFullYear()-a.getFullYear())*12+d.getMonth()-a.getMonth();return months>=0&&months%rule.interval===0&&d.getDate()===Math.min(a.getDate(),new Date(d.getFullYear(),d.getMonth()+1,0).getDate());}const a=dateAtNoon(rule.anchorDate),d=dateAtNoon(date),years=d.getFullYear()-a.getFullYear();return years>=0&&years%rule.interval===0&&d.getMonth()===a.getMonth()&&d.getDate()===Math.min(a.getDate(),new Date(d.getFullYear(),d.getMonth()+1,0).getDate());}
  function nextPendingRecurrence(task,afterDate){if(!task?.recurrence)return '';const rule=normalizeRecurrence(task.recurrence,task.executionDate,task.id);if(!rule)return '';const from=afterDate||todayKey();if(recurrenceOccursOnDate(task,from))return from;const next=nextRecurrenceDate(from,rule);return next&&(!rule.until||next<=rule.until)?next:'';}
  async function migrateTnmReminders(){
    const candidates=tasks.filter(task=>!task.deletedAt&&!task.completedAt&&isReminderTask(task)),series=new Map(),source=[];for(const task of candidates){if(!task.recurrence){source.push(task);continue;}const key=String(task.recurrence.seriesId||task.id);if(!series.has(key))series.set(key,[]);series.get(key).push(task);}for(const rows of series.values()){rows.sort((a,b)=>String(a.executionDate||'9999-12-31').localeCompare(String(b.executionDate||'9999-12-31'))||String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')));source.push(rows[0]);}const mapping={...(userSettings.googleTaskMigrationMap||{})},token=await ensureGoogleWriteToken();googleTasksCache=await loadGoogleTasks();let copied=0,updated=0,skipped=0;
    for(const task of source){
      const marker=googleTaskMarker(task.id),seriesIds=task.recurrence?new Set(candidates.filter(row=>row.recurrence?.seriesId===(task.recurrence.seriesId||task.id)).map(row=>row.id)):new Set([task.id]),allMarked=googleTasksCache.filter(item=>seriesIds.has(taskIdFromGoogleTask(item))&&!item.completed&&item.status!=='completed'&&!item.deleted&&!item.hidden),mappedRaw=mapping[task.id],mappedId=typeof mappedRaw==='string'?mappedRaw:Array.isArray(mappedRaw?.ids)?mappedRaw.ids[0]:mappedRaw?.id,existing=allMarked.find(item=>item.id===mappedId&&taskIdFromGoogleTask(item)===task.id)||allMarked.sort((a,b)=>googleTaskDate(a).localeCompare(googleTaskDate(b)))[0],sourceDate=task.executionDate||task.recurrence?.anchorDate||'',mappedNext=typeof mappedRaw==='object'&&isDateKey(mappedRaw.nextDate)?mappedRaw.nextDate:'',due=task.recurrence?(mappedNext||(sourceDate>=todayKey()?sourceDate:nextPendingRecurrence(task,todayKey()))):sourceDate,body=googleTaskPayload(task,due);
      if(existing){const extras=allMarked.filter(item=>item.id!==existing.id);/* Preserve existing Google Tasks; duplicates require individual review. */const same=existing.title===body.title&&String(existing.notes||'')===body.notes&&googleTaskDate(existing)===due;if(same){mapping[task.id]={id:existing.id,nextDate:due||null};if(extras.length){putGoogleMigrationMap(mapping);updated++;}else skipped++;continue;}const saved=await googleCalendarApi(`https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(existing.taskListId||googleTaskListId)}/tasks/${encodeURIComponent(existing.id)}`,token,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});googleTasksCache=googleTasksCache.map(item=>item.id===existing.id?{...existing,...saved,taskListId:existing.taskListId||googleTaskListId}:item);mapping[task.id]={id:existing.id,nextDate:due||null};updated++;putGoogleMigrationMap(mapping);continue;}
      const created=await googleCalendarApi(`https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(googleTaskListId)}/tasks`,token,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});if(!created?.id)throw new Error(`O Google não confirmou “${task.title}”.`);const row={...created,taskListId:googleTaskListId};googleTasksCache.push(row);mapping[task.id]={id:row.id,nextDate:due||null};putGoogleMigrationMap(mapping);copied++;
    }
    refreshGoogleTaskViews();showToast(`Sincronização concluída: ${copied} criado(s), ${updated} atualizado(s), ${skipped} sem mudança. Só uma ocorrência recorrente fica ativa; a próxima é criada quando ela for concluída.`,6000);
  }
  async function connectGoogleTasks(){googleTasksStatus='Conectando ao Google Tasks…';renderGoogleTasksSettings();try{await ensureGoogleWriteToken();googleTasksCache=await loadGoogleTasks();googleTasksStatus=`Conectado · ${googleTasksCache.length} lembrete(s) em aberto.`;}catch(error){googleTasksStatus=`Não consegui conectar: ${error.message}`;}renderGoogleTasksSettings();refreshGoogleTaskViews();}
  function renderGoogleTasksSettings(){const node=$('googleTasksStatus');if(node)node.textContent=googleTasksStatus||'Conecte para mostrar e criar lembretes do Google Tasks no quadrado GERAL.';}
  async function loadGoogleCalendars(token){
    const data=await googleCalendarApi('https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=250',token);
    availableGoogleCalendars=(Array.isArray(data.items)?data.items:[]).map(item=>({id:String(item.id||''),summary:String(item.summary||item.id||'Agenda'),primary:Boolean(item.primary),accessRole:String(item.accessRole||'reader')})).filter(item=>item.id).sort((a,b)=>a.primary?-1:b.primary?1:a.summary.localeCompare(b.summary,'pt-BR'));
    const ids=new Set(availableGoogleCalendars.map(item=>item.id));
    if(!userSettings.calendarIdsConfigured){const primary=availableGoogleCalendars.find(item=>item.primary)||availableGoogleCalendars[0];userSettings.calendarIds=primary?[primary.id]:[];userSettings.calendarIdsConfigured=true;saveUserSettings();}
    else {const kept=userSettings.calendarIds.filter(id=>ids.has(id));if(kept.length!==userSettings.calendarIds.length){userSettings.calendarIds=kept;saveUserSettings();}}
    localStorage.setItem(GOOGLE_CALENDARS_CACHE_KEY,JSON.stringify(availableGoogleCalendars));renderCalendarFilters();refreshOpenKanbanDialog();refreshMobileKanbanDialog();return availableGoogleCalendars;
  }
  async function fetchGoogleCalendarEvents(token,calendar){
    const base=`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendar.id)}/events`,weekBeginning=new Date(`${startOfWeek(todayKey())}T00:00:00`),params=new URLSearchParams({timeMin:weekBeginning.toISOString(),timeMax:new Date(Date.now()+365*86400000).toISOString(),singleEvents:'true',orderBy:'startTime',maxResults:'2500',showDeleted:'false'}),events=[];
    while(true){const data=await googleCalendarApi(`${base}?${params.toString()}`,token);for(const event of Array.isArray(data.items)?data.items:[])events.push({...event,id:`${calendar.id}:${event.id||makeId()}`,calendarId:calendar.id,summary:event.summary||calendar.summary});if(!data.nextPageToken)break;params.set('pageToken',data.nextPageToken);}
    return events;
  }
  async function syncGoogleCalendar(interactive=false){
    if(calendarSyncInProgress){if(Date.now()-calendarSyncStartedAt<75000)return;calendarSyncInProgress=false;setCalendarStatus('A tentativa anterior ficou presa e foi liberada. Iniciando uma nova sincronização…',true);}

    if(!GOOGLE_CALENDAR_CLIENT_ID){setCalendarStatus('Falta configurar a conexão OAuth do Google Calendar.',true);return;}
    if(!userSettings.calendarIds.length){setCalendarStatus(availableGoogleCalendars.length?'Marque pelo menos uma agenda para sincronizar.':'Conecte o Google Calendar para carregar as agendas.');renderCalendarSyncUI();return;}
    calendarSyncInProgress=true;calendarSyncStartedAt=Date.now();const currentRun=++calendarSyncRunId;renderCalendarSyncUI();
    try{
      let token=calendarTokenIsValid()?googleCalendarAccessToken:'';
      if(!token){if(!interactive){setCalendarStatus('Autorização expirada. Toque em “Sincronizar agora” para reconectar.');return;}token=await requestGoogleCalendarAccessToken();}
      if(!availableGoogleCalendars.length)await loadGoogleCalendars(token);
      const selected=userSettings.calendarIds.map(id=>availableGoogleCalendars.find(calendar=>calendar.id===id)).filter(Boolean);
      if(!selected.length){setCalendarStatus('Nenhuma agenda selecionada para sincronizar.');return;}
      let syncTimeoutId;const batches=await Promise.race([Promise.all(selected.map(calendar=>fetchGoogleCalendarEvents(token,calendar))),new Promise((_,reject)=>{syncTimeoutId=setTimeout(()=>reject(new Error('A sincronização do Calendar passou de 60 segundos e foi interrompida.')),60000);})]).finally(()=>clearTimeout(syncTimeoutId)),events=batches.flat();
      setCalendarEvents(events);calendarLastSyncAt=nowISO();localStorage.setItem(CALENDAR_SYNC_META_KEY,JSON.stringify(calendarLastSyncAt));
      setCalendarStatus(`Sincronizado às ${new Date(calendarLastSyncAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})} · ${getUpcomingCalendarEvents().length} eventos nos próximos 12 meses.`);
    }catch(error){setCalendarStatus(`Não consegui sincronizar: ${error?.message||'erro desconhecido'}`,true);}
    finally{if(currentRun===calendarSyncRunId){calendarSyncInProgress=false;calendarSyncStartedAt=0;}renderCalendarSyncUI();if(currentPage==='dashboard')renderDashboard();}
  }
  async function connectGoogleCalendar(){
    if(!GOOGLE_CALENDAR_CLIENT_ID){setCalendarStatus('Falta configurar a conexão OAuth do Google Calendar.',true);return;}
    setCalendarStatus('Aguardando autorização do Google Calendar…');
    try{const token=await requestGoogleCalendarAccessToken();await loadGoogleCalendars(token);if(!userSettings.calendarIds.length){setCalendarStatus('Agendas carregadas. Marque quais quer sincronizar.');return;}await syncGoogleCalendar(false);}
    catch(error){setCalendarStatus(`Não consegui conectar: ${error?.message||'erro desconhecido'}`,true);}
    finally{renderCalendarSyncUI();refreshOpenKanbanDialog();}
  }
  function handleCalendarFilterChange(event){
    const list=$('calendarFilters'),target=event?.target;
    if(target?.matches?.('input[data-calendar-id]')){const ids=new Set(userSettings.calendarIds||[]);target.checked?ids.add(target.dataset.calendarId):ids.delete(target.dataset.calendarId);userSettings.calendarIds=[...ids];}
    else if(list)userSettings.calendarIds=Array.from(list.querySelectorAll('input[data-calendar-id]:checked')).map(input=>input.dataset.calendarId).filter(Boolean);
    else return;
    userSettings.calendarIdsConfigured=true;saveUserSettings();renderCalendarFilters();
    if(!userSettings.calendarIds.length){setCalendarEvents([]);setCalendarStatus('Nenhuma agenda selecionada; os eventos foram removidos da Home.');renderCalendarSyncUI();refreshMobileKanbanDialog();return;}
    void syncGoogleCalendar(true).finally(()=>setTimeout(()=>{const dialog=$('kanbanColumnDialog');if(dialog?.open){if(dialog.dataset.mobileDashboard==='true')refreshMobileKanbanDialog();else if(dialog.dataset.columnKey==='events')openKanbanColumnDialog('events');}},180));
  }
  function startCalendarAutoSync(){
    if(calendarAutoSyncTimer)return;
    calendarAutoSyncTimer=window.setInterval(()=>{if(document.visibilityState!=='visible'||!userSettings.calendarIds.length)return;if(calendarSyncInProgress&&Date.now()-calendarSyncStartedAt<75000)return;if(calendarTokenIsValid())void syncGoogleCalendar(false);else {if(googleCalendarAccessToken)clearGoogleCalendarToken();setCalendarStatus('A autorização expirou. Toque em Conectar Google Calendar para reconectar.');}},15*60*1000);
  }
  function normalizeTag(value) {
    if (!value || typeof value !== 'object' || !String(value.id || '').trim() || !String(value.name || '').trim()) return null;
    return {id:String(value.id),name:String(value.name).trim().replace(/\s+/g,' ').slice(0,32),color:validTagColor(value.color)?String(value.color).toLowerCase():'#8bafff',createdAt:String(value.createdAt || nowISO()),updatedAt:String(value.updatedAt || value.createdAt || nowISO()),deletedAt:value.deletedAt?String(value.deletedAt):null};
  }
  function getTag(tagId) { return tags.find(tag=>tag.id===String(tagId) && !tag.deletedAt) || tags.find(tag=>tag.id==='vida') || DEFAULT_TAGS[0]; }
  function ensureDefaultTags(list) {
    const map=new Map((Array.isArray(list)?list:[]).map(item=>[item.id,item]));
    for (const item of DEFAULT_TAGS) {
      const existing=map.get(item.id);
      if(!existing)map.set(item.id,{...item});
      else if(item.id===FINANCE_ENTRY_TAG_ID||item.id===FINANCE_EXIT_TAG_ID)map.set(item.id,{...existing,name:item.name,color:item.color,deletedAt:null});
    }
    return Array.from(map.values()).map(normalizeTag).filter(Boolean);
  }
  function loadLocalTags() {
    const stored=readStored(TAGS_KEY,[]);
    tags=ensureDefaultTags(Array.isArray(stored)?stored.map(normalizeTag).filter(Boolean):[]);
    prunePageFilters();
    localStorage.setItem(TAGS_KEY,JSON.stringify(tags));
  }
  function saveTags(schedule=true) {
    tags=ensureDefaultTags(tags);prunePageFilters();
    localStorage.setItem(TAGS_KEY,JSON.stringify(tags));
    renderTasks(); renderHome(); renderDashboard(); renderNotes(); renderFilterButton(); renderLogs();
    if (schedule) scheduleSync();
  }
  function loadLocalData() {
    const storedTasks=readStored(TASKS_KEY,[]),storedNotes=readStored(NOTES_KEY,[]),storedLogs=readStored(LOGS_KEY,[]),storedFinance=readStored(FINANCE_KEY,[]);
    financeState=normalizeFinanceState(readStored(FINANCE_STATE_KEY,financeState));
    tasks=Array.isArray(storedTasks)?storedTasks.map(normalizeTask).filter(Boolean):[];
    notes=Array.isArray(storedNotes)?storedNotes.map(normalizeNote).filter(Boolean):[];
    logs=Array.isArray(storedLogs)?storedLogs.map(normalizeLog).filter(Boolean):[];
    finances=Array.isArray(storedFinance)?storedFinance.map(normalizeFinanceEntry).filter(Boolean):[];
  }
  function normalizeRecurrence(value,taskDate='',taskId='') {
    if(!value||typeof value!=='object')return null;
    const frequency=['daily','weekly','monthly','yearly'].includes(String(value.frequency))?String(value.frequency):'';
    const rawInterval=Number(value.interval??1),interval=Number.isInteger(rawInterval)?Math.min(999,Math.max(1,rawInterval)):1;
    const anchorDate=isDateKey(value.anchorDate)?String(value.anchorDate):isDateKey(taskDate)?String(taskDate):'';
    if(!frequency||!anchorDate)return null;
    const weekdays=Array.isArray(value.weekdays)?Array.from(new Set(value.weekdays.map(Number).filter(day=>Number.isInteger(day)&&day>=1&&day<=7))).sort((a,b)=>a-b):[];
    if(frequency==='weekly'&&!weekdays.length)weekdays.push(getIsoWeekday(anchorDate));
    return {frequency,interval,weekdays:frequency==='weekly'?weekdays:[],anchorDate,until:isDateKey(value.until)?String(value.until):null,seriesId:String(value.seriesId||taskId||'')};
  }
  function normalizeTaskSubtasks(value,fallbackCreatedAt=nowISO()) {
    if(!Array.isArray(value))return [];
    const rows=value.slice(0,50).map((item,index)=>{
      const raw=item&&typeof item==='object'?item:{text:item},text=String(raw.text??raw.title??'').trim().slice(0,180);
      if(!text)return null;
      const rawOrder=raw.order,rawDoneOrder=raw.completedOrder;
      const comments=Array.isArray(raw.comments)?raw.comments.map(comment=>{const entry=comment&&typeof comment==='object'?comment:{text:comment};return{id:String(entry.id||makeId()),text:String(entry.text||'').trim().slice(0,4000),createdAt:String(entry.createdAt||entry.created_at||fallbackCreatedAt)};}).filter(comment=>comment.text).slice(0,100):[];return {id:String(raw.id||makeId()),text,completed:raw.completed===true||raw.done===true||raw.checked===true,createdAt:String(raw.createdAt||raw.created_at||fallbackCreatedAt),completedAt:raw.completedAt||raw.completed_at?String(raw.completedAt||raw.completed_at):null,comments,order:rawOrder!==null&&rawOrder!==''&&Number.isFinite(Number(rawOrder))?Number(rawOrder):index,completedOrder:rawDoneOrder!==null&&rawDoneOrder!==''&&Number.isFinite(Number(rawDoneOrder))?Number(rawDoneOrder):null};
    }).filter(Boolean).sort((a,b)=>a.order-b.order);
    let doneOrder=0;
    return rows.map((item,index)=>{
      item.order=index;
      if(item.completed){if(item.completedOrder===null)item.completedOrder=doneOrder;doneOrder=Math.max(doneOrder,Number(item.completedOrder)+1);}
      else delete item.completedOrder;
      return item;
    });
  }

  function normalizeTask(value) {
    if (!value || typeof value !== 'object' || !String(value.title || '').trim()) return null;
    const legacyArea=value.area==='outros' ? 'outro' : (['vida','trabalho'].includes(value.area) ? value.area : 'vida');
    const storedTag=value.tagId || value.tag_id,id=String(value.id||makeId()),rawDate=value.executionDate||value.execution_date;
    const executionDate=isDateKey(rawDate)?String(rawDate):null,createdAt=String(value.createdAt||value.created_at||nowISO());
    return {
      id, title:String(value.title).trim().slice(0,180),
      content:String(value.content ?? value.details ?? '').slice(0,20000),link:normalizeLink(value.link ?? value.link_url ?? ''),
      tagId:String(storedTag==='outros' ? 'outro' : (storedTag || legacyArea)),executionDate,subtasks:normalizeTaskSubtasks(value.subtasks,createdAt),
      recurrence:normalizeRecurrence(value.recurrence,executionDate,id),
      sortOrder:Number.isFinite(Number(value.sortOrder ?? value.sort_order)) ? Number(value.sortOrder ?? value.sort_order) : 0,
      createdAt, updatedAt:String(value.updatedAt || value.updated_at || createdAt || nowISO()),
      completedAt:value.completedAt || value.completed_at ? String(value.completedAt || value.completed_at) : null,
      deletedAt:value.deletedAt || value.deleted_at ? String(value.deletedAt || value.deleted_at) : null
    };
  }
  function bytesToBase64(value) {
    const bytes=value instanceof Uint8Array?value:new Uint8Array(value);let binary='';
    for(let offset=0;offset<bytes.length;offset+=0x8000)binary+=String.fromCharCode(...bytes.subarray(offset,offset+0x8000));
    return btoa(binary);
  }
  function base64ToBytes(value) { const binary=atob(String(value));return Uint8Array.from(binary,char=>char.charCodeAt(0)); }
  async function derivePrivateKey(password,salt) {
    if(!globalThis.crypto?.subtle)throw new Error('Este aparelho não oferece criptografia segura.');
    const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  async function encryptPrivateValue(key,value) {
    const iv=crypto.getRandomValues(new Uint8Array(12)),plain=new TextEncoder().encode(JSON.stringify(value));
    const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,plain);
    return {iv:bytesToBase64(iv),ciphertext:bytesToBase64(encrypted)};
  }
  async function decryptPrivateValue(key,iv,ciphertext) {
    const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:base64ToBytes(iv)},key,base64ToBytes(ciphertext));
    return JSON.parse(new TextDecoder().decode(raw));
  }
  function normalizeHouseholdBills(value) {
    const rows=Array.isArray(value)?value:[],seen=new Set(),result=[];
    for(const row of rows){const id=String(row?.id||'').trim(),title=String(row?.title||'').trim().slice(0,100),day=Number(row?.day),amount=Number(row?.amount);if(!/^[a-z0-9-]{1,40}$/i.test(id)||seen.has(id)||!title||!Number.isInteger(day)||day<1||day>31||!Number.isFinite(amount)||amount<=0||amount>1000000000)continue;seen.add(id);const bill={id,title,day,amount:Math.round(amount*100)/100};if(isDateKey(row?.knownUntil))bill.knownUntil=String(row.knownUntil);result.push(bill);}
    return result;
  }
  function normalizeUserSettings(value) {
    const source=value&&typeof value==='object'?value:{},householdBills=Object.prototype.hasOwnProperty.call(source,'householdBills')?normalizeHouseholdBills(source.householdBills):DEFAULT_HOUSEHOLD_BILLS.map(item=>({...item})),rawCycles=source.householdBillCycles&&typeof source.householdBillCycles==='object'&&!Array.isArray(source.householdBillCycles)?source.householdBillCycles:{},householdBillCycles={};
    for(const [month,states] of Object.entries(rawCycles)){
      if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!states||typeof states!=='object'||Array.isArray(states))continue;
      const normalized={};
      for(const [billId,state] of Object.entries(states)){
        if(!/^[a-z0-9-]{1,40}$/i.test(billId)||!state||typeof state!=='object')continue;
        const rawAmount=Number(state.deductedAmount),deductedAmount=Number.isFinite(rawAmount)?Math.max(0,Math.round(rawAmount*100)/100):0;
        normalized[billId]={paid:Boolean(state.paid),deductedAmount,paidAt:String(state.paidAt||'')};
      }
      householdBillCycles[month]=normalized;
    }
    const rawDriveFiles=source.driveFilesByItem&&typeof source.driveFilesByItem==='object'&&!Array.isArray(source.driveFilesByItem)?source.driveFilesByItem:{},driveFilesByItem=Object.fromEntries(Object.entries(rawDriveFiles).map(([key,rows])=>[String(key).slice(0,350),Array.isArray(rows)?rows.filter(row=>row&&row.id&&row.mimeType).slice(0,50).map(row=>({id:String(row.id).slice(0,500),name:String(row.name||'').slice(0,200),mimeType:String(row.mimeType).slice(0,200),size:Math.max(0,Number(row.size)||0),createdAt:String(row.createdAt||''),encrypted:row.encrypted===true,nameIv:String(row.nameIv||''),nameCiphertext:String(row.nameCiphertext||''),dataIv:String(row.dataIv||'')})):[]]).filter(([,rows])=>rows.length)),calendarIds=Array.isArray(source.calendarIds)?Array.from(new Set(source.calendarIds.map(String))):[],rawEventCompletions=source.calendarEventCompletions&&typeof source.calendarEventCompletions==='object'&&!Array.isArray(source.calendarEventCompletions)?source.calendarEventCompletions:{},calendarEventCompletions={},rawEventDismissals=source.calendarEventDismissals&&typeof source.calendarEventDismissals==='object'&&!Array.isArray(source.calendarEventDismissals)?source.calendarEventDismissals:{},calendarEventDismissals={};
    for(const [eventId,state] of Object.entries(rawEventCompletions)){const id=String(eventId).slice(0,300);if(!id)continue;const row=state&&typeof state==='object'?state:{completed:Boolean(state),updatedAt:''};calendarEventCompletions[id]={completed:Boolean(row.completed),updatedAt:String(row.updatedAt||'1970-01-01T00:00:00.000Z')};}
    for(const [eventId,state] of Object.entries(rawEventDismissals)){const id=String(eventId).slice(0,300);if(!id)continue;const row=state&&typeof state==='object'?state:{dismissed:Boolean(state),updatedAt:''};calendarEventDismissals[id]={dismissed:Boolean(row.dismissed),updatedAt:String(row.updatedAt||'1970-01-01T00:00:00.000Z')};}
    const theme=source.theme==='light'?'light':'dark',rawSavingsGoals=Array.isArray(source.savingsGoals)?source.savingsGoals:[],savingsGoals=rawSavingsGoals.map(item=>{const id=String(item?.id||''),name=String(item?.name||'').trim().slice(0,100),targetNumber=Number(item?.targetAmount),savedNumber=Number(item?.savedAmount);return id&&name&&Number.isFinite(targetNumber)&&targetNumber>0?{id,name,targetAmount:Math.round(targetNumber*100)/100,savedAmount:Number.isFinite(savedNumber)?Math.max(0,Math.round(savedNumber*100)/100):0,createdAt:String(item?.createdAt||''),updatedAt:String(item?.updatedAt||'')}:null;}).filter(Boolean).slice(0,100);
    const rawHabits=Array.isArray(source.plannerHabits)?source.plannerHabits:[],plannerHabits=rawHabits.map(item=>({id:String(item?.id||''),name:String(item?.name||'').trim().slice(0,80),doneDates:Array.isArray(item?.doneDates)?Array.from(new Set(item.doneDates.map(String).filter(isDateKey))):[]})).filter(item=>item.id&&item.name).slice(0,100);
    const rawBasecamp=Array.isArray(source.basecampMessages)?source.basecampMessages:[],basecampMessages=rawBasecamp.map(item=>{const text=String(item?.text||'').trim().slice(0,5000),createdAt=String(item?.createdAt||''),id=String(item?.id||'');return text&&id?{id,text,tagId:String(item?.tagId||''),createdAt,updatedAt:String(item?.updatedAt||createdAt)}:null;}).filter(Boolean).slice(0,100);
    return {theme,calendarIds,calendarEventCompletions,calendarEventDismissals,driveFilesByItem,calendarIdsConfigured:Boolean(source.calendarIdsConfigured||calendarIds.length),dashboardPinnedEventId:String(source.dashboardPinnedEventId||'').slice(0,400),overdueTaskOrder:Array.isArray(source.overdueTaskOrder)?Array.from(new Set(source.overdueTaskOrder.map(String))):[],householdBillCycles,householdBills,householdBillsUpdatedAt:String(source.householdBillsUpdatedAt||'1970-01-01T00:00:00.000Z'),savingsGoals,plannerHabits,basecampMessages,taskKanbanStates:source.taskKanbanStates&&typeof source.taskKanbanStates==='object'&&!Array.isArray(source.taskKanbanStates)?source.taskKanbanStates:{},kanbanSortBy:source.kanbanSortBy&&typeof source.kanbanSortBy==='object'&&!Array.isArray(source.kanbanSortBy)?Object.fromEntries(Object.entries(source.kanbanSortBy).filter(([key,value])=>['myday','todo','doing','blocked','done','events','reminders'].includes(key)&&['manual','date','title','created'].includes(value))):{},kanbanManualOrderBy:source.kanbanManualOrderBy&&typeof source.kanbanManualOrderBy==='object'&&!Array.isArray(source.kanbanManualOrderBy)?Object.fromEntries(Object.entries(source.kanbanManualOrderBy).filter(([key,ids])=>(['myday','todo','doing','blocked','done','reminders'].includes(key)||key.startsWith('todo:'))&&Array.isArray(ids)).map(([key,ids])=>[key,Array.from(new Set(ids.map(String)))])):{},workFolders:Array.isArray(source.workFolders)?source.workFolders.map((item,index)=>({id:String(item?.id||''),name:String(item?.name||'').trim().slice(0,80),sortOrder:Number.isFinite(Number(item?.sortOrder))?Number(item.sortOrder):index,createdAt:String(item?.createdAt||''),updatedAt:String(item?.updatedAt||'')})).filter(item=>item.id&&item.name).slice(0,300):[],taskWorkFolderIds:source.taskWorkFolderIds&&typeof source.taskWorkFolderIds==='object'&&!Array.isArray(source.taskWorkFolderIds)?Object.fromEntries(Object.entries(source.taskWorkFolderIds).map(([taskId,folderId])=>[String(taskId),String(folderId)]).filter(([,folderId])=>folderId)):{},taskTagIds:source.taskTagIds&&typeof source.taskTagIds==='object'&&!Array.isArray(source.taskTagIds)?Object.fromEntries(Object.entries(source.taskTagIds).map(([id,ids])=>[String(id),Array.isArray(ids)?Array.from(new Set(ids.map(String).filter(Boolean))):[]]).filter(([,ids])=>ids.length)):{},archivedNoteIds:Array.isArray(source.archivedNoteIds)?Array.from(new Set(source.archivedNoteIds.map(String).filter(Boolean))).slice(0,10000):[],googleTaskMigrationMap:source.googleTaskMigrationMap&&typeof source.googleTaskMigrationMap==='object'&&!Array.isArray(source.googleTaskMigrationMap)?source.googleTaskMigrationMap:{},taskKanbanBlockers:source.taskKanbanBlockers&&typeof source.taskKanbanBlockers==='object'&&!Array.isArray(source.taskKanbanBlockers)?source.taskKanbanBlockers:{},myDayTaskIds:Array.isArray(source.myDayTaskIds)?Array.from(new Set(source.myDayTaskIds.map(String).filter(Boolean))).slice(0,500):[],kanbanCollapsedColumns:Array.isArray(source.kanbanCollapsedColumns)?Array.from(new Set(source.kanbanCollapsedColumns.map(String).filter(key=>['todo','doing','blocked','events','reminders','done'].includes(key)))):[],kanbanDoneMobileExpanded:Boolean(source.kanbanDoneMobileExpanded),plannerSubpage:'kanban',timezone:'America/Sao_Paulo',updatedAt:String(source.updatedAt||source.updated_at||'1970-01-01T00:00:00.000Z')};
  }
  function normalizePrivateVault(value) {
    if(!value||typeof value!=='object'||!value.salt||!value.verifierIv||!value.verifierCiphertext)return null;
    return {salt:String(value.salt),verifierIv:String(value.verifierIv),verifierCiphertext:String(value.verifierCiphertext),ownerId:String(value.ownerId||value.owner_id||''),updatedAt:String(value.updatedAt||value.updated_at||'1970-01-01T00:00:00.000Z')};
  }
  function normalizePrivateRow(value) {
    if(!value||typeof value!=='object'||!value.id)return null;
    const deletedAt=value.deletedAt||value.deleted_at?String(value.deletedAt||value.deleted_at):null;
    if(!deletedAt&&(!value.iv||!value.ciphertext))return null;
    return {id:String(value.id),iv:String(value.iv||''),ciphertext:String(value.ciphertext||''),createdAt:String(value.createdAt||value.created_at||nowISO()),updatedAt:String(value.updatedAt||value.updated_at||value.createdAt||value.created_at||nowISO()),deletedAt};
  }
  function normalizeLog(value) {
    if(!value||typeof value!=='object')return null;
    const isLocked=Boolean(value.isLocked??value.is_locked),content=String(value.content??value.log_text??value.text??'').trim().slice(0,20000);
    if(!content&&!isLocked)return null;
    return {id:String(value.id||makeId()),content:isLocked?'':content,isLocked,tagId:String(value.tagId??value.tag_id??''),createdAt:String(value.createdAt||value.created_at||nowISO()),updatedAt:String(value.updatedAt||value.updated_at||value.createdAt||value.created_at||nowISO()),deletedAt:value.deletedAt||value.deleted_at?String(value.deletedAt||value.deleted_at):null};
  }
  function bankTransactionToRow(item) { return {owner_id:session.user.id,transaction_key:item.transactionKey,occurred_at:item.occurredAt,description:item.description,display_name:item.displayName||'',direction:item.direction,amount:item.amount,account:item.account||'',source_message_id:item.sourceMessageId||'',source_consulted_at:item.sourceConsultedAt||item.occurredAt,is_internal_transfer:Boolean(item.isInternalTransfer),planner_version:1,updated_at:item.updatedAt||nowISO()}; }
  function normalizeBankTransaction(value) {
    if(!value||typeof value!=='object'||!String(value.transactionKey||value.transaction_key||'').trim())return null;
    const amount=Math.round(Number(value.amount)*100)/100,occurredAt=String(value.occurredAt||value.occurred_at||'');
    if(!Number.isFinite(amount)||amount<=0||!Number.isFinite(Date.parse(occurredAt))||!['income','expense'].includes(String(value.direction)))return null;
    return {transactionKey:String(value.transactionKey||value.transaction_key),occurredAt,description:String(value.description||'').trim().slice(0,180),displayName:String(value.displayName??value.display_name??'').trim().slice(0,180),updatedAt:String(value.updatedAt||value.updated_at||''),direction:String(value.direction),amount,account:String(value.account||''),sourceMessageId:String(value.sourceMessageId||value.source_message_id||''),sourceConsultedAt:String(value.sourceConsultedAt||value.source_consulted_at||''),isInternalTransfer:Boolean(value.isInternalTransfer??value.is_internal_transfer)};
  }
  bankTransactions=bankTransactions.map(normalizeBankTransaction).filter(Boolean);
  function mergeBankTransactions(local=[],remote=[]){const map=new Map(remote.map(value=>{const item=normalizeBankTransaction(value);return item?[item.transactionKey,item]:['',null];}).filter(([key,item])=>key&&item));for(const value of local){const item=normalizeBankTransaction(value);if(!item)continue;const old=map.get(item.transactionKey);if(!old){map.set(item.transactionKey,item);continue;}const itemAt=Date.parse(item.updatedAt)||0,oldAt=Date.parse(old.updatedAt)||0,label=item.displayName&&( !old.displayName||itemAt>oldAt)?item.displayName:old.displayName||item.displayName||'';map.set(item.transactionKey,{...old,...(itemAt>oldAt?{updatedAt:item.updatedAt}:{}),displayName:label});}return Array.from(map.values());}
  async function syncLocalBankDisplayNames(remoteValues=[]){if(!session?.user?.id||!CLOUD_READY)return false;const remoteMap=new Map(remoteValues.map(value=>{const item=normalizeBankTransaction(value);return item?[item.transactionKey,item]:['',null];}).filter(([key,item])=>key&&item)),local=bankTransactions.map(normalizeBankTransaction).filter(item=>item&&item.displayName);try{await Promise.all(local.map(item=>{const remote=remoteMap.get(item.transactionKey),localAt=Date.parse(item.updatedAt)||0,remoteAt=Date.parse(remote?.updatedAt||'')||0;if(remote?.displayName===item.displayName||remote?.displayName&&(!localAt||remoteAt>=localAt))return Promise.resolve();if(!remote)return cloudRequest('nmm_bank_transactions?on_conflict=owner_id,transaction_key',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(bankTransactionToRow(item))});return cloudRequest(`nmm_bank_transactions?owner_id=eq.${encodeURIComponent(session.user.id)}&transaction_key=eq.${encodeURIComponent(item.transactionKey)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({display_name:item.displayName,updated_at:item.updatedAt||nowISO()})});}));return true;}catch{return false;}}
  function normalizeFinanceState(value) {
    const source=value&&typeof value==='object'?value:{};
    const balanceRaw=source.accountBalance??source.account_balance,cashboxRaw=source.cashboxAmount??source.cashbox_amount;
    const balanceNumber=balanceRaw===null||balanceRaw===undefined||balanceRaw===''?null:Number(balanceRaw),cashboxNumber=cashboxRaw===null||cashboxRaw===undefined||cashboxRaw===''?null:Number(cashboxRaw);
    return {accountBalance:Number.isFinite(balanceNumber)?Math.round(balanceNumber*100)/100:null,balanceUpdatedAt:String(source.balanceUpdatedAt||source.balance_updated_at||''),cashboxAmount:Number.isFinite(cashboxNumber)?Math.round(cashboxNumber*100)/100:null,cashboxUpdatedAt:String(source.cashboxUpdatedAt||source.cashbox_updated_at||''),updatedAt:String(source.updatedAt||source.updated_at||'1970-01-01T00:00:00.000Z')};
  }
  function normalizeFinanceEntry(value) {
    if(!value||typeof value!=='object'||!String(value.title||'').trim())return null;
    const rawDate=value.date||value.movementDate||value.movement_date,date=isDateKey(rawDate)?String(rawDate):null;
    const kind=['income','expense'].includes(String(value.kind||value.direction))?String(value.kind||value.direction):'';
    const rawAmount=Number(value.amount),amount=Math.round(rawAmount*100)/100;
    if(!date||!kind||!Number.isFinite(amount)||amount<=0)return null;
    const status=['planned','realized'].includes(String(value.status))?String(value.status):'planned';
    const rawRule=value.recurrence&&typeof value.recurrence==='object'?value.recurrence:null;
    let recurrence=null,seriesId=String(value.seriesId||value.series_id||rawRule?.seriesId||'');
    let occurrenceNumber=Number(value.occurrenceNumber??value.occurrence_number)||null;
    let installmentCount=Number(value.installmentCount??value.installment_count)||null;
    if(rawRule&&rawRule.frequency==='monthly'&&isDateKey(rawRule.anchorDate)){
      installmentCount=Number(rawRule.installmentCount??rawRule.installment_count??installmentCount)||null;
      if(installmentCount)installmentCount=Math.min(240,Math.max(1,Math.floor(installmentCount)));
      recurrence={frequency:'monthly',anchorDate:String(rawRule.anchorDate),installmentCount,seriesStopped:Boolean(rawRule.seriesStopped)};
      if(!seriesId)seriesId=String(rawRule.seriesId||value.id||'');
    }
    if(occurrenceNumber)occurrenceNumber=Math.max(1,Math.floor(occurrenceNumber));
    return {id:String(value.id||makeId()),title:String(value.title).trim().slice(0,180),kind,tagId:kind==='income'?FINANCE_ENTRY_TAG_ID:FINANCE_EXIT_TAG_ID,amount,date,status,recurrence,seriesId,occurrenceNumber,installmentCount,createdAt:String(value.createdAt||value.created_at||nowISO()),updatedAt:String(value.updatedAt||value.updated_at||value.createdAt||value.created_at||nowISO()),deletedAt:value.deletedAt||value.deleted_at?String(value.deletedAt||value.deleted_at):null};
  }
  function normalizeNote(value) {
    if (!value || typeof value !== 'object') return null;
    const title=String(value.title || '').trim().slice(0,140), content=String(value.content || '').slice(0,20000),links=normalizeLinks(value.links,value.link ?? value.link_url ?? ''),link=links[0]||'';
    if (!title && !content.trim()&&!links.length) return null;
    const rawTags=value.tagIds ?? value.tag_ids ?? [];
    return {
      id:String(value.id || makeId()), title, content,link,links,isPinned:Boolean(value.isPinned ?? value.is_pinned ?? false),
      tagIds:Array.isArray(rawTags)?Array.from(new Set(rawTags.map(String))):[],
      sortOrder:Number.isFinite(Number(value.sortOrder ?? value.sort_order)) ? Number(value.sortOrder ?? value.sort_order) : 0,
      createdAt:String(value.createdAt || value.created_at || nowISO()), updatedAt:String(value.updatedAt || value.updated_at || value.createdAt || value.created_at || nowISO()),
      deletedAt:value.deletedAt || value.deleted_at ? String(value.deletedAt || value.deleted_at) : null
    };
  }
  function refreshOpenKanbanDialog(){const dialog=$('kanbanColumnDialog');if(!dialog?.open)return;if(dialog.dataset.mobileDashboard==='true'){refreshMobileKanbanDialog();return;}if(['events','reminders','doing','todo','blocked','done'].includes(dialog.dataset.columnKey))openKanbanColumnDialog(dialog.dataset.columnKey);}
  function saveTasks(schedule=true) {
    localStorage.setItem(TASKS_KEY,JSON.stringify(tasks));
    renderTasks();
    renderHome();renderDashboard();refreshOpenKanbanDialog();
    if (schedule) scheduleSync();
  }
  function saveNotes(schedule=true) {
    localStorage.setItem(NOTES_KEY,JSON.stringify(notes));
    renderNotes();renderHome();renderDashboard();
    if (schedule) scheduleSync();
  }
  function saveLogs(schedule=true) {
    localStorage.setItem(LOGS_KEY,JSON.stringify(logs));
    renderLogs();renderHome();renderDashboard();
    if(schedule)scheduleSync();
  }
  function saveFinanceEntries(schedule=true) {
    finances=finances.map(normalizeFinanceEntry).filter(Boolean);
    localStorage.setItem(FINANCE_KEY,JSON.stringify(finances));createAutomaticBackup(false);renderFinancePage();renderHome();renderDashboard();
    if(schedule)scheduleSync();
  }
  function householdBillScopeKey(ownerId) { return `${HOUSEHOLD_BILL_SCOPE_PREFIX}${encodeURIComponent(String(ownerId))}`; }
  function readHouseholdBillScope(ownerId) {
    try {
      const stored=JSON.parse(localStorage.getItem(householdBillScopeKey(ownerId))||'null');
      if(!stored||stored.ownerId!==String(ownerId))return null;
      const normalized=normalizeUserSettings({householdBills:stored.householdBills,householdBillCycles:stored.householdBillCycles,householdBillsUpdatedAt:stored.updatedAt});
      return {ownerId:String(ownerId),householdBills:normalized.householdBills,householdBillCycles:normalized.householdBillCycles,updatedAt:normalized.householdBillsUpdatedAt};
    } catch { return null; }
  }
  function persistHouseholdBillScope(ownerId=session?.user?.id) {
    const owner=String(ownerId||'');if(!owner||owner!==householdBillScopeOwner)return false;
    const normalized=normalizeUserSettings(userSettings),snapshot={ownerId:owner,householdBills:normalized.householdBills,householdBillCycles:normalized.householdBillCycles,updatedAt:normalized.householdBillsUpdatedAt};
    localStorage.setItem(householdBillScopeKey(owner),JSON.stringify(snapshot));householdBillScopeSnapshot=snapshot;return true;
  }
  function activateHouseholdBillScope(ownerId=session?.user?.id) {
    const owner=String(ownerId||'');if(owner===householdBillScopeOwner)return;
    if(householdBillScopeOwner)persistHouseholdBillScope(householdBillScopeOwner);
    householdBillScopeOwner=owner;householdBillScopeSnapshot=owner?readHouseholdBillScope(owner):null;householdBillScopeReady=!owner;
    const source=owner?(householdBillScopeSnapshot||{householdBills:[],householdBillCycles:{},updatedAt:'1970-01-01T00:00:00.000Z'}):unscopedHouseholdBillState;
    userSettings=normalizeUserSettings({...userSettings,householdBills:source.householdBills,householdBillCycles:source.householdBillCycles,householdBillsUpdatedAt:source.updatedAt});
  }
  function applyRemoteHouseholdBillScope(remoteRow) {
    const owner=String(session?.user?.id||'');if(!owner||owner!==householdBillScopeOwner)throw new Error('Isolamento local das contas fixas não está pronto.');
    if(remoteRow&&String(remoteRow.owner_id)!==owner)throw new Error('A linha remota não pertence à conta ativa.');
    const remoteData=remoteRow?.data&&typeof remoteRow.data==='object'&&!Array.isArray(remoteRow.data)?remoteRow.data:{},remoteHasBills=Boolean(remoteRow&&Object.prototype.hasOwnProperty.call(remoteData,'householdBills'));
    const remoteUpdatedAt=String(remoteData.householdBillsUpdatedAt||remoteRow?.updated_at||remoteData.updatedAt||'1970-01-01T00:00:00.000Z'),local=householdBillScopeSnapshot||readHouseholdBillScope(owner);
    let chosen=null;
    if(local&&(!remoteHasBills||(Date.parse(local.updatedAt)||0)>=(Date.parse(remoteUpdatedAt)||0)))chosen=local;
    else if(remoteHasBills){const remote=normalizeUserSettings(remoteData);chosen={ownerId:owner,householdBills:remote.householdBills,householdBillCycles:remote.householdBillCycles,updatedAt:remoteUpdatedAt};}
    else {
      // Legacy releases stored payment history in the owner's remote settings,
      // while the list itself was built into the app. Keep both on first migration.
      const legacy=normalizeUserSettings(remoteData);
      chosen={ownerId:owner,householdBills:DEFAULT_HOUSEHOLD_BILLS.map(bill=>({...bill})),householdBillCycles:legacy.householdBillCycles,updatedAt:'1970-01-01T00:00:00.000Z'};
    }
    userSettings=normalizeUserSettings({...userSettings,householdBills:chosen.householdBills,householdBillCycles:chosen.householdBillCycles,householdBillsUpdatedAt:chosen.updatedAt});
    householdBillScopeSnapshot=chosen;persistHouseholdBillScope(owner);householdBillScopeReady=true;
  }
  function reconcileHouseholdBillsForCloudSync(remoteRow) {
    applyRemoteHouseholdBillScope(remoteRow);
    return userSettings;
  }
  // Reconcile the per-list version before building the settings payload; update existing rows conditionally, never by blind upsert.
  function settingsWriteRequest(remoteRow,ownerId=session?.user?.id) {
    const owner=String(ownerId||'');
    if(!owner||owner!==householdBillScopeOwner)throw new Error('Isolamento local das configurações não está pronto.');
    if(remoteRow){
      if(String(remoteRow.owner_id)!==owner)throw new Error('A linha remota não pertence à conta ativa.');
      const remoteUpdatedAt=String(remoteRow.updated_at||'');
      if(!remoteUpdatedAt||!Number.isFinite(Date.parse(remoteUpdatedAt)))throw new Error('A versão remota das configurações não permite uma gravação condicional segura.');
      return {path:`nmm_user_settings?owner_id=eq.${encodeURIComponent(owner)}&planner_version=eq.1&updated_at=eq.${encodeURIComponent(remoteUpdatedAt)}`,method:'PATCH',headers:{Prefer:'return=representation'}};
    }
    return {path:'nmm_user_settings?on_conflict=owner_id',method:'POST',headers:{Prefer:'resolution=ignore-duplicates,return=representation'}};
  }
  function persistUserSettingsLocal() {
    if(session?.user?.id){
      if(String(session.user.id)!==householdBillScopeOwner)return false;
      persistHouseholdBillScope(session.user.id);
      localStorage.setItem(USER_SETTINGS_KEY,JSON.stringify({...userSettings,householdBills:unscopedHouseholdBillState.householdBills,householdBillCycles:unscopedHouseholdBillState.householdBillCycles,householdBillsUpdatedAt:unscopedHouseholdBillState.updatedAt}));
      return true;
    }
    unscopedHouseholdBillState={householdBills:normalizeHouseholdBills(userSettings.householdBills),householdBillCycles:normalizeUserSettings({householdBills:[],householdBillCycles:userSettings.householdBillCycles}).householdBillCycles,updatedAt:String(userSettings.householdBillsUpdatedAt||'1970-01-01T00:00:00.000Z')};
    localStorage.setItem(USER_SETTINGS_KEY,JSON.stringify(userSettings));return true;
  }
  function saveUserSettings(schedule=true,householdBillsChanged=false) {
    const updatedAt=nowISO();userSettings=normalizeUserSettings({...userSettings,...(householdBillsChanged?{householdBillsUpdatedAt:updatedAt}:{}),updatedAt});applyTheme();
    persistUserSettingsLocal();renderHome();renderDashboard();
    if(schedule)scheduleSync();
  }
  function persistPrivateVault(schedule=true) {
    if(privateVault)localStorage.setItem(PRIVATE_VAULT_KEY,JSON.stringify(privateVault));
    else localStorage.removeItem(PRIVATE_VAULT_KEY);
    localStorage.setItem(PRIVATE_ROWS_KEY,JSON.stringify(privateCipherRows));
    if(schedule)scheduleSync();
  }
  function renderPrivateNotes() {
    const setup=$('privateSetupPanel'),unlock=$('privateUnlockPanel'),opened=$('privateUnlockedPanel'),list=$('privateNotesList');
    if(!setup||!unlock||!opened||!list)return;
    setup.hidden=Boolean(privateVault);unlock.hidden=!privateVault||privateNotesUnlocked;opened.hidden=!privateNotesUnlocked;
    if(!privateNotesUnlocked){list.innerHTML='';$('privateNoteForm').hidden=true;return;}
    const ordered=privateNotes.filter(note=>!note.deletedAt&&note.kind!=='log'&&hasSelectedTag(note.tagIds||[],'notes')).sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));
    list.innerHTML=ordered.length?ordered.map(note=>{const linksHtml=linksPreview(noteLinks(note)),tagIds=Array.isArray(note.tagIds)?note.tagIds:[],tagsHtml=tagIds.map(id=>tags.find(tag=>tag.id===id&&!tag.deletedAt)).filter(Boolean).map(tag=>`<span class="note-tag-pill" style="border-color:${escapeHTML(tag.color)}66;color:${escapeHTML(tag.color)}">${escapeHTML(tag.name)}</span>`).join('');return `<article class="private-note-card"><button class="private-note-open" type="button" data-private-edit="${escapeHTML(note.id)}"><h4>${escapeHTML(note.title||'Nota privada')}</h4><p>${formatNoteContent(note.content)}</p></button>${linksHtml?`<div class="note-links-preview">${linksHtml}</div>`:''}${tagsHtml?`<div class="note-tags-preview">${tagsHtml}</div>`:''}<div class="private-note-actions"><button type="button" data-private-duplicate="${escapeHTML(note.id)}">DUPLICAR</button><button type="button" data-private-delete="${escapeHTML(note.id)}">EXCLUIR</button></div></article>`;}).join(''):'<p class="empty">Nenhuma nota privada.</p>';
  }
  function attachDateQuickButtons(root=document){root.querySelectorAll?.('input[type="date"]').forEach(input=>{if(input.dataset.quickDatesReady)return;input.dataset.quickDatesReady='true';const row=document.createElement('div');row.className='date-quick-actions';row.setAttribute('role','group');row.setAttribute('aria-label','Atalhos de data');row.innerHTML='<button type="button" data-date-preset="today">HOJE</button><button type="button" data-date-preset="tomorrow">AMANHÃ</button><button type="button" data-date-preset="next-monday">SEMANA QUE VEM</button>';if(input.id==='executionDate'){row.classList.add('task-date-quick-actions');const grid=input.closest('.task-details-grid'),anchor=grid?.querySelector('.task-detail-recurrence');if(grid&&anchor)anchor.after(row);else input.insertAdjacentElement('afterend',row);}else input.insertAdjacentElement('afterend',row);});}
  document.addEventListener('click',event=>{const button=event.target.closest('[data-date-preset]');if(!button)return;const field=button.closest('.task-date-quick-actions')?$('executionDate'):button.parentElement?.previousElementSibling;if(!field||field.type!=='date')return;const today=todayKey(),weekday=new Date().getDay(),mondayOffset=((8-weekday)%7)||7;field.value=button.dataset.datePreset==='today'?today:button.dataset.datePreset==='tomorrow'?addDays(today,1):addDays(today,mondayOffset);field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));});
  function renderNotesMode() {
    $('normalNotesView').hidden=privateNotesMode;$('privateNotesView').hidden=!privateNotesMode;
    $('regularNotesTab').setAttribute('aria-selected',String(!privateNotesMode));$('privateNotesTab').setAttribute('aria-selected',String(privateNotesMode));
    const addButton=$('notesDockAddBtn');if(addButton)addButton.textContent=privateNotesMode?'＋ NOTA PRIVADA':'＋ NOTA';
    renderPrivateNotes();
  }
  function setNotesMode(mode) {
    const wantPrivate=mode==='private';
    if(!wantPrivate&&pendingPrivateMoveId)pendingPrivateMoveId='';
    if(!wantPrivate&&privateNotesUnlocked&&privateNoteDirty){void lockPrivateNotes().then(ok=>{if(ok)setNotesMode('public');});return;}
    if(!wantPrivate&&privateNotesUnlocked)void lockPrivateNotes();
    privateNotesMode=wantPrivate;renderNotesMode();
  }
  function applyTheme(){document.body.dataset.theme=userSettings.theme==='light'?'light':'dark';const meta=document.querySelector('meta[name=theme-color]');if(meta)meta.content=userSettings.theme==='light'?'#f4f6fa':'#0b1020';}
  function setTheme(theme){if(!['dark','light'].includes(theme)||userSettings.theme===theme)return;userSettings.theme=theme;saveUserSettings();applyTheme();renderSettings();}

  let driveAccessToken='',driveExpiresAt=0,driveEmail='',driveBusy=false,driveStatusMessage='',pendingClipboardDriveFiles=[];
  function driveAuthorized(){return Boolean(driveAccessToken&&driveExpiresAt>Date.now()+30000)}
  function renderDriveSettings(){const status=$('driveConnectionStatus'),connect=$('driveConnectBtn'),disconnect=$('driveDisconnectBtn');if(status)status.textContent=driveStatusMessage||(driveAuthorized()?`Google Drive conectado nesta aba como ${driveEmail||'conta selecionada'}.`:driveEmail?`Última conta escolhida: ${driveEmail}. Conecte novamente para anexar.`:'Conecte uma conta do Drive, independente do Calendário.');if(connect)connect.textContent=driveAuthorized()?'Trocar conta do Drive':'Conectar / escolher conta do Drive';if(disconnect)disconnect.hidden=!driveEmail&&!driveAuthorized();}
  function connectDriveAccount(){
    if(!GOOGLE_CALENDAR_CLIENT_ID){showToast('A conexão Google do TNM precisa estar configurada para autorizar o Drive.',5000);return;}
    const oauth=window.google?.accounts?.oauth2;if(!oauth){showToast('O serviço Google ainda não carregou. Atualize o TNM e tente novamente.',5000);return;}
    let settled=false,returned=false,focusTimer=0,flowTimer=0;const setStatus=message=>{driveStatusMessage=message;renderDriveSettings();};
    const cleanup=()=>{clearTimeout(focusTimer);clearTimeout(flowTimer);document.removeEventListener('visibilitychange',onVisible);window.removeEventListener('focus',onFocus);window.removeEventListener('blur',onBlur);};
    const finish=(message,ok=false)=>{if(settled)return;settled=true;cleanup();setStatus(message);showToast(message,ok?4000:6000);};
    const checkReturn=()=>{if(document.visibilityState==='hidden'){returned=true;return;}if(!returned)return;clearTimeout(focusTimer);focusTimer=setTimeout(()=>{if(!settled)finish('O Google não devolveu a autorização ao TNM. Aguarde o Google retornar ao TNM sem fechar a janela de login; depois tente de novo.')},4000);};
    const onVisible=()=>{if(document.visibilityState==='hidden'){returned=true;clearTimeout(focusTimer);}else checkReturn();},onFocus=()=>checkReturn(),onBlur=()=>{returned=true;};document.addEventListener('visibilitychange',onVisible);window.addEventListener('focus',onFocus);window.addEventListener('blur',onBlur);
    setStatus('Aguardando o Google. Conclua a tela de permissão sem fechá-la; ela deve retornar ao TNM.');flowTimer=setTimeout(()=>finish('A autorização expirou sem retornar ao TNM. Volte ao app, toque em Conectar e conclua “Continuar” na tela do Google.'),90000);
    try{const client=oauth.initTokenClient({client_id:GOOGLE_CALENDAR_CLIENT_ID,scope:'https://www.googleapis.com/auth/drive.file',include_granted_scopes:true,callback:response=>{if(response?.error||!response?.access_token){const code=String(response?.error||'');finish(response?.error_description||(code==='access_denied'?'O Google negou o acesso. Verifique se essa conta está na lista de usuários de teste.':code==='popup_closed'?'A tela do Google foi fechada antes de concluir a autorização.':code||'O Google não concluiu a autorização.'));return;}driveAccessToken=String(response.access_token);driveExpiresAt=Date.now()+Math.max(60,Number(response.expires_in)||3600)*1000;driveEmail='conta Google escolhida';finish('Drive autorizado nesta aba. Conta separada do Calendar.',true);},error_callback:error=>{const kind=String(error?.type||'');finish(kind==='popup_closed'?'A tela do Google foi fechada antes de concluir a autorização. Volte ao TNM e tente novamente.':kind==='popup_failed_to_open'?'O navegador bloqueou a janela do Google. Permita pop-ups para o TNM e tente novamente.':error?.message||'Não consegui abrir a janela de autorização do Google.');}});client.requestAccessToken({prompt:'select_account'});}catch(error){finish(`Não consegui iniciar a autorização: ${error?.message||error}`);}
  }
  function disconnectDrive(){driveAccessToken='';driveExpiresAt=0;driveEmail='';driveStatusMessage='';renderDriveSettings();showToast('A conexão do Drive foi removida desta aba.');}
  async function driveApi(url,options={}){if(!driveAuthorized())throw new Error('Conecte o Google Drive em Configurações.');const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),25000);let response;try{response=await fetch(url,{...options,signal:controller.signal,headers:{Authorization:`Bearer ${driveAccessToken}`,...(options.headers||{})}});}catch(error){if(error?.name==='AbortError')throw new Error('A chamada ao Drive passou de 25 segundos. Tente novamente.');throw error;}finally{clearTimeout(timeout);}let result={};try{result=await response.json();}catch{}if(!response.ok){if(response.status===401){driveAccessToken='';driveExpiresAt=0;renderDriveSettings();}const reason=result.error?.message||`Google Drive respondeu ${response.status}.`;if(response.status===403)throw new Error(`O Google bloqueou a permissão do Drive (${reason}). Confira se a API Google Drive está ativada no projeto OAuth e se a conta escolhida pode usar o app.`);throw new Error(reason);}return result;}
  async function driveFolder(){const q=encodeURIComponent("name='TNM Anexos' and mimeType='application/vnd.google-apps.folder' and trashed=false"),found=await driveApi(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&pageSize=5`);if(found.files?.[0]?.id)return found.files[0].id;const made=await driveApi('https://www.googleapis.com/drive/v3/files?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'TNM Anexos',mimeType:'application/vnd.google-apps.folder'})});if(!made.id)throw new Error('Não consegui criar a pasta TNM Anexos.');return made.id;}
  function driveScopeKey(scope,id){return `${scope}:${id}`}
  function driveItemId(scope){return scope==='task'?$('taskId').value:scope==='note'?$('noteId').value:scope==='finance'?$('financeId').value:$('privateNoteId').value}
  function driveRows(scope,id){return scope==='private'?(privateNotes.find(note=>note.id===String(id))?.driveFiles||[]):(userSettings.driveFilesByItem?.[driveScopeKey(scope,id)]||[])}
  async function privateFilename(row){if(!privateCryptoKey)throw new Error('Desbloqueie o cofre antes de abrir anexos privados.');const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:base64ToBytes(row.nameIv)},privateCryptoKey,base64ToBytes(row.nameCiphertext));return new TextDecoder().decode(plain)}
  function driveList(scope,id){const root=document.querySelector(`[data-attachment-scope="${scope}"]`),list=root?.querySelector('[data-drive-list]');if(!list)return;if(!id){list.innerHTML='<p class="drive-attachment-empty">Salve o item primeiro para anexar arquivos.</p>';return;}const rows=driveRows(scope,id);list.innerHTML=rows.length?rows.map(row=>`<div class="drive-attachment-row"><a href="#" data-drive-open="${escapeHTML(row.id)}" data-drive-scope="${scope}" data-drive-record="${escapeHTML(id)}">${escapeHTML(scope==='private'?'🔒 Arquivo privado':row.name)}</a><span class="drive-attachment-actions"><button class="btn small" type="button" data-drive-download="${escapeHTML(row.id)}" data-drive-scope="${scope}" data-drive-record="${escapeHTML(id)}">Baixar</button><button class="btn ghost small" type="button" data-drive-remove="${escapeHTML(row.id)}" data-drive-scope="${scope}" data-drive-record="${escapeHTML(id)}" aria-label="Remover arquivo">×</button></span></div>`).join(''):'<p class="drive-attachment-empty">Nenhum arquivo anexado.</p>';}
  async function renderDriveAttachments(scope,id){const root=document.querySelector(`[data-attachment-scope="${scope}"]`);if(!root)return;const list=root.querySelector('[data-drive-list]'),status=root.querySelector('.drive-upload-status');if(!id){driveList(scope,'');if(status)status.textContent='';return;}const rows=driveRows(scope,id);if(scope==='private'){if(rows.length&&!privateCryptoKey){list.innerHTML='<p class="drive-attachment-empty">Desbloqueie o cofre para ver os arquivos privados.</p>';if(status)status.textContent=`${rows.length} arquivo(s) anexado(s).`;return;}try{for(const row of rows)await privateFilename(row);}catch(error){list.innerHTML=`<p class="drive-attachment-empty">${escapeHTML(error.message)}</p>`;if(status)status.textContent=`${rows.length} arquivo(s) anexado(s).`;return;}}driveList(scope,id);if(status)status.textContent=`${rows.length} arquivo(s) anexado(s).`;}
  async function persistDriveMetadata(){userSettings.updatedAt=nowISO();persistUserSettingsLocal();if(session?.user?.id){scheduleSync();const ok=await syncCloudAndWait();if(!ok)throw new Error('O TNM não confirmou a sincronização do vínculo do anexo; tentará novamente.');}}
  async function encryptPrivateFile(file){if(!privateCryptoKey)throw new Error('Desbloqueie o cofre para anexar arquivos privados.');if(file.size>25*1024*1024)throw new Error('Anexos privados têm limite de 25 MB.');const iv=crypto.getRandomValues(new Uint8Array(12)),data=new Uint8Array(await file.arrayBuffer()),ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},privateCryptoKey,data),nameIv=crypto.getRandomValues(new Uint8Array(12)),nameCiphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv:nameIv},privateCryptoKey,new TextEncoder().encode(file.name));return {blob:new Blob([ciphertext],{type:'application/octet-stream'}),nameIv:bytesToBase64(nameIv),nameCiphertext:bytesToBase64(nameCiphertext),dataIv:bytesToBase64(iv)};}
  async function uploadDrive(scope,input,filesOverride=null){if(driveBusy)return;const recordId=driveItemId(scope);if(!recordId){showToast('Salve o item antes de anexar.');if(input)input.value='';return;}if(scope==='private'&&!privateCryptoKey){showToast('Desbloqueie o cofre privado antes de anexar.');if(input)input.value='';return;}if(!driveAuthorized()){connectDriveAccount();showToast('Conecte a conta do Drive nas Configurações e selecione o arquivo novamente.',5000);if(input)input.value='';return;}const files=Array.from(filesOverride||input?.files||[]),root=input?.closest('.drive-attachments')||document.querySelector(`[data-attachment-scope="${scope}"]`),status=root?.querySelector('.drive-upload-status'),key=driveScopeKey(scope,recordId);driveBusy=true;try{const parent=await driveFolder();for(const file of files){if(file.size>(scope==='private'?25:50)*1024*1024)throw new Error(`${file.name}: o limite é ${scope==='private'?25:50} MB.`);if(status)status.textContent=`Enviando ${file.name}…`;const encrypted=scope==='private'?await encryptPrivateFile(file):null,content=encrypted?.blob||file,driveMeta={name:scope==='private'?`${crypto.randomUUID()}.tnm-private`:file.name,parents:[parent],description:scope==='private'?'TNM private encrypted attachment':`TNM attachment ${scope} ${recordId}`},boundary=`tnm_${crypto.randomUUID().replace(/-/g,'')}`,body=new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(driveMeta)}\r\n--${boundary}\r\nContent-Type: ${scope==='private'?'application/octet-stream':file.type||'application/octet-stream'}\r\n\r\n`,content,`\r\n--${boundary}--`]),uploadUrl='https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size',response=await fetch(uploadUrl,{method:'POST',headers:{Authorization:`Bearer ${driveAccessToken}`,'Content-Type':`multipart/related; boundary=${boundary}`},body});let uploaded={};try{uploaded=await response.json()}catch{}if(!response.ok||!uploaded.id)throw new Error(uploaded.error?.message||`O Drive não confirmou ${file.name}.`);const row={id:uploaded.id,name:scope==='private'?'Arquivo privado':file.name,mimeType:scope==='private'?(file.type||'application/octet-stream'):(uploaded.mimeType||file.type||'application/octet-stream'),size:file.size,createdAt:nowISO(),...(encrypted?{encrypted:true,nameIv:encrypted.nameIv,nameCiphertext:encrypted.nameCiphertext,dataIv:encrypted.dataIv}:{})};if(scope==='private'){const note=privateNotes.find(item=>item.id===recordId);if(!note)throw new Error('A nota privada foi bloqueada durante o envio.');note.driveFiles=[...(note.driveFiles||[]),row];if(!await savePrivateNote({preventDefault(){}},false))throw new Error('Não consegui salvar o anexo dentro da nota criptografada.')}else{userSettings.driveFilesByItem={...(userSettings.driveFilesByItem||{}),[key]:[...(userSettings.driveFilesByItem?.[key]||[]),row].slice(0,50)};await persistDriveMetadata();}}await renderDriveAttachments(scope,recordId);}catch(error){if(status)status.textContent=error.message;showToast(`Falha no anexo: ${error.message}`,6000);}finally{driveBusy=false;if(input)input.value='';}}
  let drivePreviewUrl='';
  function closeDrivePreview(){if(drivePreviewUrl){URL.revokeObjectURL(drivePreviewUrl);drivePreviewUrl='';}const body=$('drivePreviewBody');if(body)body.replaceChildren();if($('drivePreviewDialog')?.open)$('drivePreviewDialog').close();}
  async function driveMedia(row){const response=await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(row.id)}?alt=media`,{headers:{Authorization:`Bearer ${driveAccessToken}`}});if(!response.ok)throw new Error(`Download do Drive falhou (${response.status}).`);let blob=await response.blob(),name=row.name||'Arquivo';if(row.encrypted){if(!privateCryptoKey)throw new Error('Desbloqueie o cofre privado antes de abrir este anexo.');const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:base64ToBytes(row.dataIv)},privateCryptoKey,await blob.arrayBuffer());blob=new Blob([bytes],{type:row.mimeType||'application/octet-stream'});name=await privateFilename(row);}return {blob,name};}
  function drivePreviewMime(row,blob){const declared=String(row.mimeType||blob.type||'').toLowerCase(),extension=String(row.name||'').split('.').pop().toLowerCase(),types={md:'text/markdown',markdown:'text/markdown',txt:'text/plain',log:'text/plain',csv:'text/csv',json:'application/json',xml:'application/xml',yaml:'text/yaml',yml:'text/yaml',js:'text/javascript',mjs:'text/javascript',css:'text/css',html:'text/html',htm:'text/html',svg:'image/svg+xml',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',bmp:'image/bmp',pdf:'application/pdf',mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',m4a:'audio/mp4',mp4:'video/mp4',webm:'video/webm',mov:'video/quicktime',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',odt:'application/vnd.oasis.opendocument.text',xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',ods:'application/vnd.oasis.opendocument.spreadsheet',ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',odp:'application/vnd.oasis.opendocument.presentation',rtf:'application/rtf'};return !declared||declared==='application/octet-stream'||declared==='binary/octet-stream'?types[extension]||'application/octet-stream':declared;}
  function looksLikePlainText(text){if(!text||text.includes('\u0000'))return false;const sample=text.slice(0,12000);let controls=0;for(const ch of sample){const code=ch.charCodeAt(0);if((code<32&&code!==9&&code!==10&&code!==13)||code===127)controls++;}return controls/Math.max(1,sample.length)<0.01;}
  async function showDrivePreview(scope,row){const {blob,name}=await driveMedia(row);closeDrivePreview();const url=URL.createObjectURL(blob);drivePreviewUrl=url;$('drivePreviewTitle').textContent=name;$('drivePreviewDownload').onclick=()=>downloadDriveBlob(url,name);const body=$('drivePreviewBody'),type=drivePreviewMime(row,blob);let node;if(type==='application/octet-stream'){const sample=await blob.slice(0,12000).text();if(looksLikePlainText(sample)){node=document.createElement('pre');node.textContent=(await blob.text()).slice(0,1000000);}}if(node){}else if(type.startsWith('image/')){node=document.createElement('img');node.alt=name;node.src=url;}else if(type.startsWith('text/')||type==='application/json'||type==='application/xml'||type==='text/xml'||type==='application/javascript'){node=document.createElement('pre');node.textContent=(await blob.text()).slice(0,1000000);}else if(type==='application/pdf'||/officedocument|msword|ms-excel|ms-powerpoint|application\/rtf/.test(type)){node=document.createElement('iframe');node.title=name;node.src=/officedocument|msword|ms-excel|ms-powerpoint/.test(type)&&!row.encrypted?`https://drive.google.com/file/d/${encodeURIComponent(row.id)}/preview`:url;}else if(type.startsWith('video/')){node=document.createElement('video');node.controls=true;node.src=url;}else if(type.startsWith('audio/')){node=document.createElement('audio');node.controls=true;node.src=url;}else{const fallback=document.createElement('div');fallback.className='drive-preview-fallback';const text=document.createElement('p');text.textContent=`Este formato (${type}) não tem pré-visualizador incorporado.`;const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Abrir em nova aba';fallback.append(text,link);node=fallback;}body.replaceChildren(node);showAppDialog($('drivePreviewDialog'));}
  function downloadDriveBlob(url,name){const a=document.createElement('a');a.href=url;a.download=name;a.click();}
  async function driveAttachmentClick(event){const button=event.target.closest('[data-drive-open],[data-drive-download],[data-drive-remove]');if(!button)return;event.preventDefault();const {driveOpen,driveDownload,driveRemove,driveScope:scope,driveRecord:id}=button.dataset,key=driveScopeKey(scope,id),rows=driveRows(scope,id),row=rows.find(item=>item.id===driveOpen||item.id===driveDownload||item.id===driveRemove);if(!row)return;try{if(driveRemove){if(!confirm('Remover este anexo do TNM e enviar o arquivo para a lixeira do Drive?'))return;const response=await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(row.id)}`,{method:'PATCH',headers:{Authorization:`Bearer ${driveAccessToken}`,'Content-Type':'application/json'},body:JSON.stringify({trashed:true})});if(!response.ok&&response.status!==204)throw new Error('O Drive não confirmou a remoção.');if(scope==='private'){const note=privateNotes.find(item=>item.id===id);note.driveFiles=note.driveFiles.filter(item=>item.id!==row.id);if(!await savePrivateNote({preventDefault(){}},false))throw new Error('Não consegui atualizar a nota privada após remover o anexo.')}else{userSettings.driveFilesByItem={...(userSettings.driveFilesByItem||{}),[key]:rows.filter(item=>item.id!==row.id)};await persistDriveMetadata()}await renderDriveAttachments(scope,id);return;}if(driveDownload){const {blob,name}=await driveMedia(row),url=URL.createObjectURL(blob);downloadDriveBlob(url,name);setTimeout(()=>URL.revokeObjectURL(url),15000);return;}await showDrivePreview(scope,row);}catch(error){showToast(`Não consegui abrir o anexo: ${error.message}`,5000);}}
  function clipboardImageFiles(event){const transfer=event.clipboardData;if(!transfer)return [];const seen=new Set(),files=[];const add=file=>{if(!file||!String(file.type||'').toLowerCase().startsWith('image/')||seen.has(file))return;seen.add(file);let named=file;if(!file.name){const ext=({'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif','image/bmp':'bmp'})[String(file.type||'').toLowerCase()]||'png';try{named=new File([file],`clipboard-image-${Date.now()}.${ext}`,{type:file.type||'image/png',lastModified:Date.now()});}catch{}}files.push(named);};for(const item of Array.from(transfer.items||[]))if(item.kind==='file')add(item.getAsFile());for(const file of Array.from(transfer.files||[]))add(file);return files;}
  function handleTaskClipboardPaste(event){if(!$('taskDialog')?.open)return;const files=clipboardImageFiles(event);if(!files.length)return;event.preventDefault();event.stopPropagation();const input=document.querySelector('[data-drive-input="task"]');if(!driveItemId('task')){showToast('Salve a tarefa antes de colar uma imagem para anexar.',5000);return;}if(!input){showToast('Não encontrei a área de anexos da tarefa. Feche e reabra o editor.',5000);return;}if(driveBusy){showToast('Já existe um envio em andamento. Aguarde e cole novamente.',4500);return;}if(!driveAuthorized()){pendingClipboardDriveFiles=files;connectDriveAccount();showToast('Autorize o Drive; a imagem copiada será anexada automaticamente quando você voltar ao TNM.',6000);return;}void uploadDrive('task',input,files);}
  function bindDriveAttachments(){for(const button of document.querySelectorAll('[data-drive-add]'))button.addEventListener('click',event=>{event.preventDefault();const scope=button.dataset.driveAdd;if(!driveItemId(scope)){showToast('Salve a tarefa antes de anexar arquivos.',3500);return;}if(scope==='private'&&!privateCryptoKey){showToast('Desbloqueie Notas privadas antes de anexar arquivos.');return;}if(!driveAuthorized()){connectDriveAccount();return;}const input=button.closest('.drive-attachments').querySelector('[data-drive-input]');if(!input){showToast('Não encontrei o seletor de arquivos. Feche e reabra a tarefa.',5000);return;}try{if(typeof input.showPicker==='function')input.showPicker();else input.click();}catch{try{input.click();}catch(error){showToast(`O Android não abriu o seletor de arquivos: ${error.message}`,6000);}}});for(const input of document.querySelectorAll('[data-drive-input]')){input.removeAttribute('hidden');input.addEventListener('change',()=>void uploadDrive(input.dataset.driveInput,input));}document.addEventListener('paste',handleTaskClipboardPaste);document.addEventListener('click',event=>void driveAttachmentClick(event));}

  function renderSettings() { renderCalendarSyncUI();renderGoogleTasksSettings();renderDriveSettings();const layout=$('layoutPreference');if(layout)layout.value=layoutPreference;document.querySelectorAll('[data-theme-choice]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.themeChoice===(userSettings.theme||'dark')))); }
  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  }
  function formatNoteContent(value) {
    return escapeHTML(value).replace(/\*\*([\s\S]+?)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>').replace(/__([\s\S]+?)__/g,'<u>$1</u>');
  }
  function applyNoteFormat(fieldId,format) {
    const editor=fieldId==='noteContent'?$('noteContentEditor'):null;if(editor){editor.focus();document.execCommand(({bold:'bold',italic:'italic',underline:'underline'})[format]||'bold',false);syncRichNoteContent();return;}const field=$(fieldId),markers={bold:['**','**'],italic:['*','*'],underline:['__','__']}[format];if(!field||!markers)return;
    const start=field.selectionStart??field.value.length,end=field.selectionEnd??start,selected=field.value.slice(start,end),content=selected||'texto';
    field.setRangeText(`${markers[0]}${content}${markers[1]}`,start,end,'select');field.setSelectionRange(start+markers[0].length,start+markers[0].length+content.length);field.focus();field.dispatchEvent(new Event('input',{bubbles:true}));
  }
  function markdownToRichNote(value){return escapeHTML(String(value||'')).replace(/\*\*([\s\S]+?)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>').replace(/__([\s\S]+?)__/g,'<u>$1</u>').replace(/\n/g,'<br>');}
  function richNoteToMarkdown(){const editor=$('noteContentEditor'),field=$('noteContent');if(!editor||!field)return;const walk=node=>{if(node.nodeType===Node.TEXT_NODE)return node.nodeValue||'';if(node.nodeType!==Node.ELEMENT_NODE)return '';if(node.tagName==='BR')return '\n';const content=[...node.childNodes].map(walk).join('');if(node.tagName==='B'||node.tagName==='STRONG')return `**${content}**`;if(node.tagName==='I'||node.tagName==='EM')return `*${content}*`;if(node.tagName==='U')return `__${content}__`;return ['DIV','P'].includes(node.tagName)?`${content}\n`:content;};field.value=[...editor.childNodes].map(walk).join('').replace(/\n+$/,'').replace(/\u00a0/g,' ');}
  function syncRichNoteContent(){richNoteToMarkdown();$('noteContent')?.dispatchEvent(new Event('input',{bubbles:true}));}
  function noteFormatShortcut(event) {
    if(!(event.ctrlKey||event.metaKey)||event.altKey)return '';
    return ({b:'bold',i:'italic',u:'underline'})[String(event.key||'').toLowerCase()]||'';
  }
  function isDateKey(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
    const [y,m,d]=String(value).split('-').map(Number);
    const date=new Date(y,m-1,d,12);
    return date.getFullYear()===y && date.getMonth()===m-1 && date.getDate()===d;
  }
  function dateAtNoon(key) {
    if (!isDateKey(key)) return null;
    const [y,m,d]=key.split('-').map(Number);
    return new Date(y,m-1,d,12,0,0,0);
  }
  function dateKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  }
  function todayKey() { return dateKey(new Date()); }
  function addDays(key,amount) {
    const date=dateAtNoon(key);
    if (!date) return todayKey();
    date.setDate(date.getDate()+Number(amount || 0));
    return dateKey(date);
  }
  function getIsoWeekday(key) { const day=(dateAtNoon(key)||new Date()).getDay();return day||7; }
  function dateOrdinal(key) { const [year,month,day]=String(key).split('-').map(Number);return Math.floor(Date.UTC(year,month-1,day)/86400000); }
  function recurrenceDateInMonth(monthIndex,day) {
    const year=Math.floor(monthIndex/12),month=((monthIndex%12)+12)%12,lastDay=new Date(year,month+1,0).getDate();
    return dateKey(new Date(year,month,Math.min(day,lastDay),12));
  }
  function nextRecurrenceDate(currentDate,recurrence) {
    const rule=normalizeRecurrence(recurrence,currentDate,recurrence?.seriesId);if(!rule||!isDateKey(currentDate))return null;
    const baseDate=currentDate>todayKey()?currentDate:todayKey();let next='';
    if(rule.frequency==='daily'){
      const delta=dateOrdinal(baseDate)-dateOrdinal(rule.anchorDate),steps=Math.max(0,Math.floor(delta/rule.interval)+1);
      next=addDays(rule.anchorDate,steps*rule.interval);if(next<=baseDate)next=addDays(next,rule.interval);
    }else if(rule.frequency==='weekly'){
      const anchorWeek=startOfWeek(rule.anchorDate),limit=rule.interval*7+7;
      // Weekly occurrences cannot precede the anchor; start near a distant anchor
      // rather than scanning a bounded window from an earlier task date.
      const scanFrom=baseDate<rule.anchorDate?addDays(rule.anchorDate,-1):baseDate;
      for(let offset=1;offset<=limit;offset++){
        const candidate=addDays(scanFrom,offset),weekDelta=(dateOrdinal(startOfWeek(candidate))-dateOrdinal(anchorWeek))/7;
        if(weekDelta>=0&&weekDelta%rule.interval===0&&rule.weekdays.includes(getIsoWeekday(candidate))){next=candidate;break;}
      }
    }else if(rule.frequency==='monthly'){
      const anchor=dateAtNoon(rule.anchorDate),base=dateAtNoon(baseDate),anchorMonth=anchor.getFullYear()*12+anchor.getMonth(),baseMonth=base.getFullYear()*12+base.getMonth();
      let step=Math.max(0,Math.floor((baseMonth-anchorMonth)/rule.interval)+1);next=recurrenceDateInMonth(anchorMonth+step*rule.interval,anchor.getDate());
      if(next<=baseDate)next=recurrenceDateInMonth(anchorMonth+(step+1)*rule.interval,anchor.getDate());
    }else if(rule.frequency==='yearly'){
      const anchor=dateAtNoon(rule.anchorDate),base=dateAtNoon(baseDate);let step=Math.max(0,Math.floor((base.getFullYear()-anchor.getFullYear())/rule.interval)+1);
      let year=anchor.getFullYear()+step*rule.interval;next=recurrenceDateInMonth(year*12+anchor.getMonth(),anchor.getDate());
      if(next<=baseDate){year+=rule.interval;next=recurrenceDateInMonth(year*12+anchor.getMonth(),anchor.getDate());}
    }
    return next&&(!rule.until||next<=rule.until)?next:null;
  }
  function startOfWeek(key) {
    const date=dateAtNoon(key) || new Date();
    const offset=(date.getDay()+6)%7;
    date.setDate(date.getDate()-offset);
    return dateKey(date);
  }
  function formatDate(key,options={weekday:'short',day:'2-digit',month:'2-digit'}) {
    const date=dateAtNoon(key);
    return date ? date.toLocaleDateString('pt-BR',options) : '';
  }
  function checklistTimestamp(value){const date=new Date(value||'');if(!Number.isFinite(date.getTime()))return '';const weekday=date.toLocaleDateString('pt-BR',{weekday:'short'}).replace(/\./g,'');const day=date.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric'});const time=date.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});return `${weekday}, ${day} · ${time}`;}
  function formatWeekRange(start) {
    const end=addDays(start,6);
    const a=dateAtNoon(start), b=dateAtNoon(end);
    if (!a || !b) return '';
    const sameMonth=a.getMonth()===b.getMonth() && a.getFullYear()===b.getFullYear();
    return sameMonth
      ? `${a.getDate()}–${b.getDate()} ${b.toLocaleDateString('pt-BR',{month:'short',year:'numeric'})}`
      : `${a.toLocaleDateString('pt-BR',{day:'2-digit',month:'short'})} – ${b.toLocaleDateString('pt-BR',{day:'2-digit',month:'short',year:'numeric'})}`;
  }
  function setWeek(key) {
    weekStart=startOfWeek(key);
    localStorage.setItem(WEEK_KEY,weekStart);
    renderTasks();if($('weekLabelTop'))$('weekLabelTop').textContent=formatWeekRange(weekStart);
  }
  function jumpToCurrentWeek() {
    setWeek(todayKey());
    setTimeout(()=>{const day=$('weekGrid').querySelector('.day-column.is-today');if(!day)return;day.scrollIntoView({behavior:'smooth',block:'center',inline:'nearest'});day.classList.remove('today-flash');void day.offsetWidth;day.classList.add('today-flash');},100);
  }
  function checkWeekRollover() {
    const today=todayKey(), current=startOfWeek(today);
    if (today===observedToday&&current===observedCurrentWeek) return;
    observedToday=today; observedCurrentWeek=current;
    if (weekStart<current) {weekStart=current;localStorage.setItem(WEEK_KEY,weekStart);}
    renderAll();
  }
  function showToast(message,duration=2600) {
    const node=$('toast');
    node.textContent=String(message || '');
    node.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>node.classList.add('hidden'),duration);
  }
  function plannerDockButton(){return $('plannerBasecampSwitch')||$('plannerNavLabel')?.closest('.nav-btn')||null;}
  function isDockButtonSelected(button,page=currentPage){
    if(button===plannerDockButton())return ['home','tasks','finance','notes'].includes(page);
    return button.dataset.page===page;
  }
  function updateNavIndicator(page=currentPage) {
    const indicator=$('navIndicator'),buttons=Array.from(document.querySelectorAll('.nav-btn[data-page]'));
    if(!indicator)return;
    const target=buttons.find(button=>isDockButtonSelected(button,page));
    if(!target){indicator.hidden=true;return;}
    indicator.hidden=false;indicator.style.left=`${target.offsetLeft}px`;indicator.style.width=`${target.offsetWidth}px`;indicator.style.transform='none';
  }
  function setPage(page) {
    if(page==='home')page='tasks';
    if(!['tasks','notes','dashboard','finance','settings'].includes(page))return;
    const pageOrder=['tasks','home','notes','dashboard','finance','settings'],previous=currentPage,oldIndex=pageOrder.indexOf(previous),newIndex=pageOrder.indexOf(page);
    if(page!=='notes'&&pendingPrivateMoveId)pendingPrivateMoveId='';
    pendingLogLockId='';pendingLogUnlockId='';
    if(page!=='notes'&&privateNotesUnlocked&&privateNoteDirty){void lockPrivateNotes().then(ok=>{if(ok)setPage(page);});return;}
    if(page!=='notes'&&privateNotesUnlocked)void lockPrivateNotes();
    if(page!==currentPage){persistPageFilters();filterTagIds=[...selectedPageTags(page)];}
    currentPage=page;if(page!=='dashboard'&&dashboardCountdownTimer){clearInterval(dashboardCountdownTimer);dashboardCountdownTimer=null;dashboardClockTimer=null;}localStorage.setItem(PAGE_KEY,page);document.body.dataset.page=page;
    document.querySelectorAll('.page').forEach(node=>{
      const active=node.id===`${page}Page`;node.classList.toggle('active',active);
      if(active&&previous!==page){node.style.setProperty('--page-shift',newIndex>=oldIndex?'14px':'-14px');node.classList.remove('page-enter');void node.offsetWidth;node.classList.add('page-enter');}
    });
    document.querySelectorAll('.nav-btn[data-page]').forEach(button=>{if(isDockButtonSelected(button,page))button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');});
    const plannerLabel=$('plannerNavLabel');if(plannerLabel)plannerLabel.textContent='CENTRAL';
    updateNavIndicator(page);renderFilterButton();
    const weekBoard=$('weekBoard'),weekView=$('plannerWeekView'),weekMount=$('weekPlannerMount');
    if(page==='dashboard'){if(weekBoard.parentElement!==weekMount)weekMount.append(weekBoard);renderTasks();$('weekLabelTop').textContent=formatWeekRange(weekStart);}
    else if(weekBoard.parentElement!==weekView)weekView.append(weekBoard);
    if(page==='home'){renderHome();if(calendarTokenIsValid()&&userSettings.calendarIds.length&&!calendarSyncInProgress)void syncGoogleCalendar(false);}
    if(page==='tasks'){renderTasks();setPlannerSubpage('kanban',false);}
    if(page==='dashboard'){if(calendarTokenIsValid()&&userSettings.calendarIds.length&&!calendarSyncInProgress)void syncGoogleCalendar(false);}
    if(page==='finance'){renderFinancePage();void refreshFinanceCloudData();}
    if(page==='notes'){renderNotes();renderNotesMode();}
    if(page==='settings'){updateAuthUI();renderSettings();}
  }
  function hasSelectedTag(tagIds,page=filterPageKey(currentPage)) { const selected=selectedPageTags(page);return !selected.length||tagIds.some(id=>selected.includes(id)); }
  function getTaskTagIds(task){const ids=userSettings.taskTagIds?.[task?.id]||[];return Array.from(new Set([task?.tagId,...(Array.isArray(ids)?ids:[])].filter(Boolean)));}
  function visibleTasks(page='tasks') { return tasks.filter(task=>!task.deletedAt&&hasSelectedTag(getTaskTagIds(task),page)); }
  function visibleNotes(page='notes') { return notes.filter(note=>!note.deletedAt&&hasSelectedTag(note.tagIds||[],'notes')); }
  function openTasks(page='tasks') { return visibleTasks(page).filter(task=>!task.completedAt&&!isReminderTask(task)); }
  function taskOrder(a,b) {
    const recurringDiff=Number(Boolean(b.recurrence))-Number(Boolean(a.recurrence));
    const dateDiff=String(a.executionDate || '9999-12-31').localeCompare(String(b.executionDate || '9999-12-31'));
    return recurringDiff || dateDiff || Number(a.sortOrder||0)-Number(b.sortOrder||0) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.title).localeCompare(String(b.title),'pt-BR');
  }
  function kanbanSortTasks(items,key){const mode=userSettings.kanbanSortBy?.[key]||(key==='events'?'date':'manual');return [...items].sort((a,b)=>{if(mode==='date')return String(a.startAt||a.executionDate||a.due||'9999-12-31').localeCompare(String(b.startAt||b.executionDate||b.due||'9999-12-31'))||String(a.title||'').localeCompare(String(b.title||''),'pt-BR')||String(a.createdAt||'').localeCompare(String(b.createdAt||''))||String(a.id).localeCompare(String(b.id));if(mode==='title')return String(a.title||'').localeCompare(String(b.title||''),'pt-BR')||taskOrder(a,b);if(mode==='created')return String(b.createdAt||'').localeCompare(String(a.createdAt||''))||taskOrder(a,b);const bucket=key==='todo'&&items.length?String(userSettings.taskWorkFolderIds?.[items[0].id]||''):'',orderKey=key==='todo'?`todo:${bucket}`:key,saved=userSettings.kanbanManualOrderBy?.[orderKey]||userSettings.kanbanManualOrderBy?.[key]||[],ranks=new Map(saved.map((id,index)=>[String(id),index]));return (ranks.get(String(a.id))??1e9)-(ranks.get(String(b.id))??1e9)||Number(a.sortOrder||0)-Number(b.sortOrder||0)||String(a.createdAt||'').localeCompare(String(b.createdAt||''))||String(a.title||'').localeCompare(String(b.title||''),'pt-BR');});}
  function kanbanSortControl(key,label){const mode=userSettings.kanbanSortBy?.[key]||'manual';return `<label class="kanban-sort-control"><span>Ordenar</span><select data-kanban-sort="${key}" aria-label="Ordenar ${label}"><option value="manual"${mode==='manual'?' selected':''}>MANUAL</option><option value="date"${mode==='date'?' selected':''}>DATA</option><option value="title"${mode==='title'?' selected':''}>NOME</option><option value="created"${mode==='created'?' selected':''}>CRIAÇÃO</option></select></label>`;}
  function kanbanLaneTools(key){const mode=userSettings.kanbanSortBy?.[key]||'manual',name=key==='myday'?'Meu Dia':key==='todo'?'Trabalho':key==='doing'?'Pessoal':key==='blocked'?'DEV':'Feito';return `<div class="kanban-lane-tools"><button class="kanban-add" type="button" data-kanban-add="${key}" aria-label="Adicionar tarefa em ${name}" title="Adicionar tarefa">＋</button>${kanbanSortControl(key,`tarefas de ${name}`)}</div>`;}
  function openKanbanAddTask(state){pendingKanbanAddState=['myday','todo','doing','blocked','done'].includes(state)?state:'todo';openTaskDialog('',pendingKanbanAddState==='myday'?todayKey():'');}
  function sortOverdueTasks(list) {
    const ranks=new Map(userSettings.overdueTaskOrder.map((id,index)=>[id,index]));
    return list.sort((a,b)=>{const recurringDiff=Number(Boolean(b.recurrence))-Number(Boolean(a.recurrence));if(recurringDiff)return recurringDiff;const ai=ranks.get(a.id),bi=ranks.get(b.id);if(ai!==undefined&&bi!==undefined)return ai-bi;if(ai!==undefined)return -1;if(bi!==undefined)return 1;return taskOrder(a,b);});
  }
  function noteOrder(a,b) { return Number(Boolean(b.isPinned))-Number(Boolean(a.isPinned)) || Number(a.sortOrder||0)-Number(b.sortOrder||0) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')); }
  function addNoteTagToSelection(tagId) {
    const selected=Array.from($('noteTagChoices').querySelectorAll('input:checked')).map(input=>input.value);
    if(!selected.includes(tagId))selected.push(tagId);
    renderNoteTagChoices(selected);
  }
  function createNoteTag() {
    const input=$('noteNewTagName'),raw=input.value.trim().replace(/\s+/g,' ');
    if(!raw){$('noteTagMessage').textContent='Digite o nome da tag.';input.focus();return;}
    const name=raw.normalize('NFKC').toLocaleUpperCase('pt-BR').slice(0,32);
    let tag=tags.find(item=>!item.deletedAt&&item.name.toLocaleLowerCase('pt-BR')===name.toLocaleLowerCase('pt-BR'));
    const existed=Boolean(tag);
    if(!tag){const now=nowISO();tag={id:makeId(),name,color:randomTagColor(),createdAt:now,updatedAt:now,deletedAt:null};tags.push(tag);saveTags();}
    addNoteTagToSelection(tag.id);input.value='';$('noteTagMessage').textContent=existed?`A tag ${tag.name} já existia e foi selecionada.`:`Tag ${tag.name} criada e selecionada.`;
  }
  function nextTaskOrder(date) { return Math.max(-1,...tasks.filter(item=>!item.deletedAt&&!item.completedAt&&(item.executionDate||'')===(date||'')).map(item=>Number(item.sortOrder)||0))+1; }
  function updateTaskRecurrenceUI(prefillWeekly=false) {
    const frequency=$('taskRecurrence').value,options=$('recurrenceOptions'),weeklyField=$('recurrenceWeekdaysField');
    options.hidden=!frequency;weeklyField.hidden=frequency!=='weekly';
    $('recurrenceUnit').textContent=({daily:'dia(s)',weekly:'semana(s)',monthly:'mês(es)',yearly:'ano(s)'})[frequency]||'';
    if(prefillWeekly&&frequency==='weekly'){
      const boxes=Array.from(document.querySelectorAll('[name="recurrenceWeekday"]'));
      if(!boxes.some(box=>box.checked)){const date=$('executionDate').value||todayKey(),weekday=getIsoWeekday(date),selected=boxes.find(box=>Number(box.value)===weekday);if(selected)selected.checked=true;}
    }
  }
  function recurrenceFromTaskForm(existing,savedId,date) {
    const frequency=$('taskRecurrence').value;if(!frequency)return {value:null,error:''};
    if(!date)return {value:null,error:'Escolha a primeira data de execução para uma tarefa recorrente.'};
    const interval=Number($('recurrenceInterval').value),until=$('recurrenceUntil').value||null;
    if(!Number.isInteger(interval)||interval<1||interval>999)return {value:null,error:'O intervalo precisa ser um número entre 1 e 999.'};
    if(until&&(!isDateKey(until)||until<date))return {value:null,error:'A data final precisa ser igual ou posterior à primeira ocorrência.'};
    const weekdays=Array.from(document.querySelectorAll('[name="recurrenceWeekday"]:checked')).map(box=>Number(box.value));
    if(frequency==='weekly'&&!weekdays.length)return {value:null,error:'Selecione ao menos um dia da semana.'};
    const previous=existing?.recurrence,anchorDate=previous?.frequency===frequency&&isDateKey(previous.anchorDate)?previous.anchorDate:date;
    return {value:normalizeRecurrence({frequency,interval,weekdays,anchorDate,until,seriesId:previous?.seriesId||existing?.id||savedId},date,savedId),error:''};
  }

  function tagDot(tagId) {
    const tag=getTag(tagId);
    return `<span class="tag-dot" style="--tag-color:${tag.color}" aria-hidden="true"></span>`;
  }
  function completionLabel(task) {
    const date=new Date(task.completedAt || '');
    if (!Number.isFinite(date.getTime())) return '';
    const today=new Date(), startToday=new Date(today.getFullYear(),today.getMonth(),today.getDate()), startDone=new Date(date.getFullYear(),date.getMonth(),date.getDate());
    const days=Math.max(0,Math.floor((startToday-startDone)/86400000));
    const time=date.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
    return `Concluída às ${time} · ${days===0?'hoje · há 0 dias':days===1?'há 1 dia':`há ${days} dias`}`;
  }
  function taskMenu(task,canMove=true,quickReminder=false,reminderPopup=false) {
    const id=escapeHTML(task.id),move=canMove&&!task.completedAt,completionAction=task.completedAt?'false':'true',completionLabel=task.completedAt?'REABRIR':'CONCLUIR';
    if(reminderPopup)return `<details class="task-menu reminder-popup-menu"><summary aria-label="Mais ações para ${escapeHTML(task.title)}" title="Mais ações">⋮</summary><div class="task-menu-popover"><button class="menu-action reminder-snooze-trigger" type="button" data-reminder-snooze-toggle="${id}">ADIAR ▸</button><div class="reminder-snooze-options" data-reminder-snooze-options="${id}" hidden><button class="menu-action" type="button" data-reminder-snooze="today" data-id="${id}">HOJE</button><button class="menu-action" type="button" data-reminder-snooze="tomorrow" data-id="${id}">AMANHÃ</button><button class="menu-action" type="button" data-reminder-snooze="next-week" data-id="${id}">SEMANA QUE VEM</button><button class="menu-action" type="button" data-reminder-snooze="plan" data-id="${id}">PLANEJAR</button></div><button class="menu-action menu-complete" type="button" data-reminder-complete="${id}">CONCLUIR</button><button class="menu-action menu-edit" type="button" data-edit-task="${id}">EDITAR</button><button class="menu-action menu-delete" type="button" data-delete-task="${id}">EXCLUIR</button></div></details>`;
    const reminderActions=quickReminder&&!task.completedAt?`<div class="task-menu-divider" role="separator"></div><button class="menu-action menu-reminder" type="button" data-quick-reminder="${id}" data-reminder-date="today">🎗️ HOJE</button><button class="menu-action menu-reminder" type="button" data-quick-reminder="${id}" data-reminder-date="tomorrow">🎗️ AMANHÃ</button><button class="menu-action menu-reminder" type="button" data-quick-reminder="${id}" data-reminder-date="other">🎗️ OUTRO DIA</button>`:'';
    return `<details class="task-menu"><summary aria-label="Mais ações para ${escapeHTML(task.title)}" title="Mais ações">⋮</summary><div class="task-menu-popover"><button class="menu-action menu-edit" type="button" data-edit-task="${id}">EDITAR</button>${reminderActions}<button class="menu-action" type="button" data-toggle-complete-task="${id}" data-complete="${completionAction}">${completionLabel}</button>${move?`<button class="menu-action menu-move" type="button" data-move-task="${id}" data-direction="up">↑ SUBIR</button><button class="menu-action menu-move" type="button" data-move-task="${id}" data-direction="down">↓ DESCER</button>`:''}<button class="menu-action menu-delete" type="button" data-delete-task="${id}">EXCLUIR</button></div></details>`;
  }
  function taskCard(task,options={}) {
    const complete=Boolean(task.completedAt), late=!complete&&(options.late ?? Boolean(task.executionDate&&task.executionDate<todayKey())), draggable=!complete&&options.draggable!==false;
    const classes=['task-card',complete?'completed':'',late?'is-late':'',task.recurrence?'is-recurring':'',options.compact?'task-card--compact':'',options.tile?'task-card--tile':'',options.linked?'is-linked':'',options.dayActions?'has-day-actions':'',options.reprogram?'has-reprogram':''];
    const linked=options.linked?'task-link':'';
    const tag=getTag(task.tagId),normalizedTagName=String(tag.name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase(),tagTone=normalizedTagName==='SAIDA'?'has-tag-expense':normalizedTagName==='ENTRADA'?'has-tag-income':'',taskTag=getTaskTagIds(task).map(tagId=>tagDot(tagId)).join(''),taskHandle=draggable?`<button class="task-touch-handle" type="button" draggable="true" data-touch-drag-task="${escapeHTML(task.id)}" style="--tag-color:${escapeHTML(tag.color)}" aria-label="Arrastar ${escapeHTML(task.title)}"><span class="drag-grip" aria-hidden="true">⠿</span></button>`:'';
    if(tagTone)classes.push(tagTone);const className=classes.filter(Boolean).join(' ');
    const reprogram=options.reprogram&&!complete?`<button class="task-reprogram-btn" type="button" data-reprogram-task="${escapeHTML(task.id)}">REPROGRAMAR</button>`:'';
    const dayActions=options.dayActions&&!complete?`<div class="task-day-actions"><button class="task-day-action task-day-action--planning" type="button" data-day-task-action="planning" data-day-task-id="${escapeHTML(task.id)}">PLANEJAR</button><button class="task-day-action task-day-action--tomorrow" type="button" data-day-task-action="tomorrow" data-day-task-id="${escapeHTML(task.id)}">AMANHÃ</button><button class="task-day-action task-day-action--next-week" type="button" data-day-task-action="next-monday" data-day-task-id="${escapeHTML(task.id)}">SEG</button><button class="task-day-action task-day-action--complete" type="button" data-day-task-action="complete" data-day-task-id="${escapeHTML(task.id)}" aria-label="Concluir tarefa: ${escapeHTML(task.title)}" title="Concluir">✅</button></div>`:'';
    const myDayComplete=options.myDay?`<button class="kanban-complete-btn my-day-complete" type="button" data-kanban-complete="${escapeHTML(task.id)}" aria-label="Concluir ${escapeHTML(task.title)}" title="Concluir">✓</button>`:'';
    const myDayRemove=options.myDay?`<button class="my-day-remove" type="button" data-my-day-remove="${escapeHTML(task.id)}" aria-label="Tirar ${escapeHTML(task.title)} do Meu Dia" title="Tirar do Meu Dia">×</button>`:'';
    const quoteLink=options.quote&&task.link?`<a class="kanban-quote-link" href="${escapeHTML(task.link)}" target="_blank" rel="noopener noreferrer">↗ ${options.reminder?'ABRIR LINK':'ABRIR PROPOSTA'}</a>`:'';
    const reminderHandle=options.reminder?`<button class="reminder-grip" type="button" draggable="true" data-reminder-handle="${escapeHTML(task.id)}" aria-label="Arrastar ${escapeHTML(task.title)}" title="Arrastar">⠿</button>`:'';
    return `<article class="${className}" draggable="${draggable?'true':'false'}" data-task-id="${escapeHTML(task.id)}" aria-label="${escapeHTML(task.title)}${task.recurrence?' · Tarefa recorrente':''}">
      <div class="task-main"><div class="task-title-row">${taskTag}${task.recurrence?'<span class="task-recurrence-icon" aria-label="Tarefa recorrente" title="Recorrente">↻</span>':''}<button class="task-open task-title ${linked}" type="button" data-edit-task="${escapeHTML(task.id)}">${escapeHTML(task.title)}</button></div>${quoteLink}${complete?`<span class="task-completion-meta">${escapeHTML(completionLabel(task))}</span>`:''}</div>
      <div class="task-actions">${myDayComplete}${myDayRemove}${options.myDay?'':taskMenu(task,options.canMove!==false,options.quickReminder,options.reminderPopup)}${reminderHandle}${taskHandle}</div>${dayActions}
    </article>`;
  }
  function renderFilterButton() {
    const names=filterTagIds.map(id=>getTag(id).name),summary=names.length?names.join(' + '):'TODAS',active=names.length>0;
    for(const node of document.querySelectorAll('[data-active-filter-summary]'))node.textContent=summary;
    for(const button of document.querySelectorAll('[data-filter-open]'))button.setAttribute('aria-label',active?`Filtro desta página: ${names.join(' e ')}`:'Filtro desta página; todas as tags');
    const button=$('headerFilterBtn'),tagsButton=$('headerTagsBtn'),hideTagActions=currentPage==='settings'||currentPage==='finance';
    if(button){button.textContent=active?`FILTRO · ${names.length}`:'FILTRO';button.setAttribute('aria-pressed',String(active));button.hidden=hideTagActions;}
    if(tagsButton)tagsButton.hidden=hideTagActions;
  }
  function renderTaskTagChoices(taskId='',selectedIds=[]){const selected=new Set(selectedIds.length?selectedIds:(taskId?getTaskTagIds(tasks.find(item=>item.id===taskId)||{}):[]));const host=$('taskTagChoices');if(!host)return;host.innerHTML=tags.filter(tag=>!tag.deletedAt).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(tag=>`<label class="note-tag-choice"><input type="checkbox" data-task-tag-choice value="${escapeHTML(tag.id)}"${selected.has(tag.id)?' checked':''}><span class="tag-dot" style="--tag-color:${escapeHTML(tag.color)}" aria-hidden="true"></span><span>${escapeHTML(tag.name)}</span></label>`).join('');}
  function renderTaskTagOptions(selectedId='') {
    const active=tags.filter(tag=>!tag.deletedAt).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
    $('taskTag').innerHTML=active.map(tag=>`<option value="${escapeHTML(tag.id)}">${escapeHTML(tag.name)}</option>`).join('');
    const remembered=tags.find(tag=>tag.id===localStorage.getItem(LAST_TAG_KEY) && !tag.deletedAt)?.id;
    const fallback=active.find(tag=>filterTagIds.includes(tag.id))?.id || remembered || active[0]?.id || 'vida';
    $('taskTag').value=active.some(tag=>tag.id===selectedId) ? selectedId : fallback;
  }
  function renderFilterTagList() {
    const options=[{id:'',name:'TODAS',color:null},...tags.filter(tag=>!tag.deletedAt).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))];
    $('filterTagList').innerHTML=options.map(tag=>`<button class="filter-tag-option" type="button" data-filter-tag="${escapeHTML(tag.id)}" aria-pressed="${String(tag.id ? filterTagIds.includes(tag.id) : !filterTagIds.length)}">${tag.color?tagDot(tag.id):'<span class="tag-dot" aria-hidden="true" style="background:#aab4c8"></span>'}<span>${escapeHTML(tag.name)}</span></button>`).join('');
  }
  function setTagFilter(tagId,toggle=true) {
    if (!tagId) filterTagIds=[];
    else if (tags.some(tag=>tag.id===tagId && !tag.deletedAt)) {
      if (!toggle) filterTagIds=[tagId];
      else filterTagIds=filterTagIds.includes(tagId)?filterTagIds.filter(id=>id!==tagId):[...filterTagIds,tagId];
    }
    persistPageFilters();renderFilterButton();renderAll();renderFilterTagList();
  }
  function pushDialogHistory(dialog) {
    const previousState=history.state&&typeof history.state==='object'?history.state:{};
    const token=makeId();
    history.pushState({...previousState,tnmDialogToken:token},'',location.href);
    dialog.dataset.historyToken=token;
  }
  function showAppDialog(dialog,reuseHistoryToken='') {attachDateQuickButtons(dialog||document);
    if(!dialog||dialog.open)return;
    if(reuseHistoryToken)dialog.dataset.historyToken=reuseHistoryToken;else pushDialogHistory(dialog);
    dialog.showModal();
  }
  function handleDialogBack(dialog) {
    if(!dialog?.open)return;
    closeFloatingActionMenu();
    if(dialog.id==='taskDialog'){closeTaskDialogSafely();return;}
    if(dialog.id==='noteDialog'){closeNoteDialogSafely();return;}
    if(dialog.id==='financeDialog'){
      if(financeDialogDirty){const saved=saveFinanceFromForm({preventDefault(){}});if(!saved&&dialog.open)return;}
      if(dialog.open)dialog.close();
      return;
    }
    dialog.close();
  }
  function applyLayoutPreference(render=true) {
    const nextMode=layoutPreference==='auto'?(compactViewportQuery.matches?'mobile':'pc'):layoutPreference;
    const changed=nextMode!==viewMode;viewMode=nextMode;
    document.body.dataset.layoutPreference=layoutPreference;document.body.dataset.viewMode=viewMode;document.body.classList.toggle('view-mobile',viewMode==='mobile');
    if(render&&changed){if(currentPage==='home')setPage('tasks');else{updateNavIndicator(currentPage);if(currentPage==='tasks')renderTasks();if(currentPage==='dashboard')renderDashboard();}}
  }
  function setLayoutPreference(value) {
    if(!['auto','pc','mobile'].includes(value))return;
    layoutPreference=value;localStorage.setItem(VIEW_MODE_KEY,layoutPreference);applyLayoutPreference(true);renderSettings();
  }
  function handleViewportLayoutChange(){if(layoutPreference==='auto')applyLayoutPreference(true);}
  function openFilterDialog() {
    $('tagMessage').textContent=''; $('newTagName').value='';
    renderFilterTagList(); showAppDialog($('filterDialog'));
  }
  function hslToHex(h,s=74,l=62) {
    s/=100; l/=100;
    const c=(1-Math.abs(2*l-1))*s, x=c*(1-Math.abs((h/60)%2-1)), m=l-c/2;
    let r=0,g=0,b=0;
    if (h<60) [r,g,b]=[c,x,0]; else if (h<120) [r,g,b]=[x,c,0]; else if (h<180) [r,g,b]=[0,c,x]; else if (h<240) [r,g,b]=[0,x,c]; else if (h<300) [r,g,b]=[x,0,c]; else [r,g,b]=[c,0,x];
    const hex=value=>Math.round((value+m)*255).toString(16).padStart(2,'0');
    return `#${hex(r)}${hex(g)}${hex(b)}`;
  }
  function randomTagColor() {
    const used=new Set(tags.map(tag=>String(tag.color).toLowerCase()));
    const start=Math.random()*360;
    for (let i=0;i<360;i++) { const color=hslToHex((start+i*137.508)%360); if (!used.has(color)) return color; }
    return '#a876e8';
  }
  function createTag(event) {
    event.preventDefault();
    const raw=$('newTagName').value.trim().replace(/\s+/g,' ');
    if (!raw) return;
    const name=raw.normalize('NFKC').toLocaleUpperCase('pt-BR').slice(0,32);
    const existing=tags.find(tag=>!tag.deletedAt && tag.name.toLocaleLowerCase('pt-BR')===name.toLocaleLowerCase('pt-BR'));
    if (existing) {
      setTagFilter(existing.id,false); $('tagMessage').textContent='Essa tag já existe; selecionei a existente.'; return;
    }
    const now=nowISO(), tag={id:makeId(),name,color:randomTagColor(),createdAt:now,updatedAt:now,deletedAt:null};
    tags.push(tag); setTagFilter(tag.id,false); saveTags(); renderFilterTagList(); $('newTagName').value=''; $('tagMessage').textContent=`Tag ${tag.name} criada com cor automática.`;
  }
  function renderTagManager() {
    const list=$('tagManagerList');if(!list)return;
    const active=tags.filter(tag=>!tag.deletedAt).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
    list.innerHTML=active.length?active.map(tag=>`<form class="tag-manager-row" data-edit-tag="${escapeHTML(tag.id)}"><input type="color" name="color" value="${escapeHTML(tag.color)}" aria-label="Cor da tag ${escapeHTML(tag.name)}"><input type="text" name="name" maxlength="32" value="${escapeHTML(tag.name)}" aria-label="Nome da tag ${escapeHTML(tag.name)}" ${tag.id===FINANCE_ENTRY_TAG_ID||tag.id===FINANCE_EXIT_TAG_ID?'readonly':''} required><button class="btn small" type="submit">SALVAR</button></form>`).join(''):'<p class="empty">Nenhuma tag cadastrada.</p>';
  }
  function openTagManager(logId='') {
    pendingLogAddTagId=String(logId||'');$('tagManagerStatus').textContent='';$('managedTagName').value='';$('managedTagColor').value=randomTagColor();renderTagManager();showAppDialog($('tagManagerDialog'));
  }
  function addManagedTag(event) {
    event.preventDefault();const raw=$('managedTagName').value.trim().replace(/\s+/g,' ');if(!raw)return;
    const name=raw.normalize('NFKC').toLocaleUpperCase('pt-BR').slice(0,32),existing=tags.find(tag=>!tag.deletedAt&&tag.name.toLocaleLowerCase('pt-BR')===name.toLocaleLowerCase('pt-BR'));
    if(existing){const pending=logs.find(log=>log.id===pendingLogAddTagId&&!log.deletedAt);if(pending){pending.tagId=existing.id;pending.updatedAt=nowISO();pendingLogAddTagId='';saveLogs();}$('tagManagerStatus').textContent='Essa tag já existe.';return;}
    const now=nowISO(),tag={id:makeId(),name,color:validTagColor($('managedTagColor').value)?$('managedTagColor').value:randomTagColor(),createdAt:now,updatedAt:now,deletedAt:null};tags.push(tag);
    const pending=logs.find(log=>log.id===pendingLogAddTagId&&!log.deletedAt);if(pending){pending.tagId=tag.id;pending.updatedAt=now;pendingLogAddTagId='';}
    saveTags();if(pending)saveLogs(false);$('managedTagName').value='';$('managedTagColor').value=randomTagColor();$('tagManagerStatus').textContent=pending?'Tag criada e vinculada ao log.':`Tag ${tag.name} criada.`;renderTagManager();
  }
  function saveManagedTag(event) {
    event.preventDefault();const form=event.target.closest('form[data-edit-tag]');if(!form)return;const tag=tags.find(item=>item.id===form.dataset.editTag&&!item.deletedAt);if(!tag)return;
    const nameInput=form.querySelector('[name="name"]'),colorInput=form.querySelector('[name="color"]'),raw=nameInput.value.trim().replace(/\s+/g,' '),name=raw.normalize('NFKC').toLocaleUpperCase('pt-BR').slice(0,32),color=colorInput.value;
    if(!name){$('tagManagerStatus').textContent='Digite um nome para a tag.';return;}
    const duplicate=tags.find(item=>item.id!==tag.id&&!item.deletedAt&&item.name.toLocaleLowerCase('pt-BR')===name.toLocaleLowerCase('pt-BR'));
    if(duplicate){$('tagManagerStatus').textContent='Já existe outra tag com esse nome.';return;}
    tag.name=name;if(validTagColor(color))tag.color=color;tag.updatedAt=nowISO();saveTags();renderTagManager();$('tagManagerStatus').textContent=`Tag ${tag.name} atualizada.`;
  }
  const KANBAN_STATES=[['todo','TRABALHO'],['doing','PESSOAL'],['blocked','DEV']];
  function getKanbanState(task){return task.completedAt?'done':(['todo','doing','blocked'].includes(userSettings.taskKanbanStates?.[task.id])?userSettings.taskKanbanStates[task.id]:'todo');}
  function normalizedTaskTagName(task){return String(getTag(task?.tagId)?.name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleUpperCase('pt-BR');}
  function isReminderTask(task){return Boolean(task&&(task.recurrence||['LEMBRETE','LEMBRETES'].includes(normalizedTaskTagName(task))));}
  // The Semana planner is date-based, not a Kanban lane: recurring and reminder-tagged tasks belong here too.
  function weekTasks(items,{date,completed,unplanned=false}={}){return items.filter(task=>!task.deletedAt&&(date===undefined||task.executionDate===date)&&(completed===undefined||Boolean(task.completedAt)===completed)&&(!unplanned||!task.executionDate));}
  function getReminderTag(){const active=tags.filter(tag=>!tag.deletedAt),name=tag=>tag.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleUpperCase('pt-BR');return active.find(tag=>name(tag)==='LEMBRETES')||active.find(tag=>name(tag)==='LEMBRETE')||null;}
  function ensurePluralReminderTag(){
    const tag=tags.find(item=>!item.deletedAt&&item.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleUpperCase('pt-BR')==='LEMBRETES');
    if(tag)return tag;
    const now=nowISO(),created={id:makeId(),name:'LEMBRETES',color:'#a98bff',createdAt:now,updatedAt:now,deletedAt:null};tags.push(created);saveTags();return created;
  }
  function applyQuickReminder(taskId,date){
    const task=tasks.find(item=>item.id===String(taskId)&&!item.deletedAt&&!item.completedAt);if(!task||!isDateKey(date))return;
    const tag=ensurePluralReminderTag();
    if((task.executionDate||'')!==(date||''))task.sortOrder=nextTaskOrder(date);
    task.tagId=tag.id;task.executionDate=date;task.updatedAt=nowISO();saveTasks();
    showToast(`Lembrete definido para ${formatDate(date,{weekday:'short',day:'2-digit',month:'2-digit'})}.`);
  }
  function chooseQuickReminderDate(taskId){
    const input=document.createElement('input');input.type='date';input.setAttribute('aria-label','Escolher data do lembrete');
    Object.assign(input.style,{position:'fixed',left:'50%',top:'50%',width:'2px',height:'2px',opacity:'0.01',zIndex:'10050',pointerEvents:'none'});
    document.body.append(input);const cleanup=()=>{if(input.isConnected)input.remove();};
    input.addEventListener('change',()=>{const date=input.value;cleanup();if(date)applyQuickReminder(taskId,date);},{once:true});
    input.addEventListener('cancel',cleanup,{once:true});
    try{if(typeof input.showPicker==='function')input.showPicker();else input.click();}catch{input.click();}
    setTimeout(()=>{if(input.isConnected&&!input.value)cleanup();},120000);
  }
  function handleQuickReminderAction(button){
    const id=button.dataset.quickReminder,choice=button.dataset.reminderDate;
    if(choice==='other'){chooseQuickReminderDate(id);return;}
    if(choice==='today'){applyQuickReminder(id,todayKey());return;}
    if(choice==='tomorrow')applyQuickReminder(id,addDays(todayKey(),1));
  }
  function openQuickReminder(){
    let tag=getReminderTag();
    if(!tag){const now=nowISO();tag={id:makeId(),name:'LEMBRETES',color:'#a98bff',createdAt:now,updatedAt:now,deletedAt:null};tags.push(tag);saveTags();}
    openTaskDialog('',todayKey());
    const option=Array.from($('taskTag').options).find(item=>item.value===tag.id);
    if(option)$('taskTag').value=tag.id;
    $('taskDialogTitle').textContent='Novo lembrete';$('taskTitle').focus();taskDialogDirty=true;
  }
  function moveReminderBefore(sourceId,targetId,container){
    if(!sourceId||!targetId||sourceId===targetId||!container)return;
    const ids=Array.from(container.querySelectorAll('[data-reminder-row]')).map(row=>row.dataset.reminderRow),from=ids.indexOf(sourceId),to=ids.indexOf(targetId);
    if(from<0||to<0)return;ids.splice(to,0,ids.splice(from,1)[0]);
    userSettings.kanbanManualOrderBy={...(userSettings.kanbanManualOrderBy||{}),reminders:ids};userSettings.kanbanSortBy={...(userSettings.kanbanSortBy||{}),reminders:'manual'};
    saveUserSettings();renderKanban();refreshMobileKanbanDialog();
  }
  function reminderDragStart(event){const handle=event.target.closest('[data-reminder-handle]');if(!handle)return;draggingReminderId=handle.dataset.reminderHandle;event.dataTransfer?.setData('text/plain',draggingReminderId);if(event.dataTransfer)event.dataTransfer.effectAllowed='move';}
  function reminderDragOver(event){if(!draggingReminderId)return;const row=event.target.closest('[data-reminder-row]'),list=event.target.closest('.kanban-reminder-list');if(row||list){event.preventDefault();if(event.dataTransfer)event.dataTransfer.dropEffect='move';}}
  function reminderDrop(event){if(!draggingReminderId)return;const row=event.target.closest('[data-reminder-row]'),list=event.target.closest('.kanban-reminder-list'),source=draggingReminderId;draggingReminderId='';if(!list)return;event.preventDefault();event.stopPropagation();const rows=Array.from(list.querySelectorAll('[data-reminder-row]'));if(rows.length<2)return;const target=row?.dataset.reminderRow||rows.at(-1).dataset.reminderRow;moveReminderBefore(source,target,list);}
  function reminderTouchStart(event){const handle=event.target.closest('[data-reminder-handle]');if(!handle||event.touches.length!==1)return;const t=event.touches[0];reminderTouch={id:handle.dataset.reminderHandle,x:t.clientX,y:t.clientY,moved:false};}
  function reminderTouchMove(event){if(!reminderTouch)return;const t=event.touches[0];if(!t)return;if(Math.hypot(t.clientX-reminderTouch.x,t.clientY-reminderTouch.y)>8)reminderTouch.moved=true;if(reminderTouch.moved)event.preventDefault();}
  function reminderTouchEnd(event){if(!reminderTouch)return;const state=reminderTouch;reminderTouch=null;if(!state.moved)return;const t=event.changedTouches[0],row=t&&document.elementFromPoint(t.clientX,t.clientY)?.closest('[data-reminder-row]');if(row){event.preventDefault();moveReminderBefore(state.id,row.dataset.reminderRow,row.closest('.kanban-reminder-list'));}}
  function renderKanbanSideColumn(all){
    const today=todayKey(),tomorrow=addDays(today,1),collapsed=userSettings.kanbanCollapsedColumns||[],month=today.slice(0,7);
    const allReminderTasks=tasks.filter(task=>!task.deletedAt&&isReminderTask(task)).sort((a,b)=>Number(Boolean(a.completedAt))-Number(Boolean(b.completedAt))||String(a.executionDate||a.recurrence?.anchorDate||'9999-12-31').localeCompare(String(b.executionDate||b.recurrence?.anchorDate||'9999-12-31'))||taskOrder(a,b));
    const reminderTasks=allReminderTasks.filter(task=>{if(task.completedAt)return false;if(googleTaskMappedIds(task.id).some(id=>(googleTasksCache||[]).some(item=>item.id===id)))return false;const date=task.executionDate||task.recurrence?.anchorDate||'';return Boolean(date&&date<=today);});
    const reminderItem=task=>{
      const date=task.executionDate||task.recurrence?.anchorDate||'',kind=task.completedAt?'done':!date?'undated':date<today?'overdue':date===today?'today':date===tomorrow?'tomorrow':'future',label=task.completedAt?'FEITO':kind==='overdue'?'ATRASADO':kind==='today'?'HOJE':kind==='tomorrow'?'AMANHÃ':date?formatDate(date,{day:'2-digit',month:'2-digit'}):'SEM DATA';
      const repeat=task.recurrence?'<span class=\"kanban-reminder-repeat\" aria-label=\"Recorrente\">↻</span>':'';
      return `<div class="kanban-task kanban-quote-task kanban-reminder-row kanban-reminder-${kind==='overdue'?'overdue':kind==='today'?'today':kind==='done'?'done':'future'}" data-reminder-row="${escapeHTML(task.id)}">${taskCard(task,{canMove:false,late:false,draggable:false,quote:true,reminder:true,reminderPopup:true})}</div>`;
    };
    const eventItems=[['HOJE',today],['AMANHÃ',tomorrow]].flatMap(([label,date])=>kanbanSortTasks(getCalendarEventsForDate(date).filter(event=>!calendarEventIsCompleted(event)),'events').map(item=>{const time=calendarEventTimeLabel(item),url=googleCalendarDayUrl(date),completed=calendarEventIsCompleted(item);return `<div class="kanban-event-row${completed?' is-completed':''}"><a class="kanban-event-item" href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer" aria-label="Abrir ${escapeHTML(item.title)} no Google Calendar em ${escapeHTML(formatDate(date,{weekday:'long',day:'2-digit',month:'long',year:'numeric'}))}"><span class="kanban-event-day">${label}</span><span class="kanban-event-time">${time?escapeHTML(time):'DIA TODO'}</span><span class="kanban-event-title">${escapeHTML(item.title)}</span></a>${calendarEventCompleteButton(item)}</div>`;}));
    if(!eventItems.length){const nextEvent=getUpcomingCalendarEvents().find(event=>!calendarEventIsCompleted(event));if(nextEvent){const eventDate=nextEvent.allDay?String(nextEvent.startAt).slice(0,10):dateKey(new Date(nextEvent.startAt)),daysAway=Math.max(0,Math.round((dateAtNoon(eventDate)-dateAtNoon(today))/86400000)),dayLabel=dateAtNoon(eventDate).toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'2-digit'}),time=calendarEventTimeLabel(nextEvent),url=googleCalendarDayUrl(eventDate),completed=calendarEventIsCompleted(nextEvent);eventItems.push(`<div class="kanban-event-row kanban-next-event-row${completed?' is-completed':''}"><a class="kanban-event-item kanban-next-event" href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer" aria-label="Próximo evento: ${escapeHTML(nextEvent.title)}, ${escapeHTML(dayLabel)}, ${time?escapeHTML(time):'dia todo'}, daqui a ${daysAway} dias"><span class="kanban-event-day">${escapeHTML(dayLabel)}</span><span class="kanban-event-time">${time?escapeHTML(time):'DIA TODO'}</span><span class="kanban-event-title">${escapeHTML(nextEvent.title)}</span><span class="kanban-next-event-countdown">DAQUI A ${daysAway} ${daysAway===1?'DIA':'DIAS'}</span></a>${calendarEventCompleteButton(nextEvent)}</div>`);}}
    const googleDueTasks=(googleTasksCache||[]).filter(item=>{const due=String(item.due||'').slice(0,10);return Boolean(due&&due<=today);}),reminderEntries=kanbanSortTasks([...reminderTasks.map(task=>({...task,__reminderSource:'tnm'})),...googleDueTasks.map(item=>({...item,__reminderSource:'google'}))],'reminders');
    const reminderItems=reminderEntries.map(item=>{if(item.__reminderSource!=='google')return reminderItem(item);const due=String(item.due||'').slice(0,10),late=due<today,id=escapeHTML(item.id);return `<div class="kanban-quote-task kanban-reminder-row kanban-google-reminder-row kanban-reminder-${late?'overdue':'today'}" data-reminder-row="${id}"><article class="task-card" draggable="false"><div class="task-main"><div class="task-title-row"><button class="task-open task-title" type="button" data-google-task-id="${id}" aria-label="Abrir detalhes de ${escapeHTML(item.title)}"><span class="kanban-reminder-badge">${late?'ATRASADO':'HOJE'}</span>${escapeHTML(item.title)}</button></div></div><div class="task-actions"><details class="task-menu reminder-popup-menu"><summary aria-label="Mais ações para ${escapeHTML(item.title)}" title="Mais ações">⋮</summary><div class="task-menu-popover"><button class="menu-action reminder-snooze-trigger" type="button" data-reminder-snooze-toggle="${id}">ADIAR ▸</button><div class="reminder-snooze-options" data-reminder-snooze-options="${id}" hidden><button class="menu-action" type="button" data-reminder-snooze="today" data-id="${id}">HOJE</button><button class="menu-action" type="button" data-reminder-snooze="tomorrow" data-id="${id}">AMANHÃ</button><button class="menu-action" type="button" data-reminder-snooze="next-week" data-id="${id}">SEMANA QUE VEM</button><button class="menu-action" type="button" data-reminder-snooze="plan" data-id="${id}">PLANEJAR</button></div><button class="menu-action menu-complete" type="button" data-google-task-done="${id}">CONCLUIR</button><button class="menu-action menu-edit" type="button" data-google-task-edit="${id}">EDITAR</button><button class="menu-action menu-delete" type="button" data-google-task-delete="${id}">EXCLUIR</button></div></details><button class="reminder-grip" type="button" draggable="true" data-reminder-handle="${id}" aria-label="Arrastar ${escapeHTML(item.title)}" title="Arrastar">⠿</button></div></article></div>`;});
    const quoteTag=tags.find(tag=>!tag.deletedAt&&String(tag.name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleUpperCase('pt-BR')==='ORCAMENTOS');
    const quoteTasks=tasks.filter(task=>!task.deletedAt&&!task.completedAt&&quoteTag&&task.tagId===quoteTag.id).sort(taskOrder);
    const quoteCards=quoteTasks.map(task=>`<div class="kanban-task kanban-quote-task">${taskCard(task,{canMove:false,late:false,draggable:false,quote:true})}</div>`);
    const eventsCollapsed=document.body.classList.contains('view-mobile')&&collapsed.includes('events');
    const events=`<section class="kanban-column kanban-events-reminders kanban-subpanel${eventsCollapsed?' is-collapsed':''}" data-kanban-column="events"><header class="kanban-column-head"><h3>EVENTOS E LEMBRETES</h3></header><div class="kanban-column-list kanban-events-content" data-kanban-body="events"${eventsCollapsed?' hidden':''}><section class="kanban-event-section"><h4>EVENTOS<span>${eventItems.length}</span>${kanbanSortControl('events','eventos')}<button class="kanban-add" type="button" data-kanban-add="events" aria-label="Criar evento no Google Calendar" title="Novo evento">＋</button></h4><div class="kanban-event-list">${eventItems.length?eventItems.join(''):'<p class="kanban-empty">Sem eventos hoje ou amanhã.</p>'}</div></section><section class="kanban-reminder-section"><h4 class="kanban-reminder-header"><span class="kanban-reminder-heading">LEMBRETES<span>${reminderItems.length}</span></span>${kanbanSortControl('reminders','lembretes')}</h4><div class="kanban-reminder-list">${reminderItems.length?reminderItems.join(''):`<p class="kanban-empty">Nenhum lembrete para hoje ou atrasado.</p>`}</div></section><section class="kanban-reminder-section kanban-quotes-section"><h4>ORÇAMENTOS<span>${quoteTasks.length}</span></h4><div class="kanban-reminder-list kanban-quotes-list">${quoteCards.length?quoteCards.join(''):'<p class="kanban-empty">Nenhum orçamento.</p>'}</div></section></div></section>`;
    return {events};
  }
  function setMyDayTask(taskId,beforeTaskId=''){
    const task=tasks.find(item=>item.id===String(taskId)&&!item.deletedAt&&!item.completedAt&&!isReminderTask(item));if(!task||String(beforeTaskId)===task.id)return;
    const ordered=(userSettings.myDayTaskIds||[]).filter(id=>id!==task.id&&tasks.some(item=>item.id===id&&!item.deletedAt&&!item.completedAt&&!isReminderTask(item)));
    const index=beforeTaskId?ordered.indexOf(String(beforeTaskId)):-1;
    if(index>=0)ordered.splice(index,0,task.id);else ordered.push(task.id);
    userSettings.myDayTaskIds=ordered;saveUserSettings();renderKanban();refreshMobileKanbanDialog();
  }
  function removeMyDayTask(taskId){userSettings.myDayTaskIds=(userSettings.myDayTaskIds||[]).filter(id=>id!==String(taskId));saveUserSettings();renderKanban();}
  function renderMyDayColumn(all){
    const items=kanbanSortTasks((userSettings.myDayTaskIds||[]).map(id=>all.find(task=>task.id===id&&!task.completedAt&&!isReminderTask(task))).filter(Boolean),'myday'),cards=items.map(task=>`<div class="kanban-task my-day-task">${taskCard(task,{canMove:false,late:false,draggable:true,myDay:true})}</div>`).join('');
    return `<section class="kanban-column kanban-my-day" data-my-day-drop aria-label="Meu Dia"><header class="kanban-column-head"><h3>MEU DIA</h3><span>${items.length}</span>${kanbanLaneTools('myday')}</header><div class="kanban-column-list kanban-my-day-list" data-my-day-list>${cards||'<p class="kanban-empty my-day-empty">Arraste para cá as tarefas que você escolheu fazer hoje.</p>'}</div></section>`;
  }
  function renderKanbanDoneColumn(all){
    const collapsed=document.body.classList.contains('view-mobile')?!userSettings.kanbanDoneMobileExpanded:!userSettings.kanbanDoneDialogOpen||(userSettings.kanbanCollapsedColumns||[]).includes('done'),done=kanbanSortTasks(all.filter(task=>!isReminderTask(task)&&task.completedAt),'done'),cards=done.map(task=>`<div class="kanban-task">${taskCard(task,{canMove:true,late:false,draggable:true})}</div>`).join('');
    const collapseButton=document.body.classList.contains('view-mobile')?'':`<button class="kanban-collapse-btn" type="button" data-kanban-collapse="done" aria-expanded="${!collapsed}" aria-label="${collapsed?'Expandir':'Recolher'} feito">⌄</button>`;
    return `<section class="kanban-column kanban-done${collapsed?' is-collapsed':''}" data-kanban-column="done"><header class="kanban-column-head"><h3><button class="kanban-title-button" type="button" data-kanban-title="done">FEITO</button></h3><span>${done.length}</span>${kanbanLaneTools('done')}${collapseButton}</header><div class="kanban-column-list kanban-done-list" data-kanban-body="done"${collapsed?' hidden':''}>${cards||'<p class="kanban-empty">Nada concluído ainda.</p>'}</div></section>`;
  }

  function setKanbanState(taskId,state){
    const task=tasks.find(item=>item.id===String(taskId)&&!item.deletedAt);if(!task||!['todo','doing','blocked','done'].includes(state))return;
    if(state==='done'){openKanbanTaskCompletionConfirm(task.id);return;}
    if(task.completedAt){toggleComplete(task.id,false);}
    userSettings.taskKanbanStates={...(userSettings.taskKanbanStates||{}),[task.id]:state};if(state!=='todo'&&userSettings.taskWorkFolderIds?.[task.id]){const folderMap={...(userSettings.taskWorkFolderIds||{})};delete folderMap[task.id];userSettings.taskWorkFolderIds=folderMap;}
    if(userSettings.taskKanbanBlockers?.[task.id]){const blockers={...userSettings.taskKanbanBlockers};delete blockers[task.id];userSettings.taskKanbanBlockers=blockers;}
    saveUserSettings();renderKanban();
  }
  function openKanbanTaskCompletionConfirm(taskId,returnDialog=''){
    const task=tasks.find(item=>item.id===String(taskId)&&!item.deletedAt&&!item.completedAt);if(!task)return;
    pendingKanbanCompletionId=task.id;const open=normalizeTaskSubtasks(task.subtasks).filter(item=>!item.completed),confirm=$('kanbanCompletionConfirm');
    $('kanbanCompletionText').textContent=`Concluir “${task.title}”?`;
    $('kanbanCompletionChecklistWarning').hidden=!open.length;
    $('kanbanCompletionChecklistItems').innerHTML=open.map(item=>`<li>${escapeHTML(item.text)}</li>`).join('');
    confirm.classList.toggle('has-open-subtasks',Boolean(open.length));
    if(returnDialog==='task-dialog'){$('taskDialog').append(confirm);confirm.dataset.kanbanReturnDialog=returnDialog;}
    else if($('kanbanColumnDialog').open&&$('kanbanColumnDialog').dataset.mobileDashboard==='true'){$('kanbanColumnDialog').append(confirm);confirm.dataset.kanbanReturnParent='tasksPage';}
    confirm.hidden=false;$('kanbanCompletionConfirmBtn').focus();
  }
  function closeKanbanTaskCompletionConfirm(){const confirm=$('kanbanCompletionConfirm');pendingKanbanCompletionId='';confirm.hidden=true;if(confirm.dataset.kanbanReturnDialog==='task-dialog'){$('tasksPage').append(confirm);delete confirm.dataset.kanbanReturnDialog;}if(confirm.dataset.kanbanReturnParent){$('tasksPage').append(confirm);delete confirm.dataset.kanbanReturnParent;}}
  function confirmKanbanTaskCompletion(){
    const task=tasks.find(item=>item.id===pendingKanbanCompletionId&&!item.deletedAt&&!item.completedAt);if(!task){closeKanbanTaskCompletionConfirm();return;}
    const returnDialog=$('kanbanCompletionConfirm').dataset.kanbanReturnDialog||$('kanbanCompletionConfirmBtn').dataset.kanbanReturnDialog||'';delete $('kanbanCompletionConfirmBtn').dataset.kanbanReturnDialog;const nextDate=toggleComplete(task.id,true);closeKanbanTaskCompletionConfirm();if(returnDialog==='task-dialog')closeTaskDialog();showTaskCompletionToast(nextDate);renderKanban();refreshMobileKanbanDialog();if(returnDialog&&returnDialog!=='task-dialog'&&$('kanbanColumnDialog').open)openKanbanColumnDialog(returnDialog);
  }
  function completeTaskFromDialog(){
    const id=$('taskId').value,task=tasks.find(item=>item.id===id&&!item.deletedAt&&!item.completedAt);if(!task)return;
    if(taskDialogDirty&&!saveTaskFromForm({preventDefault(){}},false))return;
    openKanbanTaskCompletionConfirm(task.id,'task-dialog');
  }
  function finishKanbanDrop(taskId,state){const task=tasks.find(item=>item.id===String(taskId)&&!item.deletedAt);if(!task||!['todo','doing','blocked','done'].includes(state))return;if(state==='done'){openKanbanTaskCompletionConfirm(task.id);return;}if(task.completedAt)toggleComplete(task.id,false);userSettings.taskKanbanStates={...(userSettings.taskKanbanStates||{}),[task.id]:state};if(userSettings.taskKanbanBlockers?.[task.id]){const next={...userSettings.taskKanbanBlockers};delete next[task.id];userSettings.taskKanbanBlockers=next;}saveUserSettings();renderKanban();}
  function toggleKanbanCollapsed(key){
    if(key==='done'&&document.body.classList.contains('view-mobile')){userSettings.kanbanDoneMobileExpanded=!userSettings.kanbanDoneMobileExpanded;saveUserSettings();renderKanban();return;}
    const keys=new Set(userSettings.kanbanCollapsedColumns||[]),wasCollapsed=keys.has(key);wasCollapsed?keys.delete(key):keys.add(key);userSettings.kanbanCollapsedColumns=[...keys];saveUserSettings();
    const selector=`[data-kanban-column="${key}"]`,collapsed=!wasCollapsed;
    document.querySelectorAll(`#kanbanBoard ${selector},#kanbanColumnDialog ${selector}`).forEach(lane=>{
      const body=lane.querySelector(`[data-kanban-body="${key}"]`),button=lane.querySelector(`[data-kanban-collapse="${key}"]`);
      lane.classList.toggle('is-collapsed',collapsed);if(body)body.hidden=collapsed;
      if(button){button.setAttribute('aria-expanded',String(!collapsed));button.setAttribute('aria-label',`${collapsed?'Expandir':'Recolher'} ${key==='todo'?'trabalho':key==='doing'?'pessoal':key==='blocked'?'dev':key==='events'?'eventos':key==='reminders'?'lembretes':'feito'}`);}
    });
  }
  let kanbanTitleClickTimer=0;
  function calendarPickerMarkup(){return '<details class="kanban-events-calendar-details"><summary class="btn kanban-events-calendar-toggle"><strong>▦</strong><span>AGENDAS</span></summary><div class="kanban-calendar-choices" id="kanbanCalendarFilterSlot"></div></details>'; }
  function calendarDockMarkup(){return `<div class="kanban-events-dock">${calendarPickerMarkup()}</div>`;}
  function restoreCalendarFilterFrame(){const home=$('calendarFiltersHome'),frame=$('calendarFilters');if(home&&frame&&frame.parentElement!==home)home.append(frame);}
  function mountCalendarFilterFrame(slot){const frame=$('calendarFilters');if(frame&&slot){slot.append(frame);renderCalendarFilters();}}
  function openKanbanColumnDialog(key){
    const source=document.querySelector(`#kanbanBoard [data-kanban-column="${key}"]`),dialog=$('kanbanColumnDialog');if(!source||!dialog)return;
    clearTimeout(kanbanTitleClickTimer);restoreCalendarFilterFrame();
    if(key==='events'&&!availableGoogleCalendars.length&&!calendarListLoadInProgress){calendarListLoadInProgress=true;void (async()=>{try{const token=calendarTokenIsValid()?googleCalendarAccessToken:await requestGoogleCalendarAccessToken();await loadGoogleCalendars(token);}catch(error){setCalendarStatus(`Não consegui carregar as agendas: ${error?.message||'erro desconhecido'}`,true);}finally{calendarListLoadInProgress=false;if(dialog.open&&dialog.dataset.columnKey==='events')openKanbanColumnDialog('events');}})();}
    dialog.dataset.columnKey=key;if(key==='done')userSettings.kanbanDoneDialogOpen=true;
    const clone=source.cloneNode(true);clone.classList.remove('is-collapsed');clone.querySelectorAll('.kanban-collapse-btn').forEach(button=>button.remove());clone.querySelectorAll('[data-kanban-body]').forEach(body=>body.hidden=false);
    let content;
    if(key==='events'){
      const events=clone.querySelector('.kanban-event-section'),items=events?.querySelector('.kanban-event-list')?.innerHTML||'<p class="kanban-empty">Sem eventos hoje ou amanhã.</p>';
      content=`<section class="kanban-event-popup"><header class="kanban-event-popup-head"><div><span class="eyebrow">GOOGLE CALENDAR</span><h3>Agendas e eventos</h3><p>Escolha quais agendas aparecem e confira seus próximos eventos.</p></div><button class="kanban-add" type="button" data-kanban-add="events" aria-label="Criar evento no Google Calendar" title="Novo evento">＋</button></header><div class="kanban-event-list">${items}</div></section>`;
    }else content=clone.outerHTML;
    dialog.innerHTML=`<div class="kanban-fullscreen-head"><h2>${key==='events'?'EVENTOS':key==='reminders'?'LEMBRETES':escapeHTML(source.querySelector('[data-kanban-title]')?.textContent||key)}</h2><button class="btn ghost small" type="button" data-close-kanban-dialog aria-label="Fechar">✕</button></div><div class="kanban-fullscreen-content">${content}</div>${key==='reminders'?'<div class="kanban-reminder-dock"><button class="btn" type="button" data-kanban-add="reminders"><strong>＋</strong><span>NOVO LEMBRETE</span></button><button class="btn" type="button" data-migrate-tnm-reminders><strong>⇄</strong><span>SINCRONIZAR COM GTASKS</span></button></div>':key==='events'?calendarDockMarkup():''}`;
    if(key==='events'){mountCalendarFilterFrame(dialog.querySelector('#kanbanCalendarFilterSlot'));renderCalendarFilters();}
    if(!dialog.open)showAppDialog(dialog);
  }

  function handleKanbanTitleClick(event){const title=event.target.closest('[data-kanban-title]');if(!title)return;const key=title.dataset.kanbanTitle;if(document.body.classList.contains('view-mobile')&&key==='done'){clearTimeout(kanbanTitleClickTimer);toggleKanbanCollapsed('done');return;}clearTimeout(kanbanTitleClickTimer);if(event.detail>=2){openKanbanColumnDialog(key);return;}if(!document.body.classList.contains('view-mobile'))return;kanbanTitleClickTimer=setTimeout(()=>toggleKanbanCollapsed(key),500);}

  function mobileKanbanTaskLists(all){
    const myDayIds=new Set(userSettings.myDayTaskIds||[]),active=all.filter(task=>!isReminderTask(task)&&!task.completedAt&&!myDayIds.has(task.id));
    return {all,active,myDay:(userSettings.myDayTaskIds||[]).map(id=>all.find(task=>task.id===id&&!task.deletedAt&&!task.completedAt&&!isReminderTask(task))).filter(Boolean),doing:kanbanSortTasks(active.filter(task=>getKanbanState(task)==='doing'),'doing'),todo:kanbanSortTasks(active.filter(task=>getKanbanState(task)==='todo'),'todo'),blocked:kanbanSortTasks(active.filter(task=>getKanbanState(task)==='blocked'),'blocked'),done:kanbanSortTasks(all.filter(task=>!isReminderTask(task)&&task.completedAt),'done')};
  }
  function mobileKanbanPreview(items,limit=2){return items.length?items.slice(0,2).map(task=>`<span class="mobile-kanban-preview-line"><i class="mobile-kanban-preview-dot" aria-hidden="true"></i><span class="mobile-kanban-preview-text">${escapeHTML(task.title)}</span></span>`).join(''):'<span class="mobile-kanban-preview-empty">Nenhum item</span>';}
  function renderMobileKanbanDashboard(all){
    const lists=mobileKanbanTaskLists(all),today=todayKey(),todayEvents=getCalendarEventsForDate(today).filter(event=>!calendarEventIsCompleted(event)),todayReminders=[...tasks.filter(task=>{const due=task.executionDate||task.recurrence?.anchorDate||'';return !task.deletedAt&&!task.completedAt&&!(googleTaskMappedIds(task.id).some(id=>(googleTasksCache||[]).some(item=>item.id===id)))&&isReminderTask(task)&&Boolean(due&&due<=today);}).sort((a,b)=>String(a.executionDate||a.recurrence?.anchorDate||'').localeCompare(String(b.executionDate||b.recurrence?.anchorDate||''))||taskOrder(a,b)),...(googleTasksCache||[]).filter(item=>{const due=String(item.due||'').slice(0,10);return Boolean(due&&due<=today);}).map(item=>({title:item.title}))],calendarPreview=todayEvents.slice(0,2).map(event=>`<span class="mobile-kanban-preview-line"><i class="mobile-kanban-preview-dot" aria-hidden="true"></i><span class="mobile-kanban-preview-text">${escapeHTML(calendarEventTimeLabel(event)||'DIA TODO')} · ${escapeHTML(event.title)}</span></span>`).join('');
    const tile=(key,title,count,preview,extra='')=>`<button type="button" class="mobile-kanban-tile ${extra}" data-mobile-kanban-open="${key}"${['doing','todo','blocked','done'].includes(key)?` data-kanban-column="${key}"`:''} aria-label="Abrir ${title}, ${count} itens"><span class="mobile-kanban-tile-head"><strong>${title}</strong><b>${count}</b></span><span class="mobile-kanban-preview">${preview}</span></button>`;
    const currentMonth=todayKey().slice(0,7),pending=finances.filter(entry=>!entry.deletedAt&&entry.status==='planned'),incomePending=pending.filter(entry=>entry.kind==='income'&&String(entry.date||'').slice(0,7)===currentMonth).reduce((sum,entry)=>sum+Number(entry.amount||0),0),expensePending=pending.filter(entry=>entry.kind==='expense').reduce((sum,entry)=>sum+Number(entry.amount||0),0),savedGoals=(userSettings.savingsGoals||[]).reduce((sum,goal)=>sum+Math.max(0,Number(goal.savedAmount)||0),0),savedTotal=(Number(financeState.cashboxAmount)||0)+savedGoals;
    const activeNotes=notes.filter(note=>!note.deletedAt),archivedIds=new Set(userSettings.archivedNoteIds||[]),publicCount=activeNotes.filter(note=>!archivedIds.has(note.id)).length,archivedCount=activeNotes.filter(note=>archivedIds.has(note.id)).length,privateCount=privateCipherRows.filter(row=>!row.deletedAt&&!String(row.id).startsWith('tnm-log:')).length;
    const money=value=>financeMoney(Math.round(value*100)/100),financePreview=`<span class="central-metric"><i class="mobile-kanban-preview-dot" aria-hidden="true"></i><b>Saldo atual</b><strong>${financeState.accountBalance===null?'—':escapeHTML(money(financeState.accountBalance))}</strong></span><span class="central-metric"><i class="mobile-kanban-preview-dot" aria-hidden="true"></i><b>Entradas pendentes</b><strong>${escapeHTML(money(incomePending))}</strong></span>`,notesPreview=`<span class="central-metric"><i class="mobile-kanban-preview-dot" aria-hidden="true"></i><b>Notas</b><strong>${publicCount}</strong></span><span class="central-metric"><i class="mobile-kanban-preview-dot" aria-hidden="true"></i><b>Notas privadas</b><strong>${privateCount}</strong></span>`;
    return `<section class="mobile-kanban-dashboard" aria-label="Resumo do Kanban">${tile('events','EVENTOS',todayEvents.length,calendarPreview||'<span class="mobile-kanban-preview-empty">Sem eventos hoje</span>','is-events')}${tile('reminders','LEMBRETES',todayReminders.length,mobileKanbanPreview(todayReminders,2),'is-reminders')}<button type="button" class="mobile-kanban-tile mobile-kanban-myday" data-mobile-kanban-open="myday" data-my-day-drop aria-label="Abrir Meu Dia, ${lists.myDay.length} tarefas"><span class="mobile-kanban-tile-head"><strong>MEU DIA</strong><b>${lists.myDay.length}</b></span><span class="mobile-kanban-preview">${mobileKanbanPreview(lists.myDay,2)}</span></button>${tile('doing','PESSOAL',lists.doing.length,mobileKanbanPreview(lists.doing,2),'is-doing')}${tile('todo','TRABALHO',lists.todo.length,mobileKanbanPreview(lists.todo,2),'is-todo')}${tile('blocked','DEV',lists.blocked.length,mobileKanbanPreview(lists.blocked,2),'is-blocked')}${tile('done','FEITO',lists.done.length,'','is-done is-compact')}<button type="button" class="mobile-kanban-tile is-finance" data-central-page="finance"><span class="mobile-kanban-tile-head"><strong>FINANÇAS</strong></span><span class="mobile-kanban-preview central-summary-preview">${financePreview}</span></button><button type="button" class="mobile-kanban-tile is-notes" data-central-page="notes"><span class="mobile-kanban-tile-head"><strong>NOTAS</strong></span><span class="mobile-kanban-preview central-summary-preview">${notesPreview}</span></button></section>`;
  }
  function mobileKanbanTaskLane(key,all){
    const lists=mobileKanbanTaskLists(all),rawItems=lists[key]||[],items=key==='todo'?rawItems.filter(task=>!userSettings.taskWorkFolderIds?.[task.id]):rawItems,label=key==='doing'?'PESSOAL':key==='todo'?'TRABALHO':key==='blocked'?'DEV':'FEITO';
    const cards=items.map(task=>{const state=key==='done'?'done':getKanbanState(task),card=taskCard(task,{late:false,draggable:true,canMove:true}),folderControl=key==='todo'?`<label class="work-folder-task-destination kanban-work-folder-select"><span>Pasta do cliente</span><select data-work-folder-assign="${escapeHTML(task.id)}"><option value="">SEM PASTA</option>${userSettings.workFolders.map(folder=>`<option value="${escapeHTML(folder.id)}"${userSettings.taskWorkFolderIds?.[task.id]===folder.id?' selected':''}>${escapeHTML(folder.name)}</option>`).join('')}</select></label>`:'',controls=`<div class="kanban-card-controls"><label class="kanban-state-control"><select data-kanban-state="${escapeHTML(task.id)}" aria-label="Etapa de ${escapeHTML(task.title)}"><option value="reminder-today"${state==='reminder-today'?' selected':''}>01 🎗️ HOJE</option><option value="reminder-tomorrow"${state==='reminder-tomorrow'?' selected':''}>02 🎗️ AMANHÃ</option><option value="reminder-other"${state==='reminder-other'?' selected':''}>03 🎗️ DEPOIS</option><option value="my-day"${state==='my-day'?' selected':''}>MEU DIA</option><option disabled>──────────</option>${[['todo','TRABALHO'],['doing','PESSOAL'],['blocked','DEV'],['done','FEITO']].map(([value,text])=>`<option value="${value}"${value===state?' selected':''}>${text}</option>`).join('')}</select></label>${key==='done'?`<button class="kanban-complete-btn is-completed" type="button" data-toggle-complete-task="${escapeHTML(task.id)}" data-complete="false" aria-label="Reabrir ${escapeHTML(task.title)}" title="Reabrir">✓</button>`:`<button class="kanban-complete-btn" type="button" data-kanban-complete="${escapeHTML(task.id)}" aria-label="Concluir ${escapeHTML(task.title)}" title="Concluir">✓</button>`}</div>`,blocker='';return `<div class="kanban-task">${card}${folderControl}${blocker}${controls}</div>`}).join('');
    return `<section class="kanban-column kanban-${key}" data-kanban-column="${key}"><header class="kanban-column-head"><h3><button class="kanban-title-button" type="button" data-kanban-title="${key}">${label}</button></h3><span>${items.length}</span>${kanbanLaneTools(key)}</header><div class="kanban-column-list" data-kanban-body="${key}">${key==='todo'?renderWorkFolders(all):''}${cards||`<p class="kanban-empty">${key==='blocked'?'Nada em DEV.':key==='done'?'Nada concluído ainda.':'Nenhuma tarefa.'}</p>`}</div></section>`;
  }
  function renderMobileMyDayLane(all){
    const items=kanbanSortTasks(mobileKanbanTaskLists(all).myDay,'myday'),cards=items.map(task=>{const state=getKanbanState(task),card=taskCard(task,{late:false,draggable:true,canMove:true,myDay:true}),controls=`<div class="kanban-card-controls"><label class="kanban-state-control"><select data-kanban-state="${escapeHTML(task.id)}" aria-label="Etapa de ${escapeHTML(task.title)}"><option value="my-day" selected>MEU DIA</option><option value="reminder-today">01 🎗️ HOJE</option><option value="reminder-tomorrow">02 🎗️ AMANHÃ</option><option value="reminder-other">03 🎗️ DEPOIS</option><option disabled>──────────</option>${[['todo','TRABALHO'],['doing','PESSOAL'],['blocked','DEV']].map(([value,text])=>`<option value="${value}"${value===state?' selected':''}>${text}</option>`).join('')}</select></label><button class="kanban-complete-btn" type="button" data-kanban-complete="${escapeHTML(task.id)}" aria-label="Concluir ${escapeHTML(task.title)}" title="Concluir">✓</button><button class="my-day-remove" type="button" data-my-day-remove="${escapeHTML(task.id)}" aria-label="Tirar ${escapeHTML(task.title)} do Meu Dia">×</button></div>`;return `<div class="kanban-task my-day-task">${card}${controls}</div>`}).join('');
    return `<section class="kanban-column kanban-my-day" data-my-day-drop aria-label="Meu Dia"><header class="kanban-column-head"><h3>MEU DIA</h3><span>${items.length}</span>${kanbanLaneTools('myday')}</header><div class="kanban-column-list kanban-my-day-list">${cards||'<p class="kanban-empty my-day-empty">Arraste para cá as tarefas que você escolheu fazer hoje.</p>'}</div></section>`;
  }
  function openMobileKanbanDialog(key){
    restoreCalendarFilterFrame();const all=visibleTasks('tasks').filter(task=>!task.deletedAt),dialog=$('kanbanColumnDialog');if(!dialog)return;let title='',content='';
    if(key==='myday'){title='MEU DIA';content=renderMobileMyDayLane(all);}
    else if(['doing','todo','blocked','done'].includes(key)){title=key==='doing'?'PESSOAL':key==='todo'?'TRABALHO':key==='blocked'?'DEV':'FEITO';content=mobileKanbanTaskLane(key,all);}
    else {const host=document.createElement('div');host.innerHTML=renderKanbanSideColumn(all).events;if(key==='events'){title='EVENTOS';const today=todayKey(),items=kanbanSortTasks(getCalendarEventsForDate(today).filter(event=>!calendarEventIsDismissed(event)),'events').map(event=>{const time=calendarEventTimeLabel(event),url=googleCalendarDayUrl(today);return `<div class="kanban-event-row${calendarEventIsCompleted(event)?' is-completed':''}"><a class="kanban-event-item" href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer" aria-label="Abrir ${escapeHTML(event.title)} no Google Calendar"><span class="kanban-event-day">HOJE</span><span class="kanban-event-time">${time?escapeHTML(time):'DIA TODO'}</span><span class="kanban-event-title">${escapeHTML(event.title)}</span></a>${calendarEventCompleteButton(event)}</div>`;});content=`<section class="kanban-event-popup"><header class="kanban-event-popup-head"><div><span class="eyebrow">GOOGLE CALENDAR</span><h3>Agendas e eventos</h3><p>${items.length?`Hoje · ${items.length} evento${items.length===1?'':'s'}`:'Hoje · nenhum evento na agenda'}</p></div><button class="kanban-add" type="button" data-kanban-add="events" aria-label="Criar evento no Google Calendar" title="Novo evento">＋</button></header><div class="kanban-event-list">${items.length?items.join(''):'<p class="kanban-empty">Sem eventos para hoje nas agendas selecionadas.</p>'}</div></section>`;}else{title='LEMBRETES';const section=host.querySelector('.kanban-reminder-section:not(.kanban-quotes-section)'),quotes=host.querySelector('.kanban-quotes-section');content=`${section?.outerHTML||'<p class="kanban-empty">Sem lembretes.</p>'}${quotes?.outerHTML||''}`;}}
    dialog.dataset.columnKey=key;dialog.dataset.mobileDashboard='true';dialog.innerHTML=`<div class="kanban-fullscreen-head"><h2>${title}</h2><button class="btn ghost small" type="button" data-close-kanban-dialog aria-label="Fechar">✕</button></div><div class="kanban-fullscreen-content mobile-kanban-dialog-content">${content}</div>${key==='reminders'?'<div class="kanban-reminder-dock"><button class="btn" type="button" data-kanban-add="reminders"><strong>＋</strong><span>NOVO LEMBRETE</span></button><button class="btn" type="button" data-migrate-tnm-reminders><strong>⇄</strong><span>SINCRONIZAR COM GTASKS</span></button></div>':key==='events'?calendarDockMarkup():''}`;if(key==='events'){mountCalendarFilterFrame(dialog.querySelector('#kanbanCalendarFilterSlot'));renderCalendarFilters();}if(!dialog.open)showAppDialog(dialog);
  }
  function refreshMobileKanbanDialog(){const dialog=$('kanbanColumnDialog');if(dialog?.open&&dialog.dataset.mobileDashboard==='true'){const key=dialog.dataset.columnKey;openMobileKanbanDialog(key);}}
  function workFolderTasks(folderId,all=tasks){return kanbanSortTasks(all.filter(task=>!task.deletedAt&&!task.completedAt&&!isReminderTask(task)&&getKanbanState(task)==='todo'&&userSettings.taskWorkFolderIds?.[task.id]===String(folderId)),'todo');}
  function renderWorkFolders(all){const folders=[...(userSettings.workFolders||[])].sort((a,b)=>a.sortOrder-b.sortOrder||a.name.localeCompare(b.name,'pt-BR'));return `<section class="work-folders" aria-label="Pastas de clientes"><div class="work-folders-head"><div><h4>PASTAS DE CLIENTES</h4><p>Organize as tarefas de trabalho por cliente</p></div><button type="button" class="btn small work-folder-create" data-work-folder-create>＋ PASTA</button></div><div class="work-folder-grid">${folders.map((folder,index)=>{const count=workFolderTasks(folder.id,all).length;return `<article class="work-folder-card" style="--folder-order:${index}"><button class="work-folder-open" type="button" data-work-folder-open="${escapeHTML(folder.id)}" aria-label="Abrir pasta ${escapeHTML(folder.name)}, ${count} tarefas"><span class="work-folder-icon" aria-hidden="true">▰</span><strong>${escapeHTML(folder.name)}</strong><span>${count} tarefa${count===1?'':'s'}</span></button><details class="work-folder-menu"><summary aria-label="Gerenciar pasta ${escapeHTML(folder.name)}">⋮</summary><div><button type="button" data-work-folder-edit="${escapeHTML(folder.id)}">RENOMEAR</button><button type="button" data-work-folder-order="${escapeHTML(folder.id)}" data-direction="up">↑ SUBIR</button><button type="button" data-work-folder-order="${escapeHTML(folder.id)}" data-direction="down">↓ DESCER</button><button type="button" data-work-folder-delete="${escapeHTML(folder.id)}">EXCLUIR PASTA</button></div></details></article>`;}).join('')||'<p class="work-folders-empty">Crie uma pasta para organizar seus clientes.</p>'}</div></section>`;}
  function openWorkFolder(folderId){const folder=userSettings.workFolders.find(item=>item.id===String(folderId));if(!folder)return;activeWorkFolderId=folder.id;renderWorkFolderDialog();showAppDialog($('workFolderDialog'));}
  function renderWorkFolderDialog(){const folder=userSettings.workFolders.find(item=>item.id===activeWorkFolderId),dialog=$('workFolderDialog'),body=$('workFolderTasks');if(!folder||!dialog||!body)return;$('workFolderDialogTitle').textContent=folder.name;const items=workFolderTasks(folder.id),options=`<option value="">SEM PASTA</option>${userSettings.workFolders.map(item=>`<option value="${escapeHTML(item.id)}">${escapeHTML(item.name)}</option>`).join('')}`;body.innerHTML=items.length?items.map(task=>`<article class="work-folder-task">${taskCard(task,{canMove:true,late:false,draggable:true})}<label class="work-folder-task-destination"><span>Mover para</span><select data-work-folder-assign="${escapeHTML(task.id)}">${options.replace(`value="${escapeHTML(folder.id)}"`,`value="${escapeHTML(folder.id)}" selected`)}</select></label></article>`).join(''):'<p class="work-folder-empty">Pasta vazia. Use “＋ TAREFA” para adicionar uma tarefa.</p>';}
  function startWorkFolderCreate(folderId=''){const existing=folderId?userSettings.workFolders.find(item=>item.id===String(folderId)):null;$('workFolderEditId').value=existing?.id||'';$('workFolderName').value=existing?.name||'';$('workFolderEditTitle').textContent=existing?'Renomear pasta':'Nova pasta de cliente';showAppDialog($('workFolderEditDialog'));requestAnimationFrame(()=>$('workFolderName').focus());}
  function saveWorkFolder(event){event.preventDefault();const name=$('workFolderName').value.trim(),id=$('workFolderEditId').value,now=nowISO();if(!name){showToast('Digite o nome do cliente/pasta.');return;}if(id){const folder=userSettings.workFolders.find(item=>item.id===id);if(!folder)return;folder.name=name;folder.updatedAt=now;}else{if(userSettings.workFolders.some(item=>item.name.toLocaleLowerCase('pt-BR')===name.toLocaleLowerCase('pt-BR'))){showToast('Já existe uma pasta com esse nome.');return;}const folder={id:makeId(),name,sortOrder:Math.max(-1,...userSettings.workFolders.map(item=>item.sortOrder))+1,createdAt:now,updatedAt:now};userSettings.workFolders.push(folder);}saveUserSettings();renderKanban();if($('workFolderEditDialog').open)$('workFolderEditDialog').close();if($('workFolderDialog').open)renderWorkFolderDialog();}
  function moveWorkFolder(folderId,direction){const folders=[...(userSettings.workFolders||[])].sort((a,b)=>a.sortOrder-b.sortOrder||a.name.localeCompare(b.name,'pt-BR')),index=folders.findIndex(item=>item.id===String(folderId)),target=index+(direction==='up'?-1:1);if(index<0||target<0||target>=folders.length)return;[folders[index],folders[target]]=[folders[target],folders[index]];folders.forEach((folder,i)=>{folder.sortOrder=i;folder.updatedAt=nowISO();});userSettings.workFolders=folders;saveUserSettings();renderKanban();if($('workFolderDialog').open)renderWorkFolderDialog();}
  function deleteWorkFolder(folderId){const folder=userSettings.workFolders.find(item=>item.id===String(folderId));if(!folder)return;const count=tasks.filter(task=>!task.deletedAt&&userSettings.taskWorkFolderIds?.[task.id]===folder.id).length;if(!window.confirm(`Excluir a pasta “${folder.name}”? ${count} tarefa(s) serão mantidas em TRABALHO, sem pasta.`))return;userSettings.workFolders=userSettings.workFolders.filter(item=>item.id!==folder.id);const map={...(userSettings.taskWorkFolderIds||{})};for(const [taskId,id] of Object.entries(map))if(id===folder.id)delete map[taskId];userSettings.taskWorkFolderIds=map;saveUserSettings();renderKanban();if($('workFolderDialog').open)$('workFolderDialog').close();showToast('Pasta excluída; as tarefas foram mantidas em TRABALHO.');}
  function assignTaskWorkFolder(taskId,folderId){const task=tasks.find(item=>item.id===String(taskId)&&!item.deletedAt);if(!task)return;const map={...(userSettings.taskWorkFolderIds||{})};if(folderId&&userSettings.workFolders.some(item=>item.id===String(folderId)))map[task.id]=String(folderId);else delete map[task.id];userSettings.taskWorkFolderIds=map;userSettings.updatedAt=nowISO();saveUserSettings();renderKanban();if($('workFolderDialog').open)renderWorkFolderDialog();}
  function renderKanban(){
    const all=visibleTasks('tasks').filter(task=>!task.deletedAt),board=$('kanbanBoard');if(!board)return;
    board.innerHTML=renderMobileKanbanDashboard(all);return;
    const eligibleMyDayIds=(userSettings.myDayTaskIds||[]).filter(id=>{const task=all.find(item=>item.id===id);return task&&!isReminderTask(task)&&!task.completedAt;});if(eligibleMyDayIds.length!==(userSettings.myDayTaskIds||[]).length){userSettings.myDayTaskIds=eligibleMyDayIds;saveUserSettings();}const myDayIds=new Set(userSettings.myDayTaskIds||[]),active=all.filter(task=>!isReminderTask(task)&&!task.completedAt&&!myDayIds.has(task.id)),lanes={};
    for(const [state,label] of [['doing','PESSOAL'],['todo','TRABALHO'],['blocked','DEV']]){
      const laneItems=active.filter(task=>getKanbanState(task)===state),items=kanbanSortTasks(state==='todo'?laneItems.filter(task=>!userSettings.taskWorkFolderIds?.[task.id]):laneItems,state),cards=items.map(task=>{
        const card=taskCard(task,{canMove:true,late:false,draggable:true}),folderControl=state==='todo'?`<label class="work-folder-task-destination kanban-work-folder-select"><span>Pasta do cliente</span><select data-work-folder-assign="${escapeHTML(task.id)}"><option value="">SEM PASTA</option>${userSettings.workFolders.map(folder=>`<option value="${escapeHTML(folder.id)}">${escapeHTML(folder.name)}</option>`).join('')}</select></label>`:'';
        const controls=`<div class="kanban-card-controls"><label class="kanban-state-control"><select data-kanban-state="${escapeHTML(task.id)}" aria-label="Etapa de ${escapeHTML(task.title)}"><option value="reminder-today">01 🎗️ HOJE</option><option value="reminder-tomorrow">02 🎗️ AMANHÃ</option><option value="reminder-other">03 🎗️ DEPOIS</option><option value="my-day">MEU DIA</option><option disabled>──────────</option>${[['todo','TRABALHO'],['doing','PESSOAL'],['blocked','DEV']].map(([key,text])=>`<option value="${key}"${key===state?' selected':''}>${text}</option>`).join('')}</select></label><button class="kanban-complete-btn" type="button" data-kanban-complete="${escapeHTML(task.id)}" aria-label="Concluir ${escapeHTML(task.title)}" title="Concluir">✓</button></div>`;
        const blocker='';
        return `<div class="kanban-task">${card}${folderControl}${blocker}${controls}</div>`;
      }).join(''),collapsed=Boolean(userSettings.kanbanCollapsedColumns?.includes(state));
      const workFoldersMarkup=state==='todo'?renderWorkFolders(all):'',laneCount=state==='todo'?laneItems.length:items.length;lanes[state]=`<section class="kanban-column kanban-${state}${collapsed?' is-collapsed':''}" data-kanban-column="${state}"><header class="kanban-column-head"><h3><button class="kanban-title-button" type="button" data-kanban-title="${state}">${label}</button></h3><span>${laneCount}</span>${kanbanLaneTools(state)}<button class="kanban-collapse-btn" type="button" data-kanban-collapse="${state}" aria-expanded="${!collapsed}" aria-label="${collapsed?'Expandir':'Recolher'} ${label.toLocaleLowerCase('pt-BR')}">⌄</button></header><div class="kanban-column-list" data-kanban-body="${state}"${collapsed?' hidden':''}>${workFoldersMarkup}${cards||`<p class="kanban-empty">${state==='blocked'?'Nada em DEV.':'Nenhuma tarefa.'}</p>`}</div></section>`;
    }
    const panels=renderKanbanSideColumn(all);board.innerHTML=`${panels.events}<div class="kanban-doing-stack">${renderMyDayColumn(all)}${lanes.doing}</div>${lanes.todo}<div class="kanban-pc-lower">${lanes.blocked}${renderKanbanDoneColumn(all)}</div>`;
  }

  function setPlannerSubpage(page,save=true) {
    userSettings.plannerSubpage='kanban';
    $('plannerWeekView').hidden=true;$('plannerKanbanView').hidden=false;
    renderKanban();
    if(save)saveUserSettings();
    if(currentPage==='tasks'){document.querySelectorAll('.nav-btn[data-page]').forEach(button=>{if(isDockButtonSelected(button,'tasks'))button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');});updateNavIndicator('tasks');}
  }
  function replaceWeekGrid(markup) {
    const grid=$('weekGrid'),sameWeek=grid.dataset.renderedWeek===weekStart;
    const positions=sameWeek?Array.from(grid.querySelectorAll('.day-column')).map(column=>({key:column.dataset.kind==='overdue'?'overdue':column.dataset.date,top:column.querySelector('.day-task-list')?.scrollTop||0})):[];
    const ancestors=[];if(sameWeek){for(let node=grid;node;node=node.parentElement)if(node.scrollTop||node.scrollLeft)ancestors.push([node,node.scrollTop,node.scrollLeft]);}
    grid.innerHTML=markup;grid.dataset.renderedWeek=weekStart;
    if(sameWeek){for(const column of grid.querySelectorAll('.day-column')){const key=column.dataset.kind==='overdue'?'overdue':column.dataset.date,saved=positions.find(item=>item.key===key),list=column.querySelector('.day-task-list');if(saved&&list)list.scrollTop=saved.top;}for(const [node,top,left] of ancestors){node.scrollTop=top;node.scrollLeft=left;}}
  }
  function replaceDayDialogList(markup) {
    const list=$('dayDialogList'),sameDay=$('dayDialog').open&&list.dataset.renderedDay===`${activeDayKind}:${activeDayDate}`;
    const top=sameDay?list.scrollTop:0,completedOpen=sameDay&&Boolean(list.querySelector('.day-dialog-completed')?.open);
    list.innerHTML=markup;list.dataset.renderedDay=`${activeDayKind}:${activeDayDate}`;
    const completed=list.querySelector('.day-dialog-completed');if(completed&&completedOpen)completed.open=true;
    list.scrollTop=top;
  }
  function renderTasks() {
    renderKanban();
    const all=visibleTasks('tasks'), open=weekTasks(all,{completed:false}), currentWeek=startOfWeek(todayKey());
    const allOverdue=weekStart>=currentWeek?sortOverdueTasks(open.filter(task=>task.executionDate&&task.executionDate<currentWeek)):[];
    const veryOverdue=allOverdue.filter(task=>task.executionDate<addDays(todayKey(),-7));
    const overdue=allOverdue.filter(task=>task.executionDate>=addDays(todayKey(),-7));
    $('weekLabel').textContent=formatWeekRange(weekStart);
    const cells=[{kind:'overdue',title:'ATRASADO',date:'',tasks:overdue,googleTasks:weekStart>=currentWeek?(googleTasksCache||[]).filter(item=>googleTaskPlannerVisible(item)&&googleTaskDate(item)&&googleTaskDate(item)<currentWeek).sort((a,b)=>googleTaskDate(a).localeCompare(googleTaskDate(b))):[]}];
    for (let i=0;i<7;i++) {
      const date=addDays(weekStart,i);
      cells.push({kind:'day',title:DAY_LABELS[i],date,tasks:weekTasks(open,{date}).sort(taskOrder),googleTasks:googleTasksForDate(date),calendarEvents:getCalendarEventsForDate(date)});
    }
    const gridMarkup=cells.map(cell=>{
      const dayKey=cell.kind==='overdue'?'overdue':cell.date;
      const completed=weekTasks(all,{completed:true}).filter(task=>cell.kind==='overdue'?weekStart>=currentWeek&&task.executionDate&&task.executionDate<currentWeek:task.executionDate===cell.date);
      const label=cell.kind==='overdue'?'ATRASADO':cell.title, dateText=cell.date?formatDate(cell.date,{day:'2-digit',month:'2-digit'}):'';
      const items=[...cell.tasks.filter(isReminderTask).map(task=>({kind:'local',item:task})),...(cell.googleTasks||[]).map(item=>({kind:'google',item})),...cell.tasks.filter(task=>!isReminderTask(task)).map(task=>({kind:'local',item:task}))];
      const shownItems=viewMode==='mobile'?items.slice(0,3):items;
      const extraTaskCount=Math.max(0,items.length-shownItems.length);
      const cards=shownItems.map(entry=>entry.kind==='google'?plannerGoogleTaskCard(entry.item,googleTaskDate(entry.item)):taskCard(entry.item,{compact:true,late:Boolean(entry.item.executionDate&&entry.item.executionDate<todayKey()),linked:cell.kind==='overdue',draggable:true})).join('');
      const calendarEvents=cell.calendarEvents||[],eventLines=calendarEvents.map(event=>plannerCalendarEventRow(event,cell.date)).join('');
      const calendarBlock=eventLines?`<div class="planner-calendar-events planner-calendar-events-open-day" data-open-day="${escapeHTML(cell.date)}" role="button" tabindex="0" aria-label="Abrir detalhes do dia ${escapeHTML(formatDate(cell.date,{weekday:'long',day:'2-digit',month:'2-digit'}))}">${eventLines}</div><div class="planner-calendar-task-divider" role="separator" aria-label="Tarefas"></div>`:'';
      const empty=cell.kind==='overdue'?'Nada atrasado':'Sem tarefas';
      const veryOverdueCard=cell.kind==='overdue'&&veryOverdue.length?`<button class="very-overdue-card" type="button" data-open-very-overdue aria-label="Abrir ${veryOverdue.length} tarefas muito atrasadas"><strong>MUITO ATRASADO</strong><span>${veryOverdue.length}</span></button>`:'';
      const extraParts=[];if(extraTaskCount>0)extraParts.push(`+${extraTaskCount} tarefas`);if(completed.length)extraParts.push(`${completed.length} concluídas`);const extra=extraParts.join(' • ');
      return `<section class="day-column${cell.date===todayKey()?' is-today':''}" data-kind="${cell.kind}"${cell.date?` data-date="${cell.date}"`:''} aria-label="${label}${dateText?` ${dateText}`:''}"><div class="day-head-row"><button class="day-heading-button" type="button" data-open-day="${dayKey}" aria-label="Abrir ${label}${dateText?` ${dateText}`:''}"><strong>${label}</strong>${dateText?`<time>${dateText}</time>`:''}<span class="day-count">${items.length}</span></button>${cell.date?`<button class="icon-btn day-add" type="button" data-add-date="${cell.date}" aria-label="Nova tarefa em ${cell.title} ${dateText}">＋</button>`:''}</div><div class="day-task-list" data-day-drop="${cell.date||''}">${calendarBlock}${cards||`<div class="day-empty">${empty}</div>`}</div>${veryOverdueCard}${extra?(viewMode==='mobile'?`<button class="day-extra-count" type="button" data-open-day="${escapeHTML(dayKey)}" aria-label="Abrir todas as tarefas de ${escapeHTML(label)}">${escapeHTML(extra)}</button>`:`<div class="day-extra-count">${escapeHTML(extra)}</div>`):''}</section>`;
    }).join('')+`<section class="week-drop-zone" aria-label="Ações de data"><h3>REPROGRAMAR</h3><button type="button" data-week-drop="remove-date" aria-label="Remover data de vencimento"><strong>REMOVER DATA</strong><span>Solte para tirar o vencimento</span></button><button type="button" data-week-drop="next-week" aria-label="Semana que vem"><strong>SEMANA QUE VEM</strong><span>Solte para próxima segunda</span></button><button type="button" data-week-drop="plan-date" aria-label="Planejar para outra data"><strong>PLANEJAR</strong><span>Solte para escolher uma data</span></button></section>`;
    replaceWeekGrid(gridMarkup);
    const unplanned=weekTasks(all,{completed:false,unplanned:true}).sort(taskOrder), completed=weekTasks(all,{completed:true}).sort((a,b)=>String(b.completedAt).localeCompare(String(a.completedAt)));
    $('unplannedCount').textContent=String(unplanned.length); $('completedCount').textContent=String(completed.length);
    renderPlannerPanels(); renderPlannerUpcomingIncome(); renderFilterButton(); renderDialogLists();
  }
  function renderPlannerPanels() {
    const all=visibleTasks('tasks'),planning=weekTasks(all,{completed:false,unplanned:true}).sort(taskOrder);
    const completed=weekTasks(all,{completed:true}).sort((a,b)=>String(b.completedAt).localeCompare(String(a.completedAt)));
    $('planningPanel').hidden=expandedSection!=='planning'; $('completedPanel').hidden=expandedSection!=='completed';
    $('planningBtn').setAttribute('aria-expanded',String(expandedSection==='planning'));
    $('completedBtn').setAttribute('aria-expanded',String(expandedSection==='completed'));
    $('planningList').innerHTML=planning.slice(0,planningVisibleLimit).map(task=>taskCard(task,{tile:true})).join('')||'<div class="empty">Sem tarefas para planejar.</div>';
    $('completedList').innerHTML=completed.slice(0,completedVisibleLimit).map(task=>taskCard(task,{tile:true,canMove:false})).join('')||'<div class="empty">Nenhuma tarefa concluída.</div>';
    $('planningMoreBtn').hidden=planning.length<=planningVisibleLimit; $('completedMoreBtn').hidden=completed.length<=completedVisibleLimit;
    document.body.classList.toggle('planner-expanded',Boolean(expandedSection));
  }
  function renderPlannerUpcomingIncome() {
    const list=$('plannerUpcomingIncomeList');if(!list)return;
    const {items}=collectUpcomingFinanceIncome();
    list.innerHTML=items.length?items.map(entry=>{
      const id=escapeHTML(entry.id),date=dateAtNoon(entry.date),dateLabel=date?date.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}):entry.date;
      return `<button class="planner-income-row" type="button" data-finance-open="${id}" aria-label="Ver detalhes de ${escapeHTML(entry.title)}"><time>${escapeHTML(dateLabel)}</time><span class="planner-income-name">${escapeHTML(entry.title)}</span><strong>+ ${escapeHTML(financeMoney(entry.amount))}</strong></button>`;
    }).join(''):'<p class="planner-income-empty">Nenhum recebimento previsto para este mês.</p>';
  }
  function togglePlannerSection(section,forceOpen=false) {
    if (forceOpen) expandedSection=section;
    else expandedSection=expandedSection===section?'':section;
    if (expandedSection==='planning') planningVisibleLimit=12;
    if (expandedSection==='completed') completedVisibleLimit=6;
    renderTasks();
  }
  function globalSearchNormalize(value){return String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');}
  function globalSearchDate(value){if(!value)return '';const text=String(value),date=/^\d{4}-\d{2}-\d{2}$/.test(text)?dateAtNoon(text):new Date(value);return date&&Number.isFinite(date.getTime())?date.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric'}):text;}
  function globalSearchRun(rawQuery){
    const query=globalSearchNormalize(String(rawQuery||'').trim()),terms=query.split(/\s+/).filter(Boolean),groups=new Map();if(!query)return groups;
    const add=(kind,label,item,fields,summary='',openKind='',openId='')=>{const text=globalSearchNormalize(fields.filter(Boolean).join(' '));if(!terms.every(term=>text.includes(term)))return;const row={kind,label,title:String(item.title||label||''),summary:String(summary||''),meta:String(item.meta||''),openKind,openId:String(openId||'')};if(!groups.has(kind))groups.set(kind,[]);groups.get(kind).push(row);};
    for(const task of tasks.filter(item=>item&&!item.deletedAt)){
      const tag=getTag(task.tagId),extraTaskTags=getTaskTagIds(task).map(id=>getTag(id).name).join(' '),folderName=userSettings.workFolders.find(item=>item.id===userSettings.taskWorkFolderIds?.[task.id])?.name||'',subtasks=normalizeTaskSubtasks(task.subtasks),comments=Array.isArray(task.comments)?task.comments:[],links=[task.link,...(Array.isArray(task.links)?task.links.map(link=>link?.label+' '+link?.url):[])].filter(Boolean).join(' '),status=task.completedAt?'Concluída':task.status==='waiting'?'Travada':task.status==='client_review'?'Em revisão':'Em andamento';
      add('Tarefas','Tarefa',{title:task.title,meta:[status,folderName,task.executionDate?globalSearchDate(task.executionDate):'',tag?.name||'',extraTaskTags].filter(Boolean).join(' · ')},[task.title,task.content,task.tagId,tag?.name,extraTaskTags,folderName,task.executionDate,task.createdAt,task.completedAt,status,task.link,links,...subtasks.map(item=>item.text),...comments.map(item=>item?.text)],task.content||subtasks.map(item=>item.text).join(' · '),'task',task.id);
    }
    for(const note of notes.filter(item=>item&&!item.deletedAt)){const noteTags=(note.tagIds||[]).map(id=>getTag(id).name).join(' '),links=noteLinks(note).join(' '),archived=userSettings.archivedNoteIds.includes(note.id);add('Notas','Nota',{title:note.title||'Nota sem título',meta:[archived?'ARQUIVADA':'',note.isPinned?'Fixada':'',globalSearchDate(note.updatedAt||note.createdAt),noteTags].filter(Boolean).join(' · ')},[note.title,note.content,noteTags,links,archived?'arquivada':''],note.content||links,'note',note.id);}
    if(privateNotesUnlocked){
      for(const note of privateNotes.filter(item=>item&&!item.deletedAt&&item.kind!=='log')){const tagsText=(note.tagIds||[]).map(id=>getTag(id).name).join(' '),links=noteLinks(note).join(' ');add('Notas privadas','Nota privada',{title:note.title||'Nota privada sem título',meta:[globalSearchDate(note.updatedAt||note.createdAt),tagsText].filter(Boolean).join(' · ')},[note.title,note.content,tagsText,links],note.content||links,'private-note',note.id);}
    }
    for(const log of logs.filter(item=>item&&!item.deletedAt)){
      const tag=tags.find(item=>item.id===log.tagId&&!item.deletedAt),locked=Boolean(log.isLocked),decrypted=locked&&unlockedLogIds.has(String(log.id))?getDecryptedPrivateLog(log.id):null,content=locked?(decrypted?.content||''):String(log.content||'');
      add('Logs','Log',{title:content||'Registro trancado',meta:[globalSearchDate(log.createdAt),tag?.name||'',locked?'Privado':''].filter(Boolean).join(' · ')},[content,tag?.name,globalSearchDate(log.createdAt),locked&&decrypted?'registro privado trancado':''],content,'log',log.id);
    }
    for(const log of privateLogs.filter(item=>item&&item.id&&unlockedLogIds.has(String(item.id))&&!logs.some(row=>String(row.id)===String(item.id)))){add('Logs','Log privado',{title:String(log.content||'Log privado'),meta:[globalSearchDate(log.createdAt),'Privado'].join(' · ')},[log.content,globalSearchDate(log.createdAt)],log.content,'private-log',log.id);}
    for(const entry of finances.filter(item=>item&&!item.deletedAt)){const tag=tags.find(item=>item.id===entry.tagId&&!item.deletedAt),flow=entry.kind==='income'?'ENTRADA':'SAÍDA',status=entry.status==='realized'?'Realizado':'Previsto',amount=financeMoney(entry.amount),occurrence=entry.installmentCount?`Parcela ${entry.occurrenceNumber}/${entry.installmentCount}`:entry.recurrence?'Recorrente':'';add('Finanças','Lançamento',{title:entry.title,meta:[globalSearchDate(entry.date),flow,status,amount,occurrence,tag?.name].filter(Boolean).join(' · ')},[entry.title,entry.kind,flow,status,entry.date,globalSearchDate(entry.date),amount,entry.amount,occurrence,tag?.name],'', 'finance',entry.id);}
    for(const item of bankTransactions.filter(row=>row&&!row.isDeleted&&!row.deletedAt)){const title=item.displayName||item.description||'Movimentação bancária',amount=financeMoney(item.amount),flow=item.direction==='income'?'Entrada':'Saída';add('Extrato bancário','Movimentação',{title,meta:[globalSearchDate(item.occurredAt),flow,amount,item.account||''].filter(Boolean).join(' · ')},[title,item.description,item.displayName,item.direction,flow,item.amount,amount,item.occurredAt,globalSearchDate(item.occurredAt),item.account,item.sourceMessageId],'');}
    for(const event of calendarEvents.map(normalizeCalendarEvent).filter(Boolean)){const day=event.allDay?event.startAt.slice(0,10):dateKey(new Date(event.startAt)),date=globalSearchDate(day),time=event.allDay?'Dia todo':calendarEventTimeLabel(event);add('Eventos','Evento',{title:event.title,meta:[date,time,event.location].filter(Boolean).join(' · ')},[event.title,date,day,time,event.location,event.url],'','calendar',day);}
    for(const tag of tags.filter(item=>item&&!item.deletedAt)){const linkedTasks=tasks.filter(task=>!task.deletedAt&&task.tagId===tag.id).length;add('Tags','Tag',{title:tag.name,meta:`${linkedTasks} tarefa${linkedTasks===1?'':'s'}`},[tag.name,tag.id,tag.color],`Cor ${tag.color}`);}
    for(const item of (userSettings.basecampMessages||[]).filter(row=>row&&!row.deletedAt)){const tag=tags.find(value=>value.id===item.tagId&&!value.deletedAt);add('Message Board','Registro',{title:String(item.text||'').slice(0,180),meta:[globalSearchDate(item.createdAt),tag?.name||'Sem tag'].filter(Boolean).join(' · ')},[item.text,tag?.name,item.createdAt],'');}
    for(const bill of userSettings.householdBills){const state=currentHouseholdBillStates()[bill.id],amount=financeMoney(bill.amount);add('Caixinhas','Conta configurada',{title:bill.title,meta:[`Dia ${String(bill.day).padStart(2,'0')}`,amount,state?.paid?'Paga':'Não marcada como paga'].join(' · ')},[bill.title,amount,bill.day,'conta caixinha',state?.paid?'paga':'']);}
    for(const rows of groups.values())rows.sort((a,b)=>a.title.localeCompare(b.title,'pt-BR'));
    return groups;
  }
  function renderGlobalSearchResults(){
    const query=$('globalSearchInput')?.value||'',container=$('globalSearchResults');if(!container)return;
    const groups=globalSearchRun(query),total=[...groups.values()].reduce((sum,rows)=>sum+rows.length,0);
    $('globalSearchCount').textContent=total?`${total} resultado${total===1?'':'s'}`:'0 resultados';
    if(!String(query).trim()){container.innerHTML='<p class="global-search-empty">Digite o que quer encontrar e aperte Enter.</p>';return;}
    if(!total){container.innerHTML='<p class="global-search-empty">Nada encontrado. Confira a palavra ou tente outra busca.</p>';return;}
    container.innerHTML=[...groups].map(([kind,rows])=>`<details class="global-search-group" open><summary>${escapeHTML(kind)} <span>${rows.length}</span></summary><div class="global-search-group-items">${rows.map((row,index)=>`<article class="global-search-result"><button class="global-search-open" type="button" data-global-open="${escapeHTML(row.openKind||'detail')}" data-id="${escapeHTML(row.openId)}" data-date="${escapeHTML(row.openId)}" data-group="${escapeHTML(kind)}" data-index="${index}"><strong>${escapeHTML(row.title)}</strong><span aria-hidden="true">↗</span></button><small>${escapeHTML(row.meta)}</small>${row.summary?`<p>${escapeHTML(row.summary)}</p>`:''}</article>`).join('')}</div></details>`).join('');
  }
  function invalidateGlobalSearchPrivateData(){const results=$('globalSearchResults'),count=$('globalSearchCount'),body=$('globalSearchDetailBody'),title=$('globalSearchDetailTitle'),detail=$('globalSearchDetailDialog');if(results)results.innerHTML='';if(count)count.textContent='';if(body)body.textContent='';if(title)title.textContent='';if(detail?.open)detail.close();}
  function openGlobalSearch(){const dialog=$('globalSearchDialog');renderGlobalSearchResults();if(!dialog.open)showAppDialog(dialog);requestAnimationFrame(()=>{$('globalSearchInput').focus();$('globalSearchInput').select();});}
  function handleGlobalSearchOpen(event){const button=event.target.closest('[data-global-open]');if(!button)return;const kind=button.dataset.globalOpen,id=button.dataset.id,date=button.dataset.date;$('globalSearchDialog').close();if(kind==='task'){setPage('tasks');setPlannerSubpage('kanban',false);openTaskDialog(id);return;}if(kind==='note'){setPage('notes');setNotesMode('public');openNoteDialog(id);return;}if(kind==='private-note'){if(!privateNotesUnlocked){showToast('Desbloqueie o cofre para abrir esta nota.');return;}setPage('notes');setNotesMode('private');openPrivateNoteEditor(id);return;}if(kind==='finance'){setPage('finance');openFinanceDialog(id);return;}if(kind==='calendar'&&isDateKey(date)){setPage('tasks');setPlannerSubpage('kanban',false);setWeek(date);openDayDialog(date);return;}const results=globalSearchRun($('globalSearchInput').value),row=results.get(button.dataset.group)?.[Number(button.dataset.index)];if(row){$('globalSearchDetailTitle').textContent=row.label||button.dataset.group;$('globalSearchDetailBody').textContent=[row.title,row.meta,row.summary].filter(Boolean).join('\n\n');showAppDialog($('globalSearchDetailDialog'));}}
  function renderAll() { renderTasks(); renderHome(); renderDashboard(); renderNotes(); renderLogs(); renderFinancePage(); renderNotesMode(); }
  function dashboardClockText(now=new Date()){
    return {time:now.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',hour12:false}),date:now.toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long',year:'numeric'})};
  }
  function dashboardCountdownLabel(event,now=Date.now()){
    const date=event.allDay?String(event.startAt).slice(0,10):dateKey(new Date(event.startAt));
    if(event.allDay&&allDayEventIncludesDate(event,dateKey(new Date(now))))return 'HOJE';
    const target=event.allDay?new Date(`${date}T00:00:00`).getTime():Date.parse(event.startAt);
    const remaining=Math.max(0,Math.floor((target-now)/1000)),days=Math.floor(remaining/86400),hours=Math.floor(remaining%86400/3600),minutes=Math.floor(remaining%3600/60),seconds=remaining%60;
    const pad=value=>String(value).padStart(2,'0');
    return days?`${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`:`${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  function dashboardEventDateTime(event){
    const date=event.allDay?String(event.startAt).slice(0,10):dateKey(new Date(event.startAt)),dateLabel=formatDate(date,{weekday:'long',day:'2-digit',month:'long',year:'numeric'}),prefix=date===todayKey()?'HOJE, ':date===addDays(todayKey(),1)?'AMANHÃ, ':'';
    if(event.allDay)return `${prefix}${dateLabel} - DIA TODO`;
    const dateObj=new Date(event.startAt),time=dateObj.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',hour12:false});
    return `${prefix}${dateLabel} - ${time}`;
  }
  function dashboardEventDayTag(event){const date=event.allDay?String(event.startAt).slice(0,10):dateKey(new Date(event.startAt));if(date===todayKey())return 'HOJE';if(date===addDays(todayKey(),1))return 'AMANHÃ';return formatDate(date,{weekday:'long',day:'2-digit',month:'short'}).replace(/\./g,'').toLocaleUpperCase('pt-BR');}
  function dashboardEventStartTime(event){if(event.allDay)return 'DIA TODO';return new Date(event.startAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',hour12:false});}
  function dashboardWeekEventsMarkup(){
    const today=todayKey(),days=Array.from({length:7},(_,i)=>addDays(today,i));
    return days.map(day=>{const dayEvents=calendarEvents.map(normalizeCalendarEvent).filter(event=>{if(!event)return false;return event.allDay?allDayEventIncludesDate(event,day):dateKey(new Date(event.startAt))===day;}).sort(calendarEventOrder),current=day===today,previewLimit=viewMode==='mobile'?1:2,visibleEvents=dayEvents.slice(0,previewLimit),moreCount=Math.max(0,dayEvents.length-visibleEvents.length);return `<section class="dashboard-week-day dashboard-week-day-clickable${current?' is-current-day':''}" data-dashboard-week-day="${escapeHTML(day)}" role="button" tabindex="0" aria-label="Ver ${dayEvents.length} evento${dayEvents.length===1?'':'s'} de ${escapeHTML(formatDate(day,{weekday:'long',day:'2-digit',month:'long'}))}"><h3>${escapeHTML(formatDate(day,{weekday:'long',day:'2-digit',month:'long'}))}</h3>${dayEvents.length?visibleEvents.map(event=>`<article class="dashboard-week-event"><time>${escapeHTML(dashboardEventStartTime(event))}</time><div><strong>${escapeHTML(event.title)}</strong></div></article>`).join(''):'<p class="dashboard-week-free">Tempo livre...</p>'}${moreCount?`<p class="dashboard-week-more">+${moreCount} evento${moreCount===1?'':'s'} · toque para ver todos</p>`:''}</section>`;}).join('');
  }
  function openDashboardDayEvents(day){
    if(!isDateKey(day))return;const dialog=$('dashboardDayEventsDialog'),title=$('dashboardDayEventsTitle'),list=$('dashboardDayEventsList');if(!dialog||!title||!list)return;
    title.textContent=formatDate(day,{weekday:'long',day:'2-digit',month:'long'});
    const dayEvents=calendarEvents.map(normalizeCalendarEvent).filter(event=>{if(!event)return false;return event.allDay?allDayEventIncludesDate(event,day):dateKey(new Date(event.startAt))===day;}).sort(calendarEventOrder);
    list.innerHTML=dayEvents.length?dayEvents.map(event=>{const info=String(event.location||'').trim(),description=String(event.description||'').trim(),time=event.allDay?'Dia todo':`${dashboardEventStartTime(event)}${event.endAt?`–${new Date(event.endAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',hour12:false})}`:''}`;return `<article class="dashboard-day-event" data-day-countdown-event="${escapeHTML(event.id)}"><div class="dashboard-day-event-heading"><time>${escapeHTML(time)}</time><strong>${escapeHTML(event.title)}</strong></div><div class="dashboard-day-event-countdown" data-day-event-countdown>${escapeHTML(dashboardCountdownLabel(event))}</div>${info?`<p><b>Local:</b> ${escapeHTML(info)}</p>`:''}${description?`<p><b>Descrição:</b> ${escapeHTML(description)}</p>`:''}</article>`;}).join(''):'<p class="dashboard-week-free">Tempo livre...</p>';
    showAppDialog(dialog);
  }
  function dashboardEventInfo(event){return String(event.location||'').trim()||String(event.description||'').trim();}
  function dashboardPrimaryEvents(){
    const primaryPrefix='giovanni.p.rimoli@gmail.com:';
    return getUpcomingCalendarEvents().filter(event=>String(event.id).startsWith(primaryPrefix)&&!calendarEventIsCompleted(event)&&!calendarEventIsDismissed(event)&&!calendarEventIsPast(event)).sort(calendarEventOrder);
  }
  function openDashboardEventPicker(){
    const dialog=$('dashboardEventPickerDialog'),list=$('dashboardEventPickerList');if(!dialog||!list)return;
    const events=dashboardPrimaryEvents();
    list.innerHTML=events.length?events.map(event=>`<button class="dashboard-event-choice${userSettings.dashboardPinnedEventId===event.id?' is-selected':''}" type="button" data-dashboard-pick-event="${escapeHTML(event.id)}"><strong>${escapeHTML(event.title)}</strong><span>${escapeHTML(dashboardEventDateTime(event))}</span><small>${escapeHTML(dashboardEventInfo(event)||'Sem local ou descrição')}</small></button>`).join(''):'<p class="dashboard-event-picker-empty">Nenhum evento futuro carregado. Atualize a agenda no DASH e tente de novo.</p>';
    showAppDialog(dialog);
  }
  function selectDashboardEvent(eventId){
    const event=dashboardPrimaryEvents().find(item=>item.id===eventId);if(!event)return;
    userSettings.dashboardPinnedEventId=event.id;saveUserSettings();$('dashboardEventPickerDialog')?.close();renderDashboard();showToast(`Evento escolhido: ${event.title}`);
  }
  function clearDashboardEventSelection(){userSettings.dashboardPinnedEventId='';saveUserSettings();$('dashboardEventPickerDialog')?.close();renderDashboard();showToast('Evento escolhido removido.');}
  function tickDashboardCountdowns(){
    if(currentPage!=='dashboard'){
      if(dashboardCountdownTimer){clearInterval(dashboardCountdownTimer);dashboardCountdownTimer=null;}
      if(dashboardClockTimer){clearInterval(dashboardClockTimer);dashboardClockTimer=null;}
      return;
    }
    const now=Date.now();
    const shouldAdvance=Array.from(document.querySelectorAll('[data-countdown-event]')).some(card=>{
      const raw=calendarEvents.find(item=>String(item.id)===card.dataset.countdownEvent),event=raw?normalizeCalendarEvent(raw):null;
      if(!event||calendarEventIsCompleted(event)||calendarEventIsDismissed(event))return false;
      // A pinned multi-day event stays visible until its exclusive end. Re-rendering
      // while it is still pinned would recursively restart this timer.
      return calendarEventIsPast(event);
    });
    if(shouldAdvance){renderDashboard();return;}
    document.querySelectorAll('[data-countdown-event]').forEach(card=>{const event=calendarEvents.find(item=>String(item.id)===card.dataset.countdownEvent),node=card.querySelector('[data-countdown-value]');if(event&&node)node.textContent=dashboardCountdownLabel(normalizeCalendarEvent(event),now);});
    document.querySelectorAll('[data-day-countdown-event]').forEach(card=>{const event=calendarEvents.find(item=>String(item.id)===card.dataset.dayCountdownEvent),node=card.querySelector('[data-day-event-countdown]');if(event&&node)node.textContent=dashboardCountdownLabel(normalizeCalendarEvent(event),now);});
    const clock=dashboardClockText(new Date(now));if($('dashboardClockTime'))$('dashboardClockTime').textContent=clock.time;if($('dashboardClockDate'))$('dashboardClockDate').textContent=clock.date;
  }
  function startDashboardCountdown(){
    if(dashboardCountdownTimer)clearInterval(dashboardCountdownTimer);if(dashboardClockTimer)clearInterval(dashboardClockTimer);
    dashboardCountdownTimer=null;dashboardClockTimer=null;
    if(currentPage==='dashboard'){dashboardCountdownTimer=window.setInterval(tickDashboardCountdowns,1000);dashboardClockTimer=dashboardCountdownTimer;tickDashboardCountdowns();}
  }
  function renderDashboard(){
    const container=$('dashboardCountdowns'),weekAgenda=$('dashboardWeekAgenda');if(!container)return;
    const events=dashboardPrimaryEvents(),pinnedId=userSettings.dashboardPinnedEventId||'',primaryPrefix='giovanni.p.rimoli@gmail.com:',pinnedRaw=calendarEvents.find(item=>String(item.id)===pinnedId),pinnedCandidate=pinnedRaw?normalizeCalendarEvent(pinnedRaw):null,pinned=pinnedCandidate&&String(pinnedCandidate.id).startsWith(primaryPrefix)&&!calendarEventIsCompleted(pinnedCandidate)&&!calendarEventIsDismissed(pinnedCandidate)&&!calendarEventIsPast(pinnedCandidate)?pinnedCandidate:null;
    const clock=dashboardClockText();
    const clockCard=`<article class="dashboard-tile countdown-card clock-card" style="--tile-accent:#79aaff"><strong class="clock-time" id="dashboardClockTime">${escapeHTML(clock.time)}</strong><small class="clock-date" id="dashboardClockDate">${escapeHTML(clock.date)}</small></article>`;
    const chosenCard=pinned?`<article class="dashboard-tile countdown-card chosen-event-card chosen-event-neon" data-countdown-event="${escapeHTML(pinned.id)}" style="--tile-accent:#ff5364"><div class="countdown-event-heading"><span class="countdown-label">${escapeHTML(dashboardEventDateTime(pinned))}</span><button class="countdown-choice-button" type="button" data-dashboard-choose-event aria-label="Trocar evento escolhido">TROCAR</button></div><strong class="countdown-title">${escapeHTML(pinned.title)}</strong><div class="countdown-value" data-countdown-value>${escapeHTML(dashboardCountdownLabel(pinned))}</div><small class="countdown-info">${escapeHTML(dashboardEventInfo(pinned))}</small></article>`:`<button class="dashboard-tile countdown-card choose-event-card" type="button" data-dashboard-choose-event style="--tile-accent:#be9aff"><span class="countdown-label">SEU EVENTO</span><strong class="countdown-title">Escolha um evento</strong><span class="countdown-info">Toque para selecionar na sua agenda</span></button>`;

    container.innerHTML=clockCard+chosenCard;
    if(weekAgenda)weekAgenda.innerHTML=dashboardWeekEventsMarkup();
    startDashboardCountdown();
  }
  function homeDateLabel(date) {
    const text=formatDate(date).replace(/\./g,'');
    const title=text.charAt(0).toLocaleUpperCase('pt-BR')+text.slice(1);
    if(date===todayKey())return `HOJE - ${title}`;
    if(date===addDays(todayKey(),1))return `AMANHÃ - ${title}`;
    return title;
  }
  function renderHomeTaskList(id,list) {
    const node=$(id);
    node.innerHTML=list.length?list.map(task=>{const tag=getTag(task.tagId),late=task.executionDate<todayKey();return `<article class="home-task-row${late?' is-late':''}"><div class="home-task-main"><span class="home-item-date">${escapeHTML(homeDateLabel(task.executionDate))}</span><button class="home-item-open" type="button" data-edit-task="${escapeHTML(task.id)}">${task.recurrence?'<span class="task-recurrence-icon" aria-label="Tarefa recorrente" title="Recorrente">↻</span> ':''}${escapeHTML(task.title)}</button><span class="home-tag-pill" style="--tag-color:${escapeHTML(tag.color)}">${escapeHTML(tag.name)}</span></div></article>`;}).join(''):'<div class="empty">Sem tarefas.</div>';
  }
  function renderHomeEvents() {
    const node=$('homeUpcomingEventsList');if(!node)return;
    const events=getUpcomingCalendarEvents();
    node.innerHTML=events.length?events.map(event=>{
      const date=event.allDay?dateAtNoon(event.startAt):new Date(event.startAt);
      const day=date?.toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'}).replace(/\./g,'')||'';
      const when=event.allDay?'Dia todo':date?.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})||'';
      const completed=calendarEventIsCompleted(event);return `<article class="home-event-row${completed?' is-completed':''}"><div class="home-event-main"><span class="home-item-date">${escapeHTML(day)}${when?` · ${escapeHTML(when)}`:''}</span><div class="home-event-title">${escapeHTML(event.title)}</div>${event.location?`<span class="home-event-location">${escapeHTML(event.location)}</span>`:''}</div><div class="home-event-actions">${event.url?`<a class="home-event-link" href="${escapeHTML(event.url)}" target="_blank" rel="noopener noreferrer" aria-label="Abrir evento">↗</a>`:''}${calendarEventCompleteButton(event)}</div></article>`;
    }).join(''):'<div class="empty">Nenhum evento próximo.</div>';
  }
  function galleryEscape(value){return escapeHTML(String(value??''));}
  function galleryRelative(value){const time=Date.parse(value||'');if(!Number.isFinite(time))return '';const mins=Math.max(0,Math.floor((Date.now()-time)/60000));if(mins<1)return 'agora';if(mins<60)return `há ${mins} min`;const hours=Math.floor(mins/60);if(hours<24)return `há ${hours} h`;const days=Math.floor(hours/24);if(days<7)return `há ${days} d`;return new Date(time).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'});}
  function basecampRow(text,{color='',action='',href='',meta=''}={}){const label=galleryEscape(text),dot=`<span class="basecamp-dot" style="--tag-color:${galleryEscape(color)}"></span>`,body=href?`<a href="${galleryEscape(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`:action?`<button type="button" ${action}>${label}</button>`:`<span>${label}</span>`;return `<div class="basecamp-row">${dot}${body}${meta?`<small class="basecamp-row-meta">${galleryEscape(meta)}</small>`:''}</div>`;}
  function renderBasecampCalendar(){const today=todayKey(),tomorrow=addDays(today,1);for(const [id,date] of [['basecampCalendarToday',today],['basecampCalendarTomorrow',tomorrow]]){const node=$(id);if(!node)continue;const events=getCalendarEventsForDate(date),dayTasks=date===today?tasks.filter(task=>!task.deletedAt&&!task.completedAt&&!isReminderTask(task)&&task.executionDate===today).sort(taskOrder):[],rows=[...events.map(event=>({time:calendarEventTimeLabel(event),title:event.title,color:'#91c6ff',url:event.url,kind:'event',event})),...dayTasks.map(task=>({time:'',title:task.title,color:getTag(task.tagId).color,task,kind:'task'}))];node.innerHTML=rows.length?rows.slice(0,8).map(item=>item.kind==='event'?`<div class="basecamp-row basecamp-event-row${calendarEventIsCompleted(item.event)?' is-completed':''}"><span class="basecamp-dot" style="--tag-color:${galleryEscape(item.color)}"></span><a class="basecamp-event-copy" href="${galleryEscape(item.url||'')}" target="_blank" rel="noopener noreferrer">${galleryEscape(`${item.time?`${item.time} · `:''}${item.title}`)}</a>${calendarEventCompleteButton(item.event,{dismiss:true})}</div>`:basecampRow(`${item.time?`${item.time} · `:''}${item.title}`,{color:item.color,action:`data-basecamp-task="${galleryEscape(item.task.id)}"`})).join(''):`<div class="basecamp-empty">${date===today?'Sem eventos ou tarefas para hoje.':'Sem eventos para amanhã.'}</div>`;if(rows.length>8)node.insertAdjacentHTML('beforeend',`<small class="basecamp-status">+ ${rows.length-8} itens</small>`);}}
  function renderBasecampClients(){const node=$('basecampClients');if(!node)return;const ignored=new Set(['vida','trabalho','outro','flow-entry','flow-exit','90b02530-de33-45dd-9309-0e4ab56aa099','7e1b689e-a2e1-4420-a634-432c1ede0eca','e6028b46-e0c4-4d2d-a759-475cc91f147b','0bfd45d1-e43e-4104-a36d-f9a40606d201','1b150c07-f741-4d4f-9b36-3532ee3e9d36','3d68363b-e81b-4df1-afac-8b366df39f20','2f27a228-efbc-444f-b449-8c54fbd3ff2b','7609816a-b559-4937-bee3-d3631fe77666','f6b470ed-5dfb-454b-83ce-b4ffe0436fba','0bfd45d1-e43e-4104-a36d-f9a40606d201']);const grouped=new Map();for(const task of tasks.filter(item=>!item.deletedAt&&!item.completedAt&&!isReminderTask(item))){const tag=getTag(task.tagId);if(ignored.has(tag.id)||!(/^@/.test(tag.name)||/cliente/i.test(tag.name)))continue;if(!grouped.has(tag.id))grouped.set(tag.id,{tag,tasks:[]});grouped.get(tag.id).tasks.push(task);}const clients=[...grouped.values()].sort((a,b)=>b.tasks.length-a.tasks.length||a.tag.name.localeCompare(b.tag.name,'pt-BR'));node.innerHTML=clients.length?clients.slice(0,5).map(({tag, tasks:rows})=>{const list=rows.sort(taskOrder).slice(0,3);return `<div class="basecamp-client-group"><button class="basecamp-client-name" type="button" data-basecamp-client-filter="${galleryEscape(tag.id)}"><span class="basecamp-dot" style="--tag-color:${galleryEscape(tag.color)}"></span> ${galleryEscape(tag.name)}</button>${list.map(task=>{const checklist=normalizeTaskSubtasks(task.subtasks),status=checklist.some(item=>item.completed)&&checklist.some(item=>!item.completed)?'FAZENDO':'A FAZER';return `<div class="basecamp-row"><span class="basecamp-dot" style="--tag-color:${galleryEscape(tag.color)}"></span><button type="button" data-edit-task="${galleryEscape(task.id)}">${galleryEscape(task.title)} <small class="basecamp-status">${status}</small></button></div>`;}).join('')}<small class="basecamp-status">${rows.length} trabalho${rows.length===1?'':'s'} em aberto</small></div>`;}).join(''):'<div class="basecamp-empty">Nenhum trabalho aberto com tag de cliente. Use uma tag de cliente, como @GEP ou @SMOL.</div>';}
  function renderBasecampDocs(){const node=$('basecampDocs');if(!node)return;const rows=[];for(const task of tasks.filter(item=>!item.deletedAt&&item.link)){const tag=getTag(task.tagId);rows.push({title:task.title,url:task.link,kind:tag.name,at:task.updatedAt||task.createdAt});}for(const note of notes.filter(item=>!item.deletedAt)){for(const url of noteLinks(note))rows.push({title:note.title||'Nota sem título',url,kind:'Nota',at:note.updatedAt||note.createdAt});}rows.sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')));const seen=new Set(),unique=rows.filter(row=>!seen.has(row.url)&&seen.add(row.url));node.innerHTML=unique.length?unique.slice(0,3).map(row=>`<a class="basecamp-doc-link" href="${galleryEscape(row.url)}" target="_blank" rel="noopener noreferrer"><span>↗</span><span>${galleryEscape(row.title)}</span></a>`).join(''):'<div class="basecamp-empty">Links de tarefas/notas aparecem aqui.</div>';}
  function boardNotes(){return [...(normalizeUserSettings(userSettings).basecampMessages||[])].sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));}
  function renderBasecampBoard(){const timeline=$('basecampBoardTimeline'),preview=$('basecampMessagePreview');if(!timeline)return;const quickTag=$('basecampQuickTag'),selectedQuick=quickTag?.value||'';if(quickTag){const quickOptions=`<option value="">Sem tag</option>${tags.filter(tag=>!tag.deletedAt).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(tag=>`<option value="${galleryEscape(tag.id)}">${galleryEscape(tag.name)}</option>`).join('')}`;if(quickTag.innerHTML!==quickOptions)quickTag.innerHTML=quickOptions;if(selectedQuick&&tags.some(tag=>tag.id===selectedQuick&&!tag.deletedAt))quickTag.value=selectedQuick;}const search=String($('basecampBoardSearch')?.value||'').trim().toLocaleLowerCase('pt-BR'),selected=$('basecampBoardTagFilter')?.value||'';const all=boardNotes().slice().sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))),filtered=all.filter(item=>{const tag=tags.find(t=>t.id===item.tagId&&!t.deletedAt),text=`${item.text} ${tag?.name||''}`.toLocaleLowerCase('pt-BR');return(!selected||item.tagId===selected)&&(!search||text.includes(search));});const count=$('basecampBoardCount');if(count)count.textContent=`${filtered.length} registro${filtered.length===1?'':'s'}`;const options=`<option value="">Todas as tags</option>${tags.filter(tag=>!tag.deletedAt).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(tag=>`<option value="${galleryEscape(tag.id)}" ${tag.id===selected?'selected':''}>${galleryEscape(tag.name)}</option>`).join('')}`;const filter=$('basecampBoardTagFilter');if(filter){const old=filter.value;if(filter.innerHTML!==options)filter.innerHTML=options;if(old&&tags.some(tag=>tag.id===old&&!tag.deletedAt))filter.value=old;}
    timeline.innerHTML=filtered.length?filtered.map(item=>{const tag=tags.find(t=>t.id===item.tagId&&!t.deletedAt);return `<article class="basecamp-message"><span class="basecamp-message-avatar">G</span><div class="basecamp-message-main"><div class="basecamp-message-text">${galleryEscape(item.text)}</div><div class="basecamp-message-meta"><time>${galleryEscape(formatDate(dateKey(new Date(item.createdAt)),{weekday:'short',day:'2-digit',month:'2-digit'}))} · ${galleryEscape(new Date(item.createdAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}))}</time>${tag?`<span class="basecamp-message-tag" style="--tag-color:${galleryEscape(tag.color)}">#${galleryEscape(tag.name.replace(/^@/,''))}</span>`:'<span>sem tag</span>'}</div></div><button type="button" class="basecamp-message-edit" data-basecamp-edit-message="${galleryEscape(item.id)}" aria-label="Editar mensagem">✎</button><button type="button" class="basecamp-message-edit" data-basecamp-delete-message="${galleryEscape(item.id)}" aria-label="Excluir mensagem">×</button></article>`;}).join(''):'<div class="basecamp-empty">Nenhum registro combina com essa busca/tag.</div>';
    if(preview){preview.innerHTML=all.length?all.slice(0,2).map(item=>`<div class="basecamp-row"><span class="basecamp-dot" style="--tag-color:${galleryEscape(getTag(item.tagId).color)}"></span><span>${galleryEscape(String(item.text).slice(0,64))}</span></div>`).join(''):`<div class="basecamp-empty">Seu mural começa com uma nota rápida.</div>`;}}
  function renderBasecampCalendarWeek(){setPage('tasks');setPlannerSubpage('kanban',false);}
  function renderHome(){const today=todayKey(),dateNode=$('galleryDateLabel');if(dateNode)dateNode.textContent=formatDate(today,{weekday:'long',day:'2-digit',month:'long'});const latest=[...tasks.filter(x=>!x.deletedAt),...notes.filter(x=>!x.deletedAt),...logs.filter(x=>!x.deletedAt),...finances.filter(x=>!x.deletedAt),...(userSettings.basecampMessages||[])].map(x=>x.updatedAt||x.createdAt).filter(Boolean).sort().at(-1),activity=$('basecampActivityLine');if(activity)activity.textContent=latest?`Atividade recente · atualizado ${galleryRelative(latest)}`:'Ainda sem atividade recente';renderBasecampCalendar();renderBasecampClients();renderBasecampDocs();renderBasecampBoard();}
  function logTimestampLabel(createdAt,content='') {
    const date=new Date(createdAt);if(!Number.isFinite(date.getTime()))return '';
    const minutes=Math.max(0,Math.floor((Date.now()-date.getTime())/60000)),days=Math.floor(minutes/1440),hours=Math.floor(minutes%1440/60),mins=minutes%60;
    const duration=`${days}d.${hours}h.${mins}m`,today=todayKey(),yesterday=addDays(today,-1),key=dateKey(date);
    const relative=key===today?'Hoje/':key===yesterday?'Ontem/':'';
    const weekday=date.toLocaleDateString('pt-BR',{weekday:'short'}).replace(/\./g,'');
    const weekdayTitle=weekday.charAt(0).toLocaleUpperCase('pt-BR')+weekday.slice(1);
    const time=date.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
    const shortDate=date.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit',year:'2-digit'});
    return `🕑[${duration}] ${content} ➡️ ${time} - ${relative}${weekdayTitle}, ${shortDate}`;
  }
  function renderLogTagOptions(selected='') {
    const options=`<option value="">SEM TAG</option>${tags.filter(tag=>!tag.deletedAt).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(tag=>`<option value="${escapeHTML(tag.id)}" ${tag.id===selected?'selected':''}>${escapeHTML(tag.name)}</option>`).join('')}`;
    const input=$('logTagSelect');if(input)input.innerHTML=options;
    return options;
  }
  function renderLogs() {
    const list=$('logsList');if(!list)return;
    renderLogTagOptions($('logTagSelect')?.value||'');
    const cutoff=logRange==='all'?0:Date.now()-({ '7d':7,'30d':30,'12w':84 }[logRange]||7)*86400000;
    const selected=selectedPageTags('log'),visible=logs.filter(log=>!log.deletedAt&&Date.parse(log.createdAt)>=cutoff&&(!selected.length||selected.includes(log.tagId))).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
    document.querySelectorAll('[data-log-range]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.logRange===logRange)));
    list.innerHTML=visible.length?visible.map(log=>{
      const logId=String(log.id),id=escapeHTML(logId),tag=tags.find(item=>item.id===log.tagId&&!item.deletedAt),opened=Boolean(log.isLocked&&unlockedLogIds.has(logId)),privateLog=opened?getDecryptedPrivateLog(logId):null;
      const content=log.isLocked?(privateLog?String(privateLog.content??''):'🔒 Registro trancado'):log.content,date=new Date(log.createdAt),validDate=Number.isFinite(date.getTime());
      const day=validDate?date.toLocaleDateString('pt-BR',{day:'2-digit'}):'--',month=validDate?date.toLocaleDateString('pt-BR',{month:'short'}).replace(/\./g,''):'',year=validDate?date.toLocaleDateString('pt-BR',{year:'2-digit'}):'';
      const meta=logTimestampLabel(log.createdAt,'').replace(/\s+➡️\s+/,' · '),tagBadge=tag?`<span class="log-tag-pill" style="--tag-color:${escapeHTML(tag.color)}">${escapeHTML(tag.name)}</span>`:'<span class="log-tag-pill log-no-tag">SEM TAG</span>';
      const lockAction=!log.isLocked?'lock':opened?'hide':'unlock',lockLabel=lockAction==='unlock'?'DESTRANCAR 🔒':'TRANCAR 🔒';
      const tagOptions=`<option value="">SEM TAG</option>${tags.filter(item=>!item.deletedAt).map(item=>`<option value="${escapeHTML(item.id)}" ${item.id===log.tagId?'selected':''}>${escapeHTML(item.name)}</option>`).join('')}`;
      return `<article class="log-entry" data-log-id="${id}"><time class="log-date" datetime="${escapeHTML(log.createdAt)}"><strong>${day}</strong><span>${escapeHTML(month)}</span><small>${year}</small></time><div class="log-axis" style="--log-dot:${escapeHTML(tag?.color||'#73d6a2')}" aria-hidden="true"><span class="log-dot"></span></div><div class="log-card"><div class="log-card-header">${tagBadge}<span class="log-time-meta">${escapeHTML(meta)}</span></div><p class="log-content">${escapeHTML(content)}</p><div class="log-entry-footer"><div class="log-entry-actions"><button class="log-action" type="button" data-log-action="tag" aria-label="Adicionar ou alterar tag do log">＋TAG</button><select class="log-tag-select" data-log-tag-select="${id}" aria-label="Tag deste log" hidden>${tagOptions}</select><button class="log-action log-add-tag" type="button" data-log-action="add-tag" data-log-id="${id}" hidden>＋ ADC</button><button class="log-action" type="button" data-log-action="${lockAction}" data-log-id="${id}">${lockLabel}</button><button class="log-action log-action-delete" type="button" data-log-action="delete" data-log-id="${id}">EXCLUIR</button></div></div></div></article>`;
    }).join(''):'<p class="empty">Nenhum registro neste período.</p>';
  }
  function saveLogFromForm(event) {
    event.preventDefault();const content=$('logText').value.trim();if(!content)return;
    const tagId=$('logTagSelect').value,now=nowISO();logs.unshift({id:makeId(),content,tagId,isLocked:false,createdAt:now,updatedAt:now,deletedAt:null});
    $('logText').value='';$('logTagSelect').value='';saveLogs();showToast('Registro salvo.');
  }
  function setLogRange(range) {
    if(!['7d','30d','12w','all'].includes(range))return;
    logRange=range;localStorage.setItem(LOG_RANGE_KEY,range);renderLogs();
  }
  function financeMoney(amount) { return new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(amount)||0); }
  function getDailyAllowanceEndDate() {
    const today=dateAtNoon(todayKey());if(!today)return '';
    const target=new Date(today.getFullYear(),today.getMonth(),5,12);if(today.getDate()>5)target.setMonth(target.getMonth()+1);
    return dateKey(target);
  }
  function householdBillCycleKey() { return todayKey().slice(0,7); }
  function currentHouseholdBillStates() { return userSettings.householdBillCycles?.[householdBillCycleKey()]||{}; }
  function saveHouseholdBillState(billId,state) {
    const month=householdBillCycleKey(),cycles=userSettings.householdBillCycles||{},current=cycles[month]||{};
    userSettings.householdBillCycles={...cycles,[month]:{...current,[billId]:{paid:Boolean(state.paid),deductedAmount:Math.max(0,Math.round((Number(state.deductedAmount)||0)*100)/100),paidAt:String(state.paidAt||'')}}};saveUserSettings(true,true);
  }
  function setHouseholdCashboxAmount(amount) {
    const now=nowISO(),value=Math.max(0,Math.round((Number(amount)||0)*100)/100);
    financeState=normalizeFinanceState({...financeState,cashboxAmount:value,cashboxUpdatedAt:now,updatedAt:now});localStorage.setItem(FINANCE_STATE_KEY,JSON.stringify(financeState));
  }
  function renderHouseholdBuckets() {
    const grid=$('householdBucketsGrid'),monthNode=$('householdBucketsMonth');if(!grid||!monthNode)return;
    const today=todayKey(),month=householdBillCycleKey(),monthDate=dateAtNoon(`${month}-01`),states=currentHouseholdBillStates(),s24Task=tasks.find(task=>!task.deletedAt&&String(task.title||'').toLocaleLowerCase('pt-BR').includes('s24')&&task.recurrence?.frequency==='monthly'),fallback=userSettings.householdBills.find(bill=>bill.id==='s24')?.knownUntil,s24Until=isDateKey(s24Task?.recurrence?.until)?s24Task.recurrence.until:fallback;
    monthNode.textContent=(monthDate?monthDate.toLocaleDateString('pt-BR',{month:'long',year:'numeric'}):month).toLocaleUpperCase('pt-BR');
    const bills=userSettings.householdBills.filter(bill=>bill.id!=='s24'||!s24Until||today<=s24Until).map(bill=>({...bill,until:bill.id==='s24'?s24Until:null})).sort((a,b)=>a.day-b.day),cashbox=Math.max(0,Number(financeState.cashboxAmount)||0),goals=userSettings.savingsGoals||[],goalSavings=goals.reduce((sum,goal)=>sum+Math.max(0,Number(goal.savedAmount)||0),0);
    const fixedBillsMissing=Math.max(0,bills.filter(bill=>!states[bill.id]?.paid).reduce((sum,bill)=>sum+bill.amount,0)-cashbox),goalMissing=goals.reduce((sum,goal)=>sum+Math.max(0,(Number(goal.targetAmount)||0)-(Number(goal.savedAmount)||0)),0);
    $('householdBucketsSavedBills').textContent=financeMoney(cashbox);$('householdBucketsSavedGoals').textContent=financeMoney(goalSavings);$('householdBucketsSaved').textContent=financeMoney(cashbox+goalSavings);
    $('householdBucketsMissingBills').textContent=financeMoney(fixedBillsMissing);$('householdBucketsMissingGoals').textContent=financeMoney(goalMissing);$('householdBucketsMissing').textContent=financeMoney(fixedBillsMissing+goalMissing);
    let available=cashbox;
    grid.innerHTML=bills.map(bill=>{
      const state=states[bill.id]||{},paid=Boolean(state.paid),deducted=Math.max(0,Number(state.deductedAmount)||0),funded=paid?bill.amount:Math.min(bill.amount,available);
      if(!paid)available=Math.max(0,available-funded);
      const missing=Math.max(0,bill.amount-funded),percent=paid?100:bill.amount?Math.min(100,funded/bill.amount*100):0,complete=paid||missing===0;
      const dueLabel=`Vence dia ${String(bill.day).padStart(2,'0')}`,untilLabel=bill.until?`Última parcela: ${dateAtNoon(bill.until)?.toLocaleDateString('pt-BR')||bill.until}`:'',detailLeft=paid?'Paga':`${financeMoney(funded)} reservados`,detailRight=paid?(deducted?`${financeMoney(deducted)} descontados`:'Saldo preservado'):missing?`Faltam ${financeMoney(missing)}`:'Completo';
      return `<article class="household-bucket${complete?' complete':''}${paid?' is-paid':''}"><div class="household-bucket-head"><div><h4>${escapeHTML(bill.title)}</h4><span>${dueLabel}</span></div><strong>${escapeHTML(financeMoney(bill.amount))}</strong></div>${untilLabel?`<small class="household-bucket-until">${escapeHTML(untilLabel)}</small>`:''}<div class="household-bucket-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(percent)}" aria-label="${escapeHTML(bill.title)}: ${Math.round(percent)}% ${paid?'pago':'reservado'}"><span style="width:${percent.toFixed(2)}%"></span></div><div class="household-bucket-details"><span>${escapeHTML(detailLeft)}</span><b>${escapeHTML(detailRight)}</b></div><strong class="household-bucket-mobile-amount">${escapeHTML(financeMoney(bill.amount))}</strong><div class="household-bill-actions"><button class="household-bucket-toggle${paid?' is-paid':''}" type="button" data-household-bill-toggle="${escapeHTML(bill.id)}" aria-pressed="${paid}">${paid?'Marcar não paga':'Marcar paga'}</button><button class="btn small" type="button" data-household-bill-edit="${escapeHTML(bill.id)}" aria-label="Editar ${escapeHTML(bill.title)}">Editar</button><button class="btn small danger" type="button" data-household-bill-delete="${escapeHTML(bill.id)}" aria-label="Excluir ${escapeHTML(bill.title)}">Excluir</button></div></article>`;
    }).join('');
    grid.insertAdjacentHTML('beforeend',goals.map(goal=>{const saved=Math.max(0,Number(goal.savedAmount)||0),missing=Math.max(0,goal.targetAmount-saved),percent=goal.targetAmount?Math.min(100,Math.round(saved/goal.targetAmount*100)):0;return `<article class="household-bucket savings-goal${missing===0?' complete':''}" data-savings-goal="${escapeHTML(goal.id)}"><div class="household-bucket-head"><div><h4>${escapeHTML(goal.name)}</h4><span>Meta de economia</span></div><strong>${escapeHTML(financeMoney(goal.targetAmount))}</strong></div><div class="household-bucket-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}" aria-label="${escapeHTML(goal.name)}: ${percent}% guardado"><span style="width:${percent}%"></span></div><div class="household-bucket-details"><span>${financeMoney(saved)} guardados</span><b>${missing?`Faltam ${financeMoney(missing)}`:'Meta atingida'}</b></div><form class="savings-goal-deposit" data-savings-goal-form="${escapeHTML(goal.id)}"><label class="sr-only" for="savingsDeposit-${escapeHTML(goal.id)}">Adicionar à meta ${escapeHTML(goal.name)}</label><input id="savingsDeposit-${escapeHTML(goal.id)}" name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="Valor do depósito" aria-label="Valor do depósito para ${escapeHTML(goal.name)}"><button class="household-bucket-toggle" type="button" data-savings-goal-deposit="${escapeHTML(goal.id)}">Guardar</button></form><form class="savings-goal-deposit savings-goal-withdraw" data-savings-goal-withdraw-form="${escapeHTML(goal.id)}"><label class="sr-only" for="savingsWithdraw-${escapeHTML(goal.id)}">Retirar da meta ${escapeHTML(goal.name)}</label><input id="savingsWithdraw-${escapeHTML(goal.id)}" name="amount" type="number" min="0.01" max="${saved.toFixed(2)}" step="0.01" inputmode="decimal" placeholder="Valor para retirar" aria-label="Valor para retirar da meta ${escapeHTML(goal.name)}"><button class="household-bucket-toggle" type="button" data-savings-goal-withdraw="${escapeHTML(goal.id)}">Retirar</button></form></article>`;}).join(''));
  }
  async function saveSavingsGoalDeposit(form){if(!form)return;const goal=(userSettings.savingsGoals||[]).find(item=>item.id===form.dataset.savingsGoalForm),input=form.elements.namedItem('amount'),amount=Number(input?.value);if(!goal||!Number.isFinite(amount)||amount<=0){showToast('Informe um depósito maior que zero.');return;}const now=nowISO();goal.savedAmount=Math.round((goal.savedAmount+amount)*100)/100;goal.updatedAt=now;saveUserSettings(false);renderHouseholdBuckets();if(session?.user?.id&&CLOUD_READY){const ok=await syncCloudAndWait();showToast(ok?`${financeMoney(amount)} adicionados à meta “${goal.name}”. Total: ${financeMoney(goal.savedAmount)}.`:`Depósito salvo neste aparelho; sincronização pendente. Total: ${financeMoney(goal.savedAmount)}.`);}else showToast(`${financeMoney(amount)} adicionados à meta “${goal.name}”. Total: ${financeMoney(goal.savedAmount)}.`);}
  async function withdrawSavingsGoal(form){if(!form)return;const goal=(userSettings.savingsGoals||[]).find(item=>item.id===form.dataset.savingsGoalWithdrawForm),input=form.elements.namedItem('amount'),amount=Math.round(Number(input?.value)*100)/100,current=Math.round((Number(goal?.savedAmount)||0)*100)/100;if(!goal||!Number.isFinite(amount)||amount<=0){showToast('Informe um valor de retirada maior que zero.');return;}if(amount>current){showToast(`A retirada não pode passar do saldo guardado (${financeMoney(current)}).`);return;}goal.savedAmount=Math.round((current-amount)*100)/100;goal.updatedAt=nowISO();saveUserSettings(false);renderHouseholdBuckets();if(session?.user?.id&&CLOUD_READY){const ok=await syncCloudAndWait();showToast(ok?`${financeMoney(amount)} retirados da meta “${goal.name}”. Saldo: ${financeMoney(goal.savedAmount)}.`:`Retirada salva neste aparelho; sincronização pendente. Saldo: ${financeMoney(goal.savedAmount)}.`);}else showToast(`${financeMoney(amount)} retirados da meta “${goal.name}”. Saldo: ${financeMoney(goal.savedAmount)}.`);}
  function openHouseholdBillEditor(billId='') {
    const form=$('householdBillForm'),dialog=$('householdBillDialog'),bill=userSettings.householdBills.find(item=>item.id===String(billId));if(!form||!dialog)return;if(billId&&!bill){showToast('Esta conta não está mais configurada.');return;}form.reset();$('householdBillEditId').value=bill?.id||'';$('householdBillDialogTitle').textContent=bill?'Editar conta fixa':'Nova conta fixa';$('householdBillTitle').value=bill?.title||'';$('householdBillDay').value=bill?.day??'';$('householdBillAmount').value=bill?.amount??'';showAppDialog(dialog);$('householdBillTitle').focus();
  }
  async function saveHouseholdBill(form) {
    const id=String($('householdBillEditId').value||''),title=String($('householdBillTitle').value||'').trim(),day=Number($('householdBillDay').value),amountRaw=Number($('householdBillAmount').value),amount=Math.round(amountRaw*100)/100,existing=userSettings.householdBills.find(item=>item.id===id);
    if(!title||title.length>100){showToast('Informe um nome de até 100 caracteres.');return;}if(!Number.isInteger(day)||day<1||day>31){showToast('O vencimento deve ser um dia entre 1 e 31.');return;}if(!Number.isFinite(amountRaw)||amount<=0||amount>1000000000){showToast('Informe um valor maior que zero, até R$ 1 bilhão.');return;}if(id&&!existing){showToast('A conta foi removida; atualize a tela antes de salvar.');return;}
    const bill=existing?{...existing,title,day,amount}:{id:makeId().toLowerCase(),title,day,amount},rows=existing?userSettings.householdBills.map(item=>item.id===id?bill:item):[...userSettings.householdBills,bill];userSettings.householdBills=normalizeHouseholdBills(rows);saveUserSettings(false,true);$('householdBillDialog').close();renderFinancePage();
    const ok=session?.user?.id&&CLOUD_READY?await syncCloudAndWait():true;showToast(ok?(existing?'Conta fixa atualizada.':'Conta fixa criada.'):'Salva neste aparelho; sincronização pendente.');
  }
  async function deleteHouseholdBill(billId) {
    const id=String(billId||''),bill=userSettings.householdBills.find(item=>item.id===id);if(!bill)return;if(currentHouseholdBillStates()[id]?.paid){showToast('Não dá para excluir uma conta marcada como paga neste mês. Desmarque o pagamento primeiro; os históricos anteriores serão mantidos.');return;}if(!window.confirm(`Excluir “${bill.title}” da lista de contas fixas? O saldo e o histórico mensal não serão alterados.`))return;userSettings.householdBills=userSettings.householdBills.filter(item=>item.id!==id);saveUserSettings(false,true);renderFinancePage();const ok=session?.user?.id&&CLOUD_READY?await syncCloudAndWait():true;showToast(ok?'Conta fixa excluída; saldo e histórico preservados.':'Excluída neste aparelho; sincronização pendente.');
  }
  function openHouseholdPaymentDialog(billId) {
    const bill=userSettings.householdBills.find(item=>item.id===String(billId)),dialog=$('householdPaymentDialog');if(!bill||!dialog)return;
    const cashbox=Math.max(0,Number(financeState.cashboxAmount)||0),deduct=Math.min(cashbox,bill.amount),button=$('householdPaymentDeductBtn');
    dialog.dataset.billId=bill.id;$('householdPaymentPrompt').textContent=`Posso tirar ${financeMoney(bill.amount)} da Caixinha? Há ${financeMoney(cashbox)} guardados; se o saldo for menor, desconto apenas o valor disponível. Se esta conta foi paga com outro dinheiro, escolha “Paga sem descontar”.`;
    button.disabled=deduct<=0;button.textContent=deduct<=0?'Sem saldo para descontar':deduct<bill.amount?`Descontar ${financeMoney(deduct)} disponível`:`Sim, descontar ${financeMoney(deduct)}`;
    showAppDialog(dialog);
  }
  async function completeHouseholdBillPayment(deductCashbox) {
    const dialog=$('householdPaymentDialog'),bill=userSettings.householdBills.find(item=>item.id===dialog.dataset.billId);if(!bill){if(dialog.open)dialog.close();return;}
    const prior=currentHouseholdBillStates()[bill.id];if(prior?.paid){dialog.close();return;}
    const cashbox=Math.max(0,Number(financeState.cashboxAmount)||0),deductedAmount=deductCashbox?Math.min(cashbox,bill.amount):0,now=nowISO();
    if(deductedAmount)setHouseholdCashboxAmount(cashbox-deductedAmount);
    saveHouseholdBillState(bill.id,{paid:true,deductedAmount,paidAt:now});dialog.close();delete dialog.dataset.billId;renderFinancePage();
    if(deductedAmount&&session?.user?.id&&CLOUD_READY){try{await syncFinanceCashboxState();showToast(`${bill.title} paga; ${financeMoney(deductedAmount)} descontados da Caixinha.`);}catch{showToast('Pagamento salvo; sincronização da Caixinha pendente.');}}
    else showToast(deductedAmount?`${bill.title} paga; ${financeMoney(deductedAmount)} descontados da Caixinha.`:`${bill.title} marcada como paga; saldo da Caixinha mantido.`);
  }
  async function toggleHouseholdBillPaid(billId) {
    const bill=userSettings.householdBills.find(item=>item.id===String(billId));if(!bill)return;
    const prior=currentHouseholdBillStates()[bill.id];
    if(!prior?.paid){openHouseholdPaymentDialog(bill.id);return;}
    const restore=Math.max(0,Number(prior.deductedAmount)||0),question=restore?`Marcar “${bill.title}” como não paga e devolver ${financeMoney(restore)} à Caixinha?`:`Marcar “${bill.title}” como não paga?`;
    if(!window.confirm(question))return;
    if(restore){const current=Math.max(0,Number(financeState.cashboxAmount)||0);setHouseholdCashboxAmount(current+restore);}
    saveHouseholdBillState(bill.id,{paid:false,deductedAmount:0,paidAt:''});renderFinancePage();
    if(restore&&session?.user?.id&&CLOUD_READY){try{await syncFinanceCashboxState();showToast(`${bill.title} reaberta; ${financeMoney(restore)} devolvidos à Caixinha.`);}catch{showToast('Conta reaberta; sincronização da Caixinha pendente.');}}
    else showToast(`${bill.title} marcada como não paga.`);
  }
  function renderFinanceBudget() {
    const balance=$('financeAccountBalance'),balanceUpdated=$('financeBalanceUpdated'),cashboxInput=$('financeCashboxInput'),cashboxValue=$('financeCashboxValue'),daily=$('financeDailyAllowance'),nextLabel=$('financeNextIncomeLabel');
    if(!balance||!balanceUpdated||!cashboxInput||!cashboxValue||!daily||!nextLabel)return;
    balance.textContent=financeState.accountBalance===null?'Aguardando saldo':financeMoney(financeState.accountBalance);
    const updated=financeState.balanceUpdatedAt?new Date(financeState.balanceUpdatedAt):null,updatedValid=updated&&!Number.isNaN(updated.getTime()),stale=updatedValid&&Date.now()-updated.getTime()>2*60*60*1000;
    balanceUpdated.textContent=updatedValid?`${stale?'Último saldo conhecido':'Consulta'} · ${updated.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}`:'O Radar ainda não recebeu saldo.';
    if(document.activeElement!==cashboxInput)cashboxInput.value='';
    cashboxValue.textContent=financeState.cashboxAmount===null?'Total guardado: ainda não informado':`Total guardado: ${financeMoney(financeState.cashboxAmount)}`;
    const endDate=dateAtNoon(getDailyAllowanceEndDate()),todayDate=dateAtNoon(todayKey());
    if(!endDate||!todayDate){daily.textContent='—';nextLabel.textContent='Data-base do cálculo indisponível.';return;}
    const rawDays=Math.max(0,Math.round((endDate-todayDate)/86400000)),days=Math.max(1,rawDays),endLabel=endDate.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'});
    nextLabel.textContent=`Dividido até ${endLabel} · ${days} ${days===1?'dia':'dias'}${rawDays===0?' (hoje; considera 1 dia)':''}`;
    daily.textContent=financeState.accountBalance===null?'—':financeMoney(financeState.accountBalance/days);
  }
  async function saveFinanceCashbox() {
    const input=$('financeCashboxInput'),raw=input.value.trim();if(raw===''){showToast('Digite quanto quer adicionar à Caixinha.');return;}
    const deposit=Number(raw);if(!Number.isFinite(deposit)||deposit<=0){showToast('Informe um valor maior que zero para adicionar.');return;}
    const current=Math.max(0,Number(financeState.cashboxAmount)||0),total=Math.round((current+deposit)*100)/100,now=nowISO();
    financeState=normalizeFinanceState({...financeState,cashboxAmount:total,cashboxUpdatedAt:now,updatedAt:now});localStorage.setItem(FINANCE_STATE_KEY,JSON.stringify(financeState));input.value='';renderFinanceBudget();renderHouseholdBuckets();
    if(session?.user?.id&&CLOUD_READY){try{await syncFinanceCashboxState();showToast(`${financeMoney(deposit)} adicionados. Total da Caixinha: ${financeMoney(total)}.`);}catch{showToast(`Depósito salvo neste aparelho; sincronização pendente. Total: ${financeMoney(total)}.`);}}
    else showToast(`${financeMoney(deposit)} adicionados. Total da Caixinha: ${financeMoney(total)}.`);
  }
  async function withdrawFinanceCashbox() {
    const input=$('financeCashboxWithdrawInput'),raw=input.value.trim();if(raw===''){showToast('Digite quanto quer retirar da Caixinha.');return;}
    const amount=Math.round(Number(raw)*100)/100,current=Math.round(Math.max(0,Number(financeState.cashboxAmount)||0)*100)/100;
    if(!Number.isFinite(amount)||amount<=0){showToast('Informe um valor maior que zero para retirar.');return;}
    if(amount>current){showToast(`A retirada não pode passar do saldo da Caixinha (${financeMoney(current)}).`);return;}
    const total=Math.round((current-amount)*100)/100;setHouseholdCashboxAmount(total);input.value='';renderFinanceBudget();renderHouseholdBuckets();
    if(session?.user?.id&&CLOUD_READY){try{await syncFinanceCashboxState();showToast(`${financeMoney(amount)} retirados da Caixinha. Saldo: ${financeMoney(total)}.`);}catch{showToast(`Retirada salva neste aparelho; sincronização pendente. Saldo: ${financeMoney(total)}.`);}}
    else showToast(`${financeMoney(amount)} retirados da Caixinha. Saldo: ${financeMoney(total)}.`);
  }
  function financeDateForOccurrence(anchorDate,occurrenceNumber) {
    const anchor=dateAtNoon(anchorDate);if(!anchor)return anchorDate;
    return recurrenceDateInMonth(anchor.getFullYear()*12+anchor.getMonth()+Math.max(0,Number(occurrenceNumber||1)-1),anchor.getDate());
  }
  function financeHorizonEnd(month=financeMonth) {
    const baseMonth=month>todayKey().slice(0,7)?month:todayKey().slice(0,7),[year,monthNumber]=baseMonth.split('-').map(Number);
    return recurrenceDateInMonth(year*12+monthNumber-1+11,31);
  }
  function ensureFinanceHorizon() {
    const groups=new Map(),horizonEnd=financeHorizonEnd();let changed=false;
    for(const entry of finances){if(!entry.seriesId||entry.recurrence?.frequency!=='monthly')continue;if(!groups.has(entry.seriesId))groups.set(entry.seriesId,[]);groups.get(entry.seriesId).push(entry);}
    for(const [seriesId,entries] of groups){
      const rule=entries.find(entry=>entry.recurrence)?.recurrence;if(!rule||entries.some(entry=>entry.recurrence?.seriesStopped))continue;
      const source=entries.find(entry=>entry.occurrenceNumber===1)||entries.slice().sort((a,b)=>(a.occurrenceNumber||0)-(b.occurrenceNumber||0))[0];
      const installmentCount=Number(source.installmentCount||rule.installmentCount)||null,lastNumber=Math.max(0,...entries.map(entry=>Number(entry.occurrenceNumber)||0));
      for(let number=lastNumber+1;number<=240;number++){
        if(installmentCount&&number>installmentCount)break;
        const date=financeDateForOccurrence(rule.anchorDate,number);if(!installmentCount&&date>horizonEnd)break;
        const now=nowISO(),recurrence={frequency:'monthly',anchorDate:rule.anchorDate,installmentCount,seriesStopped:false,seriesId};
        finances.push({id:`${seriesId}:${number}`,title:source.title,kind:source.kind,tagId:source.kind==='income'?FINANCE_ENTRY_TAG_ID:FINANCE_EXIT_TAG_ID,amount:source.amount,date,status:'planned',recurrence,seriesId,occurrenceNumber:number,installmentCount,createdAt:now,updatedAt:now,deletedAt:null});changed=true;
      }
    }
    if(changed){localStorage.setItem(FINANCE_KEY,JSON.stringify(finances));createAutomaticBackup(false);scheduleSync();}
    return changed;
  }
  function collectUpcomingFinanceIncome() {
    const today=todayKey(),currentMonth=today.slice(0,7),candidates=finances.filter(entry=>!entry.deletedAt&&entry.kind==='income'&&entry.status==='planned'&&entry.date.slice(0,7)===currentMonth).sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title,'pt-BR'));
    const ids=new Set(),items=[];
    for(const entry of candidates){ids.add(String(entry.id));items.push(entry);}
    return {items,ids};
  }
  function financeMonthSummaryData(month) {
    const entries=finances.filter(entry=>!entry.deletedAt&&entry.date.slice(0,7)===month).sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title,'pt-BR'));
    const today=todayKey(),planned=entries.filter(entry=>entry.kind==='income'&&entry.status==='planned'&&entry.date>=today),income=entries.filter(entry=>entry.kind==='income'),expense=entries.filter(entry=>entry.kind==='expense');
    const sum=items=>Math.round(items.reduce((total,entry)=>total+Math.round(Number(entry.amount||0)*100),0))/100;
    return {entries,planned,income,expense,plannedTotal:sum(planned),incomeTotal:sum(income),realizedIncome:sum(income.filter(entry=>entry.status==='realized')),expenseTotal:sum(expense),realizedExpense:sum(expense.filter(entry=>entry.status==='realized'))};
  }
  function renderFinancePage() {
    const monthLabel=$('financeMonthLabel'),summary=$('financeSummary'),list=$('financeEntriesList'),upcomingList=$('financeUpcomingList');if(!monthLabel||!summary||!list||!upcomingList)return;
    ensureFinanceHorizon();renderFinanceBudget();renderHouseholdBuckets();renderPlannerUpcomingIncome();
    const monthDate=dateAtNoon(`${financeMonth}-01`)||new Date(),rawMonth=monthDate.toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
    monthLabel.textContent=rawMonth.charAt(0).toLocaleUpperCase('pt-BR')+rawMonth.slice(1);
    const monthData=financeMonthSummaryData(financeMonth),entries=monthData.entries;
    const upcoming=collectUpcomingFinanceIncome(),monthListEntries=entries.filter(entry=>!upcoming.ids.has(String(entry.id)));
    upcomingList.innerHTML=upcoming.items.length?upcoming.items.map(entry=>{
      const date=dateAtNoon(entry.date),dateLabel=date?date.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}):entry.date;
      const id=escapeHTML(entry.id);return `<div class="finance-upcoming-row-wrap"><button class="finance-upcoming-row" type="button" data-finance-open="${id}" aria-label="Ver detalhes de ${escapeHTML(entry.title)}"><time class="finance-upcoming-date" datetime="${escapeHTML(entry.date)}">${escapeHTML(dateLabel)}</time><strong class="finance-upcoming-title">${escapeHTML(entry.title)}</strong><span class="finance-upcoming-amount">+ ${escapeHTML(financeMoney(entry.amount))}</span></button><button class="finance-icon-button finance-receive-btn" type="button" data-finance-toggle-status="${id}" aria-label="Marcar ${escapeHTML(entry.title)} como recebido" title="Marcar como recebido">✓</button></div>`;
    }).join(''):'<p class="finance-upcoming-empty">Nenhum recebimento previsto para este mês.</p>';
    summary.innerHTML=`<button type="button" class="finance-summary-card balance" data-finance-summary-open="planned" aria-label="Abrir detalhes das entradas previstas futuras em ${escapeHTML(monthLabel.textContent)}"><span>PREVISTO</span><strong>${financeMoney(monthData.plannedTotal)}</strong></button><button type="button" class="finance-summary-card income" data-finance-summary-open="income" aria-label="Abrir detalhes das entradas em ${escapeHTML(monthLabel.textContent)}"><span>ENTRADAS</span><strong>${financeMoney(monthData.incomeTotal)}</strong><small>Recebido: ${financeMoney(monthData.realizedIncome)}</small></button><button type="button" class="finance-summary-card expense" data-finance-summary-open="expense" aria-label="Abrir detalhes das saídas em ${escapeHTML(monthLabel.textContent)}"><span>SAÍDAS</span><strong>${financeMoney(monthData.expenseTotal)}</strong><small>Pago: ${financeMoney(monthData.realizedExpense)}</small></button>`;
    const visibleEntries=monthListEntries.filter(entry=>entry.status==='planned'||(entry.kind==='income'&&entry.status==='realized'));
    list.innerHTML=visibleEntries.length?visibleEntries.map(entry=>{
      const id=escapeHTML(entry.id),date=dateAtNoon(entry.date),dateLabel=date?date.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}):'',amountLabel=`${entry.kind==='income'?'+':'−'} ${financeMoney(entry.amount)}`;
      const occurrenceLabel=entry.installmentCount?`Parcela ${entry.occurrenceNumber}/${entry.installmentCount}`:entry.recurrence?'Mensal':'';
      const flowTag=tags.find(tag=>tag.id===entry.tagId&&!tag.deletedAt),flowLabel=flowTag?.name||(entry.kind==='income'?'ENTRADA':'SAÍDA');
      return `<article class="finance-entry ${entry.kind} ${entry.status}" data-finance-id="${id}"><div class="finance-entry-date">${escapeHTML(dateLabel)}</div><div class="finance-entry-main"><button class="finance-entry-open" type="button" data-finance-open="${id}" aria-label="Ver detalhes de ${escapeHTML(entry.title)}">${escapeHTML(entry.title)} <span aria-hidden="true">›</span></button><span><b class="finance-flow-tag ${entry.kind}">${escapeHTML(flowLabel)}</b>${occurrenceLabel?` · ${escapeHTML(occurrenceLabel)}`:''}</span></div><div class="finance-entry-actions"><strong class="finance-amount ${entry.kind}">${escapeHTML(amountLabel)}</strong>${entry.kind==='income'&&entry.status==='planned'?`<button class="finance-icon-button finance-receive-btn" type="button" data-finance-toggle-status="${id}" aria-label="Marcar ${escapeHTML(entry.title)} como recebido" title="Marcar como recebido">✓</button>`:`<button class="finance-status-pill ${entry.status}" type="button" data-finance-toggle-status="${id}" aria-label="${entry.status==='planned'?'Marcar como realizado':'Voltar para previsto'}">${entry.status==='planned'?'PREVISTO':'REALIZADO'}</button>`}<button class="finance-icon-button" type="button" data-finance-edit="${id}" aria-label="Editar ${escapeHTML(entry.title)}" title="Editar">✎</button><button class="finance-icon-button danger" type="button" data-finance-delete="${id}" aria-label="Excluir ${escapeHTML(entry.title)}" title="Excluir">×</button></div></article>`;
    }).join(''):'<p class="empty finance-empty">Nenhuma movimentação prevista neste mês.</p>';
    if($('financeSummaryDialog')?.open)renderFinanceSummaryDialog(financeSummaryDialogMonth);
  }
  function renderFinanceSummaryDialog(month) {
    const planned=$('financeSummaryPlanned'),incomeBox=$('financeSummaryIncome'),expenseBox=$('financeSummaryExpense');if(!planned||!incomeBox||!expenseBox)return;
    const monthData=financeMonthSummaryData(month);
    const title=$('financeSummaryDialogTitle'),monthDate=dateAtNoon(`${month}-01`)||new Date(),heading={planned:'Previsto',income:'Entradas',expense:'Saídas'}[$('financeSummaryDialog')?.dataset.kind]||'Resumo';if(title)title.textContent=`${heading} · ${monthDate.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}`;const renderEntry=item=>{const date=dateAtNoon(item.date),dateLabel=date?date.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}):item.date,amountLabel=`${item.kind==='income'?'+':'−'} ${financeMoney(item.amount)}`,status=item.status==='planned'?'PREVISTO':'REALIZADO',id=escapeHTML(item.id),toggle=item.kind==='income'?`<button type="button" class="finance-icon-button finance-receive-btn" data-finance-toggle-status="${id}" aria-label="${item.status==='planned'?'Marcar':'Desmarcar'} ${escapeHTML(item.title)} como recebido" title="${item.status==='planned'?'Marcar como recebido':'Voltar para previsto'}">${item.status==='planned'?'✓':'↶'}</button>`:`<button type="button" class="finance-status-pill ${item.status}" data-finance-toggle-status="${id}">${status}</button>`;return `<article class="finance-bank-row ${item.kind}"><button type="button" class="finance-bank-open" data-finance-open="${id}" aria-label="Abrir lançamento ${escapeHTML(item.title)}"><strong>${escapeHTML(item.title)}</strong><span class="finance-bank-amount">${escapeHTML(amountLabel)}</span><time>${escapeHTML(dateLabel)} · ${status}</time></button>${toggle}</article>`;};
    const plannedItems=monthData.entries.filter(item=>item.kind==='income'&&item.status==='planned'),incomeItems=monthData.income,expenseItems=monthData.expense;
    planned.innerHTML=plannedItems.length?plannedItems.map(renderEntry).join(''):'<p class="finance-detail-empty">Nenhuma entrada prevista neste mês.</p>';
    incomeBox.innerHTML=incomeItems.length?incomeItems.map(renderEntry).join(''):'<p class="finance-detail-empty">Nenhuma entrada fixa ou manual neste mês.</p>';
    const expenseGroups=new Map();for(const item of expenseItems){if(!expenseGroups.has(item.date))expenseGroups.set(item.date,[]);expenseGroups.get(item.date).push(renderEntry(item));}
    expenseBox.innerHTML=expenseGroups.size?[...expenseGroups].sort((a,b)=>b[0].localeCompare(a[0])).map(([day,rows])=>{const date=dateAtNoon(day),label=date?date.toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long'}):day;return `<details class="finance-expense-day" open><summary>${escapeHTML(label)} <span>(${rows.length})</span></summary><div class="finance-expense-day-rows">${rows.join('')}</div></details>`;}).join(''):'<p class="finance-detail-empty">Nenhuma saída fixa ou manual neste mês.</p>';
  }
  async function renameBankTransaction(transactionKey) {
    const item=bankTransactions.find(row=>row.transactionKey===String(transactionKey));if(!item||item.direction!=='expense')return;
    const next=window.prompt('Nome para exibir nesta saída:',item.displayName||item.description||'');if(next===null)return;
    const name=next.trim().slice(0,180);if(!name){showToast('O nome não pode ficar vazio.');return;}
    const oldName=item.displayName||'',oldUpdatedAt=item.updatedAt||'';item.displayName=name;item.updatedAt=nowISO();localStorage.setItem(BANK_TRANSACTIONS_KEY,JSON.stringify(bankTransactions));createAutomaticBackup(false);renderFinanceSummaryDialog(financeSummaryDialogMonth);
    if(!session?.user?.id){showToast('Nome salvo neste aparelho. Entre na conta para sincronizar.');return;}
    try{const rows=await cloudRequest(`nmm_bank_transactions?owner_id=eq.${encodeURIComponent(session.user.id)}&transaction_key=eq.${encodeURIComponent(item.transactionKey)}`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({display_name:name,updated_at:nowISO()})});if(!Array.isArray(rows)||!rows.length)throw new Error('A atualização não foi confirmada no servidor.');showToast('Nome salvo e sincronizado com seus outros aparelhos.');}
    catch{item.displayName=oldName;item.updatedAt=oldUpdatedAt;localStorage.setItem(BANK_TRANSACTIONS_KEY,JSON.stringify(bankTransactions));createAutomaticBackup(false);renderFinanceSummaryDialog(financeSummaryDialogMonth);showToast('Não consegui sincronizar o nome; a versão anterior foi mantida.',3600);}
  }
  function openFinanceSummaryDialog(kind='planned',month=financeMonth) {
    const safeKind=['planned','income','expense'].includes(kind)?kind:'planned';financeSummaryDialogMonth=/^\\d{4}-\\d{2}$/.test(String(month))?String(month):financeMonth;
    const dialog=$('financeSummaryDialog'),monthLabel=(dateAtNoon(`${financeSummaryDialogMonth}-01`)||new Date()).toLocaleDateString('pt-BR',{month:'long',year:'numeric'}),heading={planned:'Previsto',income:'Entradas',expense:'Saídas'}[safeKind];dialog.dataset.kind=safeKind;$('financeSummaryDialogTitle').textContent=`${heading} · ${monthLabel}`;
    renderFinanceSummaryDialog(financeSummaryDialogMonth);showAppDialog(dialog);
  }
  function shiftFinanceSummaryMonth(amount){const date=dateAtNoon(`${financeSummaryDialogMonth}-01`)||dateAtNoon(todayKey());date.setMonth(date.getMonth()+Number(amount||0));financeSummaryDialogMonth=dateKey(date).slice(0,7);renderFinanceSummaryDialog(financeSummaryDialogMonth);}
  function shiftFinanceMonth(amount) {
    const date=dateAtNoon(`${financeMonth}-01`)||dateAtNoon(todayKey());date.setMonth(date.getMonth()+Number(amount||0));financeMonth=dateKey(date).slice(0,7);localStorage.setItem(FINANCE_MONTH_KEY,financeMonth);renderFinancePage();
  }
  function updateFinanceRecurrenceUI() { $('financeInstallmentWrap').hidden=$('financeRecurrence').value!=='monthly'; }
  function openFinanceDialog(entryId='') {
    const entry=entryId?finances.find(item=>item.id===String(entryId)&&!item.deletedAt):null,series=Boolean(entry?.seriesId&&entry?.recurrence?.frequency==='monthly');
    financeDialogDirty=false;$('financeForm').reset();$('financeId').value=entry?.id||'';$('financeDialogTitle').textContent=entry?'Detalhes do lançamento':'Novo lançamento';$('financeSaveBtn').textContent=entry?'Salvar alterações':'Criar lançamento';
    $('financeTitle').value=entry?.title||'';$('financeDirection').value=entry?.kind||'expense';$('financeAmount').value=entry?String(entry.amount):'';$('financeDate').value=entry?.date||todayKey();$('financeStatus').value=entry?.status||'planned';
    $('financeRecurrence').value=entry?.recurrence?'monthly':'once';$('financeInstallmentCount').value=entry?.installmentCount?String(entry.installmentCount):'';
    $('financeRecurrence').disabled=series;$('financeInstallmentCount').disabled=series;updateFinanceRecurrenceUI();
    void renderDriveAttachments('finance',entry?.id||'');$('financeSeriesInfo').hidden=!series;$('financeSeriesInfo').textContent=series?(entry.installmentCount?`Parcela ${entry.occurrenceNumber}/${entry.installmentCount}.`:'Movimentação mensal contínua.') : '';
    $('financeApplyFutureWrap').hidden=!series;$('financeApplyFuture').checked=true;$('financeStopSeriesBtn').hidden=!series||Boolean(entry.recurrence?.seriesStopped);$('financeDeleteBtn').hidden=!entry;
    showAppDialog($('financeDialog'));
  }
  function makeFinanceOccurrence({title,kind,amount,date,status,seriesId,occurrenceNumber,installmentCount,anchorDate}) {
    const now=nowISO(),recurrence={frequency:'monthly',anchorDate,installmentCount:installmentCount||null,seriesStopped:false,seriesId};
    return {id:occurrenceNumber===1?seriesId:`${seriesId}:${occurrenceNumber}`,title,kind,tagId:kind==='income'?FINANCE_ENTRY_TAG_ID:FINANCE_EXIT_TAG_ID,amount,date,status,recurrence,seriesId,occurrenceNumber,installmentCount:installmentCount||null,createdAt:now,updatedAt:now,deletedAt:null};
  }
  function saveFinanceFromForm(event) {
    event?.preventDefault?.();
    const id=$('financeId').value,existing=id?finances.find(item=>item.id===id&&!item.deletedAt):null,title=$('financeTitle').value.trim(),kind=$('financeDirection').value,amount=Math.round(Number($('financeAmount').value)*100)/100,date=$('financeDate').value,status=$('financeStatus').value,repeat=$('financeRecurrence').value;
    const rawCount=$('financeInstallmentCount').value.trim(),installmentCount=rawCount?Number(rawCount):null;
    if(!title||!['income','expense'].includes(kind)||!Number.isFinite(amount)||amount<=0||!isDateKey(date)){showToast('Confira a descrição, o valor e a data.');return false;}
    const editingSeries=Boolean(existing?.seriesId&&existing?.recurrence?.frequency==='monthly');
    if(repeat==='monthly'&&!editingSeries&&rawCount&&(!Number.isInteger(installmentCount)||installmentCount<2||installmentCount>240)){showToast('Informe de 2 a 240 parcelas ou deixe vazio para repetir mensalmente.');return false;}
    const now=nowISO();let savedFinanceId=existing?.id||'';
    if(existing){
      const recurring=Boolean(existing.seriesId&&existing.recurrence?.frequency==='monthly');
      existing.title=title;existing.kind=kind;existing.amount=amount;existing.date=date;existing.status=status;existing.updatedAt=now;
      if(recurring){
        if($('financeApplyFuture').checked)for(const future of finances.filter(item=>item.seriesId===existing.seriesId&&item.occurrenceNumber>existing.occurrenceNumber&&!item.deletedAt&&item.status==='planned')){future.title=title;future.kind=kind;future.amount=amount;future.updatedAt=now;}
      }else if(repeat==='monthly'){
        const seriesId=makeId();existing.seriesId=seriesId;existing.occurrenceNumber=1;existing.installmentCount=installmentCount||null;existing.recurrence={frequency:'monthly',anchorDate:date,installmentCount:installmentCount||null,seriesStopped:false,seriesId};
      }else{existing.seriesId='';existing.occurrenceNumber=null;existing.installmentCount=null;existing.recurrence=null;}
    }else if(repeat==='monthly'){
      const seriesId=makeId();savedFinanceId=seriesId;finances.push(makeFinanceOccurrence({title,kind,amount,date,status,seriesId,occurrenceNumber:1,installmentCount,anchorDate:date}));
    }else {savedFinanceId=makeId();finances.push({id:savedFinanceId,title,kind,amount,date,status,recurrence:null,seriesId:'',occurrenceNumber:null,installmentCount:null,createdAt:now,updatedAt:now,deletedAt:null});}
    $('financeId').value=savedFinanceId;void renderDriveAttachments('finance',savedFinanceId);financeDialogDirty=false;$('financeDialog').close();saveFinanceEntries();showToast(existing?'Movimentação atualizada.':'Movimentação adicionada.');return true;
  }
  function toggleFinanceStatus(entryId) {
    const entry=finances.find(item=>item.id===String(entryId)&&!item.deletedAt);if(!entry)return;const realizing=entry.status==='planned',question=entry.kind==='income'?(realizing?`Marcar “${entry.title}” (${financeMoney(entry.amount)}) como recebido?`:`Desmarcar “${entry.title}” (${financeMoney(entry.amount)}) como recebido e voltar para previsto?`):(realizing?`Marcar “${entry.title}” (${financeMoney(entry.amount)}) como pago?`:`Voltar “${entry.title}” (${financeMoney(entry.amount)}) para previsto?`);if(!window.confirm(question))return;
    entry.status=realizing?'realized':'planned';entry.updatedAt=nowISO();saveFinanceEntries();showToast(entry.status==='realized'?(entry.kind==='income'?'Entrada marcada como recebida.':'Saída marcada como paga.'):'Movimentação voltou para prevista.');
  }
  function deleteFinanceEntry(entryId) {
    const entry=finances.find(item=>item.id===String(entryId)&&!item.deletedAt);if(!entry)return;const question=entry.seriesId?`Excluir somente esta ocorrência de “${entry.title}”? As próximas permanecem; use “Encerrar recorrência” para interrompê-las.`:`Excluir “${entry.title}” do fluxo financeiro?`;if(!window.confirm(question))return;
    entry.deletedAt=nowISO();entry.updatedAt=entry.deletedAt;saveFinanceEntries();if($('financeDialog').open)$('financeDialog').close();showToast('Movimentação excluída.');
  }
  function stopFinanceSeries(entryId) {
    const entry=finances.find(item=>item.id===String(entryId)&&!item.deletedAt);if(!entry?.seriesId||!window.confirm('Encerrar esta recorrência e remover as próximas movimentações previstas? As já realizadas ficam no histórico.'))return;
    const now=nowISO();for(const item of finances.filter(row=>row.seriesId===entry.seriesId)){
      item.recurrence={...(item.recurrence||{}),seriesStopped:true};if(item.occurrenceNumber>=entry.occurrenceNumber&&item.status==='planned')item.deletedAt=now;item.updatedAt=now;
    }
    $('financeDialog').close();saveFinanceEntries();showToast('Recorrência encerrada; o histórico foi mantido.');
  }
  function handleFinanceClick(event) {
    const status=event.target.closest('[data-finance-toggle-status]');if(status){toggleFinanceStatus(status.dataset.financeToggleStatus);return;}
    const edit=event.target.closest('[data-finance-edit]');if(edit){openFinanceDialog(edit.dataset.financeEdit);return;}
    const remove=event.target.closest('[data-finance-delete]');if(remove){deleteFinanceEntry(remove.dataset.financeDelete);return;}
    const open=event.target.closest('[data-finance-open]');if(open){openFinanceDialog(open.dataset.financeOpen);return;}
  }
  function requestLogVaultAccess(logId,action) {
    if(action==='lock'){pendingLogLockId=String(logId);pendingLogUnlockId='';}else{pendingLogUnlockId=String(logId);pendingLogLockId='';}
    pendingPrivateMoveId='';setNotesMode('private');setPage('notes');
    showToast(privateVault?'Desbloqueie o cofre em Notas privadas; depois volto ao Log.':'Configure o cofre em Notas privadas para proteger os logs.');
  }
  function privateLogCipherId(logId) { return `tnm-log:${String(logId)}`; }
  function getDecryptedPrivateLog(logId) {
    const id=String(logId||''),cipherId=privateLogCipherId(id);
    return privateLogs.find(item=>String(item.cipherId||'')===cipherId)||privateLogs.find(item=>String(item.id||'')===id||String(item.id||'')===cipherId)||null;
  }
  async function completePendingLogLock() {
    const id=pendingLogLockId,log=logs.find(item=>item.id===id&&!item.deletedAt),key=privateCryptoKey;
    if(!id||!log||!key||!privateNotesUnlocked)return false;
    const now=nowISO(),cipherId=privateLogCipherId(id);
    try {
      const encrypted=await encryptPrivateValue(key,{kind:'log',logId:id,content:log.content,createdAt:log.createdAt});
      if(!privateNotesUnlocked||privateCryptoKey!==key)return false;
      const previous=privateCipherRows.find(item=>item.id===cipherId);
      const row={id:cipherId,iv:encrypted.iv,ciphertext:encrypted.ciphertext,createdAt:log.createdAt||previous?.createdAt||now,updatedAt:now,deletedAt:null};
      privateCipherRows=privateCipherRows.filter(item=>item.id!==cipherId).concat(row);
      privateLogs=privateLogs.filter(item=>item.id!==id).concat({id,content:log.content,createdAt:log.createdAt});
      log.content='';log.isLocked=true;log.updatedAt=now;unlockedLogIds.delete(id);pendingLogLockId='';
      persistPrivateVault(false);saveLogs(false);createAutomaticBackup(false);scheduleSync();renderLogs();setPage('log');showToast('Log trancado no cofre privado.');return true;
    } catch { pendingLogLockId='';setPrivateStatus('Não consegui criptografar o log; o registro original foi mantido.',true);showToast('Não consegui trancar o log. O texto foi mantido.');return false; }
  }
  async function unlockLog(logId) {
    const id=String(logId),log=logs.find(item=>item.id===id&&!item.deletedAt);
    if(!log?.isLocked)return;
    if(!privateNotesUnlocked||!privateCryptoKey){requestLogVaultAccess(id,'unlock');return;}
    try {
      let entry=getDecryptedPrivateLog(id);
      if(!entry){const cipherId=privateLogCipherId(id),row=privateCipherRows.find(item=>item.id===cipherId&&!item.deletedAt);if(!row)throw new Error('missing cipher');const data=await decryptPrivateValue(privateCryptoKey,row.iv,row.ciphertext),rowLogId=String(row.id).startsWith('tnm-log:')?String(row.id).slice(8):String(data?.logId||'');if(!data||data.kind&&data.kind!=='log'||rowLogId!==id)throw new Error('invalid log');entry={id,content:String(typeof data==='string'?data:data.content??data.text??''),createdAt:String(data.createdAt||row.createdAt),cipherId:String(row.id)};privateLogs=privateLogs.filter(item=>String(item.id)!==id&&String(item.cipherId)!==cipherId).concat(entry);}
      unlockedLogIds.add(id);renderLogs();
    } catch { showToast('Não consegui abrir este log. Confira a senha e a sincronização do cofre.'); }
  }
  function deleteLog(logId) {
    const id=String(logId),log=logs.find(item=>item.id===id&&!item.deletedAt);if(!log||!window.confirm('Excluir este registro do Log?'))return;
    const now=nowISO();log.deletedAt=now;log.updatedAt=now;unlockedLogIds.delete(id);privateLogs=privateLogs.filter(item=>item.id!==id);
    if(log.isLocked){const row=privateCipherRows.find(item=>item.id===privateLogCipherId(id));if(row){row.iv='';row.ciphertext='';row.deletedAt=now;row.updatedAt=now;}persistPrivateVault(false);}
    saveLogs();showToast('Registro excluído.');
  }
  function handleLogsClick(event) {
    const toggle=event.target.closest('[data-log-action="tag"]');
    if(toggle){const select=toggle.parentElement.querySelector('[data-log-tag-select]'),add=toggle.parentElement.querySelector('[data-log-action="add-tag"]');if(select){const open=select.hidden;select.hidden=!open;if(add)add.hidden=!open;if(open)select.focus();}return;}
    const button=event.target.closest('[data-log-action]');if(!button)return;
    const id=button.dataset.logId,action=button.dataset.logAction;
    if(action==='add-tag'){openTagManager(id);return;}
    if(action==='delete'){deleteLog(id);return;}
    if(action==='lock'){
      if(privateNotesUnlocked&&privateCryptoKey){pendingLogLockId=id;void completePendingLogLock();}
      else requestLogVaultAccess(id,'lock');
      return;
    }
    if(action==='unlock'){void unlockLog(id);return;}
    if(action==='hide'){unlockedLogIds.delete(id);invalidateGlobalSearchPrivateData();renderLogs();}
  }
  function handleLogTagChange(event) {
    const select=event.target.closest('[data-log-tag-select]');if(!select)return;
    const log=logs.find(item=>item.id===select.dataset.logTagSelect&&!item.deletedAt);if(!log)return;
    const tagId=select.value;if(tagId&&!tags.some(item=>item.id===tagId&&!item.deletedAt)){showToast('Essa tag não está disponível.');renderLogs();return;}
    log.tagId=tagId;log.updatedAt=nowISO();saveLogs();showToast(tagId?'Tag vinculada ao log.':'Tag removida do log.');
  }
  function setPrivateStatus(message,isError=false) {
    const node=$('privateStatus');if(!node)return;
    node.textContent=String(message||'');node.classList.toggle('error',isError);
  }
  async function createPrivateVault(event) {
    event.preventDefault();const password=$('privateSetupPassword').value;
    if(password.length<8){setPrivateStatus('Use uma senha com pelo menos 8 caracteres.',true);return;}
    try {
      const salt=crypto.getRandomValues(new Uint8Array(16)),key=await derivePrivateKey(password,salt),check=await encryptPrivateValue(key,'TNM private vault v1');
      privateVault={salt:bytesToBase64(salt),verifierIv:check.iv,verifierCiphertext:check.ciphertext,ownerId:'',updatedAt:nowISO()};
      privateCryptoKey=currentPage==='notes'&&privateNotesMode?key:null;privateNotesUnlocked=Boolean(privateCryptoKey);privateNotes=[];privateLogs=[];unlockedLogIds.clear();$('privateSetupPassword').value='';persistPrivateVault();setPrivateStatus(privateNotesUnlocked?'Cofre criado e desbloqueado neste aparelho.':'Cofre criado. Desbloqueie para acessar.');renderPrivateNotes();if(privateNotesUnlocked&&pendingPrivateMoveId)await completePendingPrivateMove();if(privateNotesUnlocked&&pendingLogLockId)await completePendingLogLock();
    } catch { setPrivateStatus('Não consegui criar o cofre com a criptografia deste aparelho.',true); }
  }
  async function loadDecryptedPrivateNotes(key=privateCryptoKey) {
    const result=[];
    for(const row of privateCipherRows.filter(item=>!item.deletedAt)){
      const data=await decryptPrivateValue(key,row.iv,row.ciphertext),value=data&&typeof data==='object'?data:typeof data==='string'?{content:data}:{};
      result.push({...value,id:row.id,createdAt:row.createdAt,updatedAt:row.updatedAt,deletedAt:null});
    }
    return result.sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));
  }
  function setDecryptedVaultItems(items) {
    const isLog=item=>item.kind==='log'||Boolean(item.logId)||String(item.id||'').startsWith('tnm-log:');
    privateNotes=items.filter(item=>!isLog(item)).map(item=>{const links=noteLinks(item);return {...item,links,link:links[0]||''};});
    privateLogs=items.filter(isLog).map(item=>{const cipherId=String(item.id||''),rowLogId=cipherId.startsWith('tnm-log:')?cipherId.slice(8):'',id=rowLogId||String(item.logId||'');return id?{id,content:String(typeof item.content==='string'?item.content:item.text||''),createdAt:String(item.createdAt||''),cipherId}:null;}).filter(Boolean);
    unlockedLogIds.clear();
  }
  async function unlockPrivateVault(event) {
    event.preventDefault();if(!privateVault)return;
    if(session?.user?.id&&privateVault.ownerId&&privateVault.ownerId!==session.user.id){setPrivateStatus('Este cofre está vinculado a outra conta. Entre na conta original.',true);return;}
    const password=$('privateUnlockPassword').value;$('privateUnlockPassword').value='';
    try {
      const key=await derivePrivateKey(password,base64ToBytes(privateVault.salt));
      const check=await decryptPrivateValue(key,privateVault.verifierIv,privateVault.verifierCiphertext);
      if(check!=='TNM private vault v1')throw new Error('wrong password');
      if(currentPage!=='notes'||!privateNotesMode){setPrivateStatus('Volte para Notas privadas para desbloquear.');return;}
      const decrypted=await loadDecryptedPrivateNotes(key);setDecryptedVaultItems(decrypted);privateCryptoKey=key;privateNotesUnlocked=true;setPrivateStatus('Cofre desbloqueado.');renderPrivateNotes();if(pendingPrivateMoveId)await completePendingPrivateMove();if(pendingLogLockId){const locked=await completePendingLogLock();if(!locked)pendingLogLockId='';}if(pendingLogUnlockId){const id=String(pendingLogUnlockId);pendingLogUnlockId='';if(getDecryptedPrivateLog(id))unlockedLogIds.add(id);else showToast('Não encontrei a cópia criptografada deste log.');setPage('log');renderLogs();}
    } catch { privateCryptoKey=null;privateNotes=[];privateLogs=[];unlockedLogIds.clear();privateNotesUnlocked=false;setPrivateStatus('Senha incorreta. Não há recuperação se ela for esquecida.',true);renderPrivateNotes(); }
  }
  async function lockPrivateNotes() {
    if(privateNoteDirty){const saved=await savePrivateNote({preventDefault(){}},false,true);if(!saved)return false;}
    privateCryptoKey=null;privateNotes=[];privateLogs=[];unlockedLogIds.clear();privateNotesUnlocked=false;privateNoteDirty=false;privateHiddenAt=0;invalidateGlobalSearchPrivateData();setPrivateStatus('Cofre bloqueado.');
    const form=$('privateNoteForm');if(form){form.reset();form.hidden=true;}
    if($('privateNoteId'))$('privateNoteId').value='';renderPrivateNotes();renderLogs();return true;
  }
  function requestPrivateMove(noteId) {
    const source=notes.find(item=>item.id===String(noteId)&&!item.deletedAt);if(!source)return;
    const dialog=$('noteDialog');
    if(dialog.open&&$('noteId').value===source.id){
      if(noteDialogDirty){if(!saveNote({preventDefault(){}},true))return;}
      else dialog.close();
    }
    pendingPrivateMoveId=source.id;setNotesMode('private');
    if(privateNotesUnlocked)void completePendingPrivateMove();
    else showToast(privateVault?'Desbloqueie o cofre para trancar esta nota.':'Configure o cofre para trancar esta nota.');
  }
  async function completePendingPrivateMove() {
    const source=notes.find(item=>item.id===pendingPrivateMoveId&&!item.deletedAt),key=privateCryptoKey;
    if(!source||!privateNotesUnlocked||!key)return false;
    if((userSettings.driveFilesByItem?.[`note:${source.id}`]||[]).length){setPrivateStatus('Esta nota possui anexos comuns no Drive. Remova os anexos do item antes de trancar e anexe novamente pelo cofre, para que sejam criptografados.',true);return false;}
    const oldRows=privateCipherRows,oldPrivateNotes=privateNotes,oldDeletedAt=source.deletedAt,oldUpdatedAt=source.updatedAt,now=nowISO();
    const links=noteLinks(source),data={title:source.title||'',content:source.content||'',link:links[0]||'',links,tagIds:Array.isArray(source.tagIds)?[...source.tagIds]:[],isPinned:Boolean(source.isPinned),sortOrder:Number(source.sortOrder)||0};
    try {
      const encrypted=await encryptPrivateValue(key,data);
      if(!privateNotesUnlocked||privateCryptoKey!==key)return false;
      const id=makeId(),row={id,iv:encrypted.iv,ciphertext:encrypted.ciphertext,createdAt:source.createdAt||now,updatedAt:now,deletedAt:null};
      privateCipherRows=oldRows.concat(row);privateNotes=oldPrivateNotes.concat({...data,id,createdAt:row.createdAt,updatedAt:now,deletedAt:null});
      persistPrivateVault(false);source.deletedAt=now;source.updatedAt=now;saveNotes(false);
      pendingPrivateMoveId='';scheduleSync();renderPrivateNotes();showToast('Nota trancada no cofre privado.');return true;
    } catch {
      privateCipherRows=oldRows;privateNotes=oldPrivateNotes;source.deletedAt=oldDeletedAt;source.updatedAt=oldUpdatedAt;
      try{persistPrivateVault(false);localStorage.setItem(NOTES_KEY,JSON.stringify(notes));}catch{}
      setPrivateStatus('Não consegui trancar a nota. Ela continua em Notas abertas.',true);renderNotes();renderPrivateNotes();return false;
    }
  }
  function openPrivateNoteEditor(noteId='') {
    if(!privateNotesUnlocked){showToast('Desbloqueie as Notas privadas primeiro.');return;}
    if(privateNoteDirty){void savePrivateNote({preventDefault(){}},false).then(saved=>{if(saved)openPrivateNoteEditor(noteId);});return;}
    const note=noteId?privateNotes.find(item=>item.id===String(noteId)&&!item.deletedAt):null;
    privateNoteDirty=false;$('privateNoteForm').reset();$('privateNoteId').value=note?.id||'';$('privateNoteTitle').value=note?.title||'';$('privateNoteContent').value=note?.content||'';renderLinkInputs('privateNoteLinksList',noteLinks(note));void renderDriveAttachments('private',note?.id||'');$('privateNoteForm').hidden=false;
  }
  async function savePrivateNote(event,close=true,allowEmpty=false) {
    event?.preventDefault?.();if(!privateNotesUnlocked||!privateCryptoKey)return false;
    const title=$('privateNoteTitle').value.trim(),content=$('privateNoteContent').value.trim(),linkResult=collectNoteLinks('privateNoteLinksList'),links=linkResult.links;
    if(linkResult.invalid){setPrivateStatus('Confira o endereço de cada link.',true);return false;}
    if(!title&&!content&&!links.length){if(allowEmpty&&!$('privateNoteId').value){privateNoteDirty=false;return true;}setPrivateStatus('Preencha o título, o conteúdo ou adicione um link.',true);return false;}
    try {
      const id=$('privateNoteId').value||makeId(),old=privateCipherRows.find(item=>item.id===id&&!item.deletedAt),oldNote=privateNotes.find(item=>item.id===id&&!item.deletedAt),now=nowISO();
      const data={title,content,link:links[0]||'',links,driveFiles:Array.isArray(oldNote?.driveFiles)?oldNote.driveFiles:[],tagIds:Array.isArray(oldNote?.tagIds)?oldNote.tagIds:[],isPinned:Boolean(oldNote?.isPinned),sortOrder:Number(oldNote?.sortOrder)||0},key=privateCryptoKey,encrypted=await encryptPrivateValue(key,data);
      if(!privateNotesUnlocked||privateCryptoKey!==key)return false;
      const row={id,iv:encrypted.iv,ciphertext:encrypted.ciphertext,createdAt:old?.createdAt||oldNote?.createdAt||now,updatedAt:now,deletedAt:null};
      privateCipherRows=privateCipherRows.filter(item=>item.id!==id).concat(row);privateNotes=privateNotes.filter(item=>item.id!==id).concat({...data,id,createdAt:row.createdAt,updatedAt:now,deletedAt:null});
      privateNoteDirty=false;$('privateNoteId').value=id;persistPrivateVault();
      if(close){$('privateNoteForm').reset();$('privateNoteForm').hidden=true;$('privateNoteId').value='';}
      setPrivateStatus('Nota privada criptografada e salva.');renderPrivateNotes();return true;
    } catch { setPrivateStatus('Falha ao criptografar. A nota não foi salva.',true);return false; }
  }
  async function duplicatePrivateNote(noteId) {
    const source=privateNotes.find(item=>item.id===String(noteId)&&!item.deletedAt);if(!source||!privateCryptoKey)return;
    try {
      const now=nowISO(),links=noteLinks(source),data={title:source.title?`${source.title.slice(0,132)} (cópia)`: '',content:source.content,link:links[0]||'',links,tagIds:Array.isArray(source.tagIds)?source.tagIds:[],isPinned:Boolean(source.isPinned),sortOrder:Number(source.sortOrder)||0},id=makeId(),key=privateCryptoKey,encrypted=await encryptPrivateValue(key,data);
      if(!privateNotesUnlocked||privateCryptoKey!==key)return;
      const row={id,iv:encrypted.iv,ciphertext:encrypted.ciphertext,createdAt:now,updatedAt:now,deletedAt:null};privateCipherRows.push(row);privateNotes.unshift({...data,id,createdAt:now,updatedAt:now,deletedAt:null});persistPrivateVault();renderPrivateNotes();showToast('Nota privada duplicada.');
    } catch { setPrivateStatus('Não consegui duplicar a nota privada.',true); }
  }
  function deletePrivateNote(noteId) {
    const note=privateNotes.find(item=>item.id===String(noteId)&&!item.deletedAt);if(!note||!window.confirm(`Excluir a nota privada “${note.title||'Nota sem título'}”?`))return;
    const row=privateCipherRows.find(item=>item.id===note.id);if(row){row.iv='';row.ciphertext='';row.deletedAt=nowISO();row.updatedAt=row.deletedAt;}
    privateNotes=privateNotes.filter(item=>item.id!==note.id);persistPrivateVault();renderPrivateNotes();showToast('Nota privada excluída.');
  }
  function handlePrivateNotesClick(event) {
    const edit=event.target.closest('[data-private-edit]');if(edit){openPrivateNoteEditor(edit.dataset.privateEdit);return;}
    const duplicate=event.target.closest('[data-private-duplicate]');if(duplicate){void duplicatePrivateNote(duplicate.dataset.privateDuplicate);return;}
    const remove=event.target.closest('[data-private-delete]');if(remove)deletePrivateNote(remove.dataset.privateDelete);
  }
  function renderNotes() {
    const archiveToggle=$('notesArchiveToggle');if(archiveToggle){archiveToggle.setAttribute('aria-pressed',String(showArchivedNotes));archiveToggle.textContent=showArchivedNotes?'VER NOTAS':'ARQUIVADAS';}
    const active=visibleNotes('notes').filter(note=>{const archived=userSettings.archivedNoteIds.includes(note.id);return showArchivedNotes?archived:!archived||filterTagIds.length>0;}).sort(noteOrder);
    $('notesList').innerHTML=active.length ? active.map(note=>{
      const id=escapeHTML(note.id),tagsHtml=(note.tagIds||[]).map(tagId=>tags.find(tag=>tag.id===tagId&&!tag.deletedAt)).filter(Boolean).map(tag=>`<span class="note-tag-pill" style="border-color:${escapeHTML(tag.color)}66;color:${escapeHTML(tag.color)}">${escapeHTML(tag.name)}</span>`).join('');
      const title=note.title?`<h3 class="note-card-title">${escapeHTML(note.title)}</h3>`:'<span class="note-card-title-placeholder" aria-hidden="true"></span>';
      const body=note.title?(note.content?`<p>${formatNoteContent(note.content)}</p>`:''):`<p class="note-card-content--titleless">${formatNoteContent(note.content)}</p>`;
      const pinLabel=note.isPinned?'Desafixar nota':'Fixar nota',linkHtml=linksPreview(noteLinks(note)),footer=linkHtml||tagsHtml?`<footer class="note-card-footer">${linkHtml?`<div class="note-links-preview">${linkHtml}</div>`:''}${tagsHtml?`<div class="note-tags-preview">${tagsHtml}</div>`:''}</footer>`:'';
      const archivedMark=userSettings.archivedNoteIds.includes(note.id)?'<span class="note-archived-badge">ARQUIVADA</span>':'';return `<article class="note-card${note.isPinned?' is-pinned':''}" data-note-card="${id}" data-note-id="${id}" draggable="true" tabindex="0"><header class="note-card-header">${title}<div class="note-card-controls">${archivedMark}<button class="note-touch-handle" type="button" data-touch-drag-note="${id}" aria-label="Arrastar nota" title="Arrastar nota">⠿</button><details class="note-menu"><summary aria-label="Mais ações para a nota" title="Mais ações">⋮</summary><div class="note-menu-popover"><button class="menu-action" type="button" data-pin-note="${id}" aria-pressed="${String(Boolean(note.isPinned))}">${pinLabel}</button><button class="menu-action" type="button" data-archive-note="${id}">${userSettings.archivedNoteIds.includes(note.id)?'DESARQUIVAR NOTA':'ARQUIVAR NOTA'}</button><button class="menu-action menu-edit" type="button" data-duplicate-note="${id}">DUPLICAR NOTA</button><button class="menu-action" type="button" data-lock-note="${id}">TRANCAR 🔒</button><button class="menu-action menu-move" type="button" data-move-note="${id}" data-direction="up">↑ MOVER ACIMA</button><button class="menu-action menu-move" type="button" data-move-note="${id}" data-direction="down">↓ MOVER ABAIXO</button><button class="menu-action menu-delete" type="button" data-delete-note="${id}">EXCLUIR</button></div></details></div></header><div class="note-card-body">${body}</div>${footer}</article>`;
    }).join('') : '<div class="empty">Nenhuma nota para as tags selecionadas.</div>';
    renderFilterButton(); renderDialogLists();if($('archivedNotesDialog')?.open&&!refreshingArchivedNotes)renderArchivedNotes();
  }
  function renderArchivedNotes(){const list=$('archivedNotesList');if(!list||refreshingArchivedNotes)return;refreshingArchivedNotes=true;try{const was=showArchivedNotes;showArchivedNotes=true;renderNotes();list.innerHTML=$('notesList').innerHTML;showArchivedNotes=was;renderNotes();const empty=list.querySelector('.empty');if(empty)empty.textContent='Nenhuma nota arquivada para as tags selecionadas.';}finally{refreshingArchivedNotes=false;}}
  function toggleNoteArchive(noteId){const note=notes.find(item=>item.id===String(noteId)&&!item.deletedAt);if(!note)return;const ids=new Set(userSettings.archivedNoteIds||[]);ids.has(note.id)?ids.delete(note.id):ids.add(note.id);userSettings.archivedNoteIds=[...ids];userSettings.updatedAt=nowISO();saveUserSettings();renderNotes();if($('archivedNotesDialog')?.open)renderArchivedNotes();showToast(ids.has(note.id)?'Nota arquivada.':'Nota desarquivada.');}
  function toggleNotePin(noteId) {
    const note=notes.find(item=>item.id===String(noteId)&&!item.deletedAt);if(!note)return;
    note.isPinned=!note.isPinned;
    const peers=notes.filter(item=>!item.deletedAt&&item.id!==note.id&&Boolean(item.isPinned)===Boolean(note.isPinned)).sort(noteOrder);
    note.sortOrder=Math.min(-1,...peers.map(item=>Number(item.sortOrder)||0))-1;
    note.updatedAt=nowISO();saveNotes();showToast(note.isPinned?'Nota fixada no topo.':'Nota desafixada.');
  }
  function renderDayDialog() {
    const hint=$('dayDialogHint');hint.hidden=activeDayKind==='day';hint.textContent=activeDayKind==='overdue'?'Só aparecem aqui tarefas atrasadas de semanas anteriores à semana em exibição; as desta semana ficam nos dias correspondentes.':activeDayKind==='very-overdue'?'Somente tarefas em aberto com data de execução há mais de 7 dias.':'Aqui aparecem todas as tarefas com data anterior a hoje.';
    const all=visibleTasks('tasks'),currentWeek=startOfWeek(todayKey()),today=todayKey();
    const inDay=activeDayKind==='day'?weekTasks(all,{date:activeDayDate}):all.filter(task=>activeDayKind==='overdue'?weekStart>=currentWeek&&task.executionDate&&task.executionDate<currentWeek:activeDayKind==='all-overdue'?task.executionDate&&task.executionDate<today:task.executionDate&&task.executionDate<addDays(today,-7));
    const open=inDay.filter(task=>!task.completedAt),completed=activeDayKind==='very-overdue'?[]:inDay.filter(task=>task.completedAt).sort((a,b)=>String(b.completedAt).localeCompare(String(a.completedAt)));
    if(activeDayKind==='all-overdue'||activeDayKind==='very-overdue')sortOverdueTasks(open);else open.sort(taskOrder);
    const lateMode=activeDayKind==='overdue'||activeDayKind==='all-overdue'||activeDayKind==='very-overdue';
    const events=activeDayKind==='day'?getCalendarEventsForDate(activeDayDate):[];
    const eventLines=events.map(event=>plannerCalendarEventRow(event,activeDayDate,{details:true})).join('');
    const googleDayTasks=activeDayKind==='day'?googleTasksForDate(activeDayDate):(googleTasksCache||[]).filter(item=>{if(!googleTaskPlannerVisible(item))return false;const date=googleTaskDate(item);return activeDayKind==='overdue'?weekStart>=currentWeek&&date<currentWeek:activeDayKind==='all-overdue'?date<today:date<addDays(today,-7);}).sort((a,b)=>googleTaskDate(a).localeCompare(googleTaskDate(b))),groups=[];
    if(eventLines)groups.push(`<section class="day-dialog-events" aria-label="Eventos do Google Calendar"><div class="planner-calendar-events">${eventLines}</div>${open.length||googleDayTasks.length?'<div class="planner-calendar-task-divider" role="separator" aria-label="Tarefas"></div>':''}</section>`);
    const mobileAdd=activeDayKind==='day'&&viewMode==='mobile'?`<button class="btn primary small day-dialog-mobile-add" id="dayDialogMobileAddBtn" type="button">＋ Tarefa</button>`:'';
    if(mobileAdd)groups.push(mobileAdd);
    const localDayCard=task=>taskCard(task,{canMove:true,late:lateMode||Boolean(task.executionDate&&task.executionDate<today),linked:lateMode,draggable:activeDayKind==='all-overdue'||!lateMode,dayActions:activeDayKind==='day',reprogram:lateMode});
    const dayCards=[...open.filter(isReminderTask).map(localDayCard),...googleDayTasks.map(item=>plannerGoogleTaskCard(item,googleTaskDate(item))),...open.filter(task=>!isReminderTask(task)).map(localDayCard)];
    groups.push(dayCards.length?dayCards.join(''):'<div class="empty">Sem tarefas em aberto.</div>');
    const completedBlock=completed.length?`<details class="task-checklist-completed day-dialog-completed"><summary class="task-checklist-section-title">CONCLUÍDAS (${completed.length})</summary><div class="day-dialog-completed-list">${completed.map(task=>taskCard(task,{canMove:false})).join('')}</div></details>`:'';
    if(lateMode)groups.push(`<div class="day-dialog-overdue-footer">${completedBlock}<button class="btn ghost small day-dialog-overdue-close" id="closeDayDialogOverdue" type="button" aria-label="Fechar">✕</button></div>`);
    else if(completedBlock)groups.push(completedBlock);
    $('dayDialog').classList.toggle('is-overdue',lateMode);$('dayDialogOverdueTitle').hidden=!lateMode;
    replaceDayDialogList(groups.join(''));
  }
  function renderDialogLists() { if ($('dayDialog')?.open) renderDayDialog(); }
  setInterval(()=>{if(!$('dayDialog')?.open)return;for(const node of $('dayDialog').querySelectorAll('[data-day-live-event]')){const raw=calendarEvents.find(item=>String(item.id)===node.dataset.dayLiveEvent),event=raw&&normalizeCalendarEvent(raw);if(event)node.textContent=dashboardCountdownLabel(event);}},1000);
  function openDayDialog(dayKey) {
    activeDayKind=dayKey==='all-overdue'?'all-overdue':dayKey==='very-overdue'?'very-overdue':dayKey==='overdue'?'overdue':'day';
    activeDayDate=activeDayKind==='day'&&isDateKey(dayKey)?dayKey:'';
    if(activeDayKind==='day'&&!activeDayDate)return;
    $('dayDialogTitle').textContent=activeDayKind==='day'?formatDate(activeDayDate,{weekday:'long',day:'2-digit',month:'2-digit'}):activeDayKind==='very-overdue'?'MUITO ATRASADO':'ATRASADO';
    $('dayDialogOverdueTitle').textContent=activeDayKind==='very-overdue'?'MUITO ATRASADO':'ATRASADO';
    $('dayDialogAddBtn').hidden=activeDayKind!=='day';$('dayDialogPrevBtn').hidden=activeDayKind!=='day';$('dayDialogNextBtn').hidden=activeDayKind!=='day';dayDialogTouchStart=null;
    renderDayDialog(); showAppDialog($('dayDialog'));
  }
  function navigateDayDialog(offset) {
    if(activeDayKind!=='day'||!isDateKey(activeDayDate))return;
    activeDayDate=addDays(activeDayDate,offset);$('dayDialogTitle').textContent=formatDate(activeDayDate,{weekday:'long',day:'2-digit',month:'2-digit'});
    if(startOfWeek(activeDayDate)!==weekStart){setWeek(activeDayDate);renderTasks();}else renderDayDialog();
  }
  function handleDayDialogTouchStart(event) {
    if(activeDayKind!=='day'||!$('dayDialog').open||event.touches.length!==1||event.target.closest('button,a,input,select,textarea,details,[data-touch-drag-task]')){dayDialogTouchStart=null;return;}
    const touch=event.touches[0];dayDialogTouchStart={x:touch.clientX,y:touch.clientY};
  }
  function handleDayDialogTouchEnd(event) {
    const start=dayDialogTouchStart;dayDialogTouchStart=null;if(!start||activeDayKind!=='day'||!$('dayDialog').open)return;
    const touch=event.changedTouches[0];if(!touch)return;const dx=touch.clientX-start.x,dy=touch.clientY-start.y;
    if(Math.abs(dx)<55||Math.abs(dx)<Math.abs(dy)*1.25)return;
    navigateDayDialog(dx<0?1:-1);
  }
  function setLinkAttachment(kind,value='') {
    const input=$(`${kind}Link`),wrap=$(`${kind}LinkWrap`),toggle=$(`${kind}LinkToggle`),url=normalizeLink(value);
    input.value=url;wrap.hidden=!url;toggle.hidden=Boolean(url);
  }
  function toggleLinkAttachment(kind) { $(`${kind}LinkWrap`).hidden=false;$(`${kind}LinkToggle`).hidden=true;$(`${kind}Link`).focus(); }
  function clearLinkAttachment(kind) { $(`${kind}Link`).value='';$(`${kind}LinkWrap`).hidden=true;$(`${kind}LinkToggle`).hidden=false; }
  function readTaskChecklistDraft(includeEmpty=false) {
    return Array.from($('taskChecklistList').querySelectorAll('[data-task-checklist-row]')).map((row,index)=>{
      const completed=Boolean(row.querySelector('[data-task-checklist-done]')?.checked),order=Number(row.dataset.checklistOrder),completedOrder=Number(row.dataset.checklistCompletedOrder);
      let comments=[];try{comments=JSON.parse(row.dataset.checklistComments||'[]');}catch{}return {id:String(row.dataset.checklistId||makeId()),text:String(row.querySelector('[data-task-checklist-text]')?.value||'').trim().slice(0,180),completed,createdAt:String(row.dataset.checklistCreatedAt||nowISO()),comments:Array.isArray(comments)?comments:[],completedAt:completed?(row.dataset.checklistCompletedAt||null):null,order:Number.isFinite(order)?order:index,completedOrder:completed&&Number.isFinite(completedOrder)?completedOrder:null};
    }).filter(item=>includeEmpty||item.text).slice(0,50).sort((a,b)=>a.order-b.order);
  }

  function resizeTaskChecklistTextarea(textarea) {
    if(!textarea)return;
    textarea.style.height='auto';
    textarea.style.height=`${Math.max(40,textarea.scrollHeight)}px`;
  }
  function taskChecklistRowHTML(item,index,completed) {
    const id=String(item.id||makeId()),order=Number.isFinite(Number(item.order))?Number(item.order):index,completedOrder=Number.isFinite(Number(item.completedOrder))?Number(item.completedOrder):index,createdAt=String(item.createdAt||nowISO()),completedAt=item.completed?String(item.completedAt||''):'',comments=Array.isArray(item.comments)?item.comments.filter(comment=>comment&&String(comment.text||'').trim()):[],commentMarkup=comments.length?`<div class="task-checklist-comments">${comments.map(comment=>`<article class="task-checklist-comment"><p>${escapeHTML(comment.text)}</p><time>${escapeHTML(checklistTimestamp(comment.createdAt))}</time></article>`).join('')}</div>`:'';
    return `<div class="task-checklist-row${completed?' is-complete':''}" data-task-checklist-row data-checklist-id="${escapeHTML(id)}" data-checklist-created-at="${escapeHTML(createdAt)}" data-checklist-completed-at="${escapeHTML(completedAt)}" data-checklist-comments="${escapeHTML(JSON.stringify(comments))}" data-checklist-order="${order}" data-checklist-completed="${completed?'true':'false'}" data-checklist-completed-order="${completedOrder}" draggable="false"><button class="btn ghost small task-checklist-drag" type="button" draggable="true" data-task-checklist-drag aria-label="Arrastar etapa ${index+1}" title="Arrastar etapa">⠿</button><input type="checkbox" data-task-checklist-done aria-label="Marcar etapa ${index+1} como concluída" ${completed?'checked':''}><textarea data-task-checklist-text maxlength="180" rows="1" placeholder="Etapa ${index+1}" aria-label="Texto da etapa ${index+1}">${escapeHTML(item.text||'')}</textarea><button class="btn ghost small task-checklist-remove" type="button" data-remove-task-checklist-item aria-label="Remover etapa ${index+1}" title="Remover etapa">×</button><div class="task-checklist-item-meta"><time>${escapeHTML(checklistTimestamp(createdAt))}</time>${completedAt?`<span>Concluído ${escapeHTML(checklistTimestamp(completedAt))}</span>`:''}${comments.length?`<span>${comments.length} comentário${comments.length===1?'':'s'}</span>`:''}</div>${commentMarkup}<details class="task-checklist-comment-editor"><summary>＋ Comentário</summary><textarea data-checklist-comment-input maxlength="4000" rows="2" placeholder="Comentário ou detalhe desta etapa…" aria-label="Comentário da etapa ${index+1}"></textarea><button class="btn small" type="button" data-save-checklist-comment>Salvar comentário</button></details></div>`;
  }

  function renderTaskChecklist(items=[],options={}) {
    const list=$('taskChecklistList'),rows=(Array.isArray(items)?items.slice(0,50):[]).map((item,index)=>{const raw=item&&typeof item==='object'?item:{text:item},order=Number(raw.order),completedOrder=Number(raw.completedOrder);return{id:String(raw.id||makeId()),text:String(raw.text??raw.title??'').slice(0,180),completed:raw.completed===true||raw.done===true||raw.checked===true,createdAt:String(raw.createdAt||nowISO()),completedAt:String(raw.completedAt||''),comments:Array.isArray(raw.comments)?raw.comments:[],order:Number.isFinite(order)?order:index,completedOrder:Number.isFinite(completedOrder)?completedOrder:index};}).sort((a,b)=>a.order-b.order),open=rows.filter(item=>!item.completed),completed=rows.filter(item=>item.completed).sort((a,b)=>a.completedOrder-b.completedOrder);
    const openRows=open.map((item,index)=>taskChecklistRowHTML(item,index,false)).join(''),completedRows=completed.map((item,index)=>taskChecklistRowHTML(item,index,true)).join('');
    const empty=open.length?'':completed.length?'<p class="task-checklist-empty">Nenhuma etapa em aberto.</p>':'<p class="task-checklist-empty">Nenhuma etapa adicionada.</p>';
    list.innerHTML=`<section class="task-checklist-section task-checklist-open-section"><h4 class="task-checklist-section-title">EM ABERTO (${open.length})</h4><div class="task-checklist-group" data-task-checklist-group="open">${openRows||empty}</div></section>${completed.length?`<details class="task-checklist-section task-checklist-completed" data-task-checklist-group="completed"${options.completedOpen?' open':''}><summary class="task-checklist-section-title">CONCLUÍDAS (${completed.length})</summary><div class="task-checklist-completed-list">${completedRows}</div></details>`:''}`;
    list.querySelectorAll('[data-task-checklist-text]').forEach(resizeTaskChecklistTextarea);
  }
  function saveTaskChecklistComment(button){const row=button.closest('[data-task-checklist-row]'),input=row?.querySelector('[data-checklist-comment-input]'),text=String(input?.value||'').trim();if(!row||!text)return;const items=readTaskChecklistDraft(true),item=items.find(entry=>entry.id===row.dataset.checklistId);if(!item)return;item.comments=Array.isArray(item.comments)?item.comments:[];item.comments.push({id:makeId(),text:text.slice(0,4000),createdAt:nowISO()});const completedOpen=Boolean($('taskChecklistList').querySelector('.task-checklist-completed')?.open);renderTaskChecklist(items,{completedOpen});saveTaskChecklistProgress(items);}
  function moveChecklistItemToCompletion(items,id,complete) {
    const rows=items.slice().sort((a,b)=>a.order-b.order),item=rows.find(row=>row.id===String(id));if(!item)return rows;
    if(Boolean(item.completed)===Boolean(complete))return rows;
    item.completed=Boolean(complete);item.completedAt=complete?nowISO():null;
    if(complete){const done=rows.filter(row=>row.completed&&row.id!==item.id);item.completedOrder=done.length?Math.max(...done.map(row=>Number(row.completedOrder)||0))+1:0;}
    else delete item.completedOrder;
    return rows;
  }

  function saveTaskChecklistProgress(items) {
    let taskId=$('taskId').value,task=taskId?tasks.find(item=>item.id===taskId&&!item.deletedAt):null;
    if(!task){
      if(!$('taskTitle').value.trim()){showToast('Preencha o título para salvar e sincronizar a checklist.');return false;}
      if(!saveTaskFromForm({preventDefault(){}},false))return false;
      taskId=$('taskId').value;task=tasks.find(item=>item.id===taskId&&!item.deletedAt);
    }
    if(!task)return false;
    taskDialogDirty=true;task.subtasks=normalizeTaskSubtasks(items);task.updatedAt=nowISO();saveTasks(false);createAutomaticBackup(false);
    if(session?.user?.id){void syncTaskChecklistImmediately(task.id).then(ok=>{if(!ok){scheduleSync();showToast('Checklist salva aqui; sincronização pendente.',3200);}});}
    else showToast('Checklist salva neste aparelho; entre na conta para sincronizar.',3500);
    return true;
  }
  function syncTaskChecklistImmediately(taskId) {
    const run=async()=>{
      if(!session?.user?.id||!CLOUD_READY)return false;
      while(syncInFlight)await new Promise(resolve=>setTimeout(resolve,40));
      const task=tasks.find(item=>item.id===String(taskId)&&!item.deletedAt);if(!task)return false;
      const hadScheduledSync=Boolean(syncTimer);if(syncTimer){clearTimeout(syncTimer);syncTimer=null;}
      syncInFlight=true;updateAuthUI();let ok=false;
      try{
        const path=`nmm_tasks?id=eq.${encodeURIComponent(task.id)}&owner_id=eq.${encodeURIComponent(session.user.id)}`;
        const checklistSnapshot=normalizeTaskSubtasks(task.subtasks),updatedAtSnapshot=task.updatedAt;
        let rows=await cloudRequest(path,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({subtasks:checklistSnapshot,updated_at:updatedAtSnapshot,planner_version:1})});
        if(!Array.isArray(rows)||!rows.length){
          const exists=await cloudRequest(`nmm_tasks?select=id&id=eq.${encodeURIComponent(task.id)}&owner_id=eq.${encodeURIComponent(session.user.id)}`);
          if(Array.isArray(exists)&&exists.length)rows=await cloudRequest(path,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({subtasks:checklistSnapshot,updated_at:updatedAtSnapshot,planner_version:1})});
          else rows=await cloudRequest('nmm_tasks?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:JSON.stringify(taskToRow(task))});
        }
        if(Array.isArray(rows)&&rows.length){ok=true;syncStatus=`Sincronizado · ${new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}`;}
        else syncStatus='Sincronização pendente';
      }catch{syncStatus='Sincronização pendente';}
      finally{
        syncInFlight=false;const queued=syncQueued;syncQueued=false;updateAuthUI();
        if(hadScheduledSync||queued||syncTimer)scheduleSync();
      }
      return ok;
    };
    const request=checklistSyncQueue.then(run,run);checklistSyncQueue=request.catch(()=>false);return request;
  }
  function handleTaskChecklistToggle(checkbox) {
    const row=checkbox.closest('[data-task-checklist-row]');if(!row)return;
    const items=readTaskChecklistDraft(true),id=row.dataset.checklistId,oldCompleted=row.dataset.checklistCompleted==='true',item=items.find(entry=>entry.id===id);
    if(!item)return;item.completed=oldCompleted;item.completedAt=oldCompleted?(row.dataset.checklistCompletedAt||null):null;
    const completedOpen=Boolean($('taskChecklistList').querySelector('.task-checklist-completed')?.open),updated=moveChecklistItemToCompletion(items,id,checkbox.checked),updatedItem=updated.find(entry=>entry.id===id);if(updatedItem){updatedItem.createdAt=updatedItem.createdAt||nowISO();updatedItem.completedAt=checkbox.checked?nowISO():null;}
    renderTaskChecklist(updated,{completedOpen});saveTaskChecklistProgress(updated);
  }
  function reorderTaskChecklist(sourceId,target,clientY=0) {
    const list=$('taskChecklistList'),source=Array.from(list.querySelectorAll('[data-task-checklist-row]')).find(row=>row.dataset.checklistId===String(sourceId)),targetGroup=target?.closest('[data-task-checklist-group]');
    if(!source||!targetGroup)return false;
    const completed=source.dataset.checklistCompleted==='true';if(targetGroup.dataset.taskChecklistGroup!==(completed?'completed':'open'))return false;
    const items=readTaskChecklistDraft(true).sort((a,b)=>a.order-b.order),group=items.filter(item=>Boolean(item.completed)===completed).sort((a,b)=>completed?a.completedOrder-b.completedOrder:a.order-b.order),from=group.findIndex(item=>item.id===String(sourceId));if(from<0)return false;
    const originalIds=group.map(item=>item.id),[moving]=group.splice(from,1),targetRow=target.closest('[data-task-checklist-row]');let to=group.length;
    if(targetRow&&targetRow!==source&&targetRow.dataset.checklistCompleted===(completed?'true':'false')){
      const targetIndex=group.findIndex(item=>item.id===targetRow.dataset.checklistId);
      if(targetIndex>=0){const rect=targetRow.getBoundingClientRect();to=targetIndex+(clientY>rect.top+rect.height/2?1:0);}
    }else if(targetRow===source)return false;
    to=Math.max(0,Math.min(to,group.length));group.splice(to,0,moving);if(group.every((item,index)=>item.id===originalIds[index]))return false;
    if(completed)group.forEach((item,index)=>{item.completedOrder=index;});
    else{
      const slots=items.filter(item=>!item.completed).sort((a,b)=>a.order-b.order).map(item=>item.order);
      group.forEach((item,index)=>{item.order=slots[index];});
    }
    const updated=items.sort((a,b)=>a.order-b.order),completedOpen=Boolean(list.querySelector('.task-checklist-completed')?.open);renderTaskChecklist(updated,{completedOpen});saveTaskChecklistProgress(updated);return true;
  }

  function handleTaskChecklistDragStart(event) {
    const row=event.target.closest('[data-task-checklist-row]');
    if(!row||!event.target.closest('[data-task-checklist-drag]')){event.preventDefault();return;}
    checklistDragId=row.dataset.checklistId;checklistDragGroup=row.dataset.checklistCompleted==='true'?'completed':'open';row.classList.add('is-dragging');
    if(event.dataTransfer){event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',checklistDragId);}
  }
  function handleTaskChecklistDragOver(event) {
    if(!checklistDragId)return;
    const targetGroup=event.target.closest('[data-task-checklist-group]');if(!targetGroup||targetGroup.dataset.taskChecklistGroup!==checklistDragGroup)return;
    event.preventDefault();(event.target.closest('[data-task-checklist-row]')||targetGroup).classList.add('drop-active');
  }
  function handleTaskChecklistDrop(event) {
    if(!checklistDragId)return;
    const id=checklistDragId,group=checklistDragGroup;checklistDragId='';checklistDragGroup='';
    const targetGroup=event.target.closest('[data-task-checklist-group]');if(!targetGroup||targetGroup.dataset.taskChecklistGroup!==group)return;
    event.preventDefault();reorderTaskChecklist(id,event.target,event.clientY);
  }
  function addTaskChecklistItem() {
    const items=readTaskChecklistDraft(true);
    if(items.length>=50){showToast('O checklist aceita até 50 etapas.');return;}
    const order=items.length?Math.max(...items.map(item=>Number(item.order)||0))+1:0;
    items.push({id:makeId(),text:'',completed:false,createdAt:nowISO(),comments:[],order});renderTaskChecklist(items);$('taskChecklistList').querySelector('[data-task-checklist-group="open"] [data-task-checklist-row]:last-child [data-task-checklist-text]')?.focus();taskDialogDirty=true;
  }

  function openTaskDialog(taskId='',suggestedDate='',reuseHistoryToken='') {
    taskDialogDirty=false;lastTaskCtrlEnterAt=0;
    const task=taskId ? tasks.find(item=>item.id===String(taskId) && !item.deletedAt) : null;
    $('taskForm').reset();$('taskExtraTagsPanel').hidden=true;$('taskTagsToggle').setAttribute('aria-expanded','false');$('taskTagsToggle').textContent='＋ TAG';
    $('taskId').value=task ? task.id : '';
    $('taskDialogTitle').textContent=task ? 'Editar tarefa' : 'Nova tarefa';
    $('taskTitle').value=task?.title || '';$('taskContent').value=task?.content || '';renderTaskChecklist(task?.subtasks||[]);
    renderTaskTagOptions(task?.tagId || filterTagIds[0] || localStorage.getItem(LAST_TAG_KEY) || 'vida');renderTaskTagChoices(task?.id||'',task?getTaskTagIds(task):[filterTagIds[0]||'vida']);
    $('executionDate').value=task?.executionDate || suggestedDate || '';setLinkAttachment('task',task?.link||'');void renderDriveAttachments('task',task?.id||'');
    const recurrence=task?.recurrence||null;$('taskRecurrence').value=recurrence?.frequency||'';$('recurrenceInterval').value=String(recurrence?.interval||1);$('recurrenceUntil').value=recurrence?.until||'';
    document.querySelectorAll('[name="recurrenceWeekday"]').forEach(box=>{box.checked=Boolean(recurrence?.weekdays?.includes(Number(box.value)));});updateTaskRecurrenceUI(false);
    $('deleteTaskBtn').classList.toggle('hidden',!task);
    $('taskDialogCompleteBtn').classList.toggle('hidden',!task||Boolean(task.completedAt));
    showAppDialog($('taskDialog'),reuseHistoryToken);
    requestAnimationFrame(()=>{ $('taskChecklistList').querySelectorAll('[data-task-checklist-text]').forEach(resizeTaskChecklistTextarea); });
  }
  function closeTaskDialog() { taskDialogDirty=false;pendingKanbanAddState='';pendingTaskFolderId='';if ($('taskDialog').open) $('taskDialog').close(); }
  function savePopupBeforeClose(dialog) {
    if(dialog.id==='taskDialog'&&taskDialogDirty){
      const hasText=$('taskTitle').value.trim()||$('taskContent').value.trim()||$('taskLink').value.trim()||readTaskChecklistDraft().length;
      if(!hasText){taskDialogDirty=false;return true;}
      saveTaskFromForm({preventDefault(){}});
      if(dialog.open){showToast('Preencha o título da tarefa. Mantive o popup aberto para não perder o texto.');return false;}
      return true;
    }
    if(dialog.id==='noteDialog'&&noteDialogDirty){
      const hasText=$('noteId').value||$('noteTitle').value.trim()||$('noteContent').value.trim()||noteLinkInputsHaveValue('noteLinksList');
      if(!hasText){noteDialogDirty=false;return true;}
      saveNote({preventDefault(){}});
      if(dialog.open){showToast('Confira o título, o conteúdo e os links. Mantive o popup aberto para não perder o texto.');return false;}
      return true;
    }
    return true;
  }
  function closeTaskDialogSafely() {
    const dialog=$('taskDialog'),hasItem=Boolean($('taskId').value||$('taskTitle').value.trim()||$('taskContent').value.trim()||$('taskLink').value.trim()||readTaskChecklistDraft().length);
    if(!savePopupBeforeClose(dialog))return;
    if(dialog.open){closeTaskDialog();if(hasItem)showToast('Tarefa salva.',3000);}
  }
  function closeNoteDialogSafely() {
    const dialog=$('noteDialog'),hasItem=Boolean($('noteId').value||$('noteTitle').value.trim()||$('noteContent').value.trim()||noteLinkInputsHaveValue('noteLinksList'));
    if(!savePopupBeforeClose(dialog))return;
    if(dialog.open){dialog.close();if(hasItem)showToast('Nota salva.',3000);}
  }
  function saveTaskFromForm(event,close=true) {
    event?.preventDefault?.();
    const title=$('taskTitle').value.trim(),content=$('taskContent').value.trim(),link=normalizeLink($('taskLink').value),tagId=$('taskTag').value,date=$('executionDate').value||null,subtasks=readTaskChecklistDraft();
    const id=$('taskId').value,existing=id?tasks.find(task=>task.id===id&&!task.deletedAt):null,now=nowISO(),savedId=existing?.id||makeId();
    const recurrenceResult=recurrenceFromTaskForm(existing,savedId,date);
    if(recurrenceResult.error){showToast(recurrenceResult.error);return false;}
    if(!title||!tags.some(tag=>tag.id===tagId&&!tag.deletedAt)||(date&&!isDateKey(date))){showToast('Confira o título, a tag e a data da tarefa.');return false;}
    const recurrence=recurrenceResult.value,taskDateChanged=Boolean(existing)&&(existing.executionDate||'')!==(date||'');
    if(existing){
      if(taskDateChanged)existing.sortOrder=nextTaskOrder(date);
      existing.title=title;existing.content=content;existing.link=link;existing.tagId=tagId;existing.executionDate=date;existing.recurrence=recurrence;existing.subtasks=subtasks;existing.updatedAt=now;
    }else tasks.push({id:savedId,title,content,link,tagId,executionDate:date,recurrence,subtasks,sortOrder:nextTaskOrder(date),createdAt:now,updatedAt:now,completedAt:null,deletedAt:null});
    if(!existing&&pendingTaskFolderId&&userSettings.workFolders.some(folder=>folder.id===pendingTaskFolderId)){userSettings.taskWorkFolderIds={...(userSettings.taskWorkFolderIds||{}),[savedId]:pendingTaskFolderId};pendingTaskFolderId='';}if(!existing&&pendingKanbanAddState){const created=tasks.find(item=>item.id===savedId);if(pendingKanbanAddState==='myday'){userSettings.myDayTaskIds=[...(userSettings.myDayTaskIds||[]),savedId];userSettings.taskKanbanStates[savedId]='todo';}else if(pendingKanbanAddState==='done'){created.completedAt=now;userSettings.taskKanbanStates[savedId]='done';}else userSettings.taskKanbanStates[savedId]=pendingKanbanAddState;pendingKanbanAddState='';saveUserSettings();}
    const selectedTaskTags=Array.from(new Set([tagId,...Array.from($('taskTagChoices')?.querySelectorAll('[data-task-tag-choice]:checked')||[]).map(input=>input.value)]));userSettings.taskTagIds={...(userSettings.taskTagIds||{}),[savedId]:selectedTaskTags};
    $('taskId').value=savedId;void renderDriveAttachments('task',savedId);
    if(!close){$('taskDialogTitle').textContent='Editar tarefa';$('deleteTaskBtn').classList.remove('hidden');}
    localStorage.setItem(LAST_TAG_KEY,tagId);
    if(date&&date>=todayKey())setWeek(date);
    taskDialogDirty=false;if(close)closeTaskDialog();saveTasks();saveUserSettings();refreshOpenKanbanDialog();if($('workFolderDialog')?.open)renderWorkFolderDialog();
    if(!date)togglePlannerSection('planning',true);
    showToast(close?'Tarefa salva.':existing?'Tarefa atualizada.':'Tarefa adicionada.',close?3000:2600);return true;
  }
  function softDeleteTask() { softDeleteTaskById($('taskId').value); }
  function softDeleteTaskById(id) {
    const task=tasks.find(item=>item.id===String(id) && !item.deletedAt);
    if (!task || !window.confirm(`Excluir “${task.title}”?`)) return;
    task.deletedAt=nowISO(); task.updatedAt=task.deletedAt;
    closeTaskDialog(); saveTasks(); showToast('Tarefa excluída.');
  }
  function createNextTaskOccurrence(task) {
    if(!task.recurrence)return null;
    const rule=normalizeRecurrence(task.recurrence,task.executionDate,task.id),currentDate=task.executionDate||rule?.anchorDate,nextDate=rule&&currentDate?nextRecurrenceDate(currentDate,rule):null;
    if(!nextDate)return null;
    const seriesId=rule.seriesId||task.id;
    if(tasks.some(item=>item.recurrence?.seriesId===seriesId&&item.executionDate===nextDate))return null;
    const now=nowISO(),id=makeId(),recurrence={...rule,seriesId};
    const subtasks=normalizeTaskSubtasks(task.subtasks).map(item=>({id:makeId(),text:item.text,completed:false}));
    tasks.push({id,title:task.title,content:task.content,link:task.link,tagId:task.tagId,executionDate:nextDate,recurrence,subtasks,sortOrder:nextTaskOrder(nextDate),createdAt:now,updatedAt:now,completedAt:null,deletedAt:null});
    return nextDate;
  }
  function toggleComplete(taskId,complete) {
    const task=tasks.find(item=>item.id===String(taskId)&&!item.deletedAt);if(!task)return null;
    const wasCompleted=Boolean(task.completedAt);task.completedAt=complete?nowISO():null;task.updatedAt=nowISO();
    if(complete){userSettings.taskKanbanStates={...(userSettings.taskKanbanStates||{}),[task.id]:'done'};}
    else if(userSettings.taskKanbanStates?.[task.id]==='done'){const states={...userSettings.taskKanbanStates};delete states[task.id];userSettings.taskKanbanStates=states;}
    const nextDate=complete&&!wasCompleted?createNextTaskOccurrence(task):null;saveTasks();if(session?.user?.id)scheduleSync();return nextDate;
  }
  function showTaskCompletionToast(nextDate) {
    showToast(nextDate?`Tarefa concluída. Próxima ocorrência: ${formatDate(nextDate,{weekday:'short',day:'2-digit',month:'2-digit'})}.`:'Tarefa concluída.');
  }
  function setTaskDate(taskId,date,options={}) {
    const task=tasks.find(item=>item.id===String(taskId) && !item.deletedAt && !item.completedAt);
    if (!task || (date && !isDateKey(date))) return;
    if ((task.executionDate||'')!==(date||'')) task.sortOrder=nextTaskOrder(date);
    task.executionDate=date || null; task.updatedAt=nowISO();
    if (!options.keepWeek&&date&&date>=todayKey()) setWeek(date);
    saveTasks();
    showToast(date && date<startOfWeek(todayKey())?'Foi para ATRASADO.':date?'Data de execução atualizada.':'Voltou para Planejar.');
  }
  function moveDayDialogTask(taskId,action) {
    if(activeDayKind!=='day')return;
    const task=tasks.find(item=>item.id===String(taskId)&&!item.deletedAt&&!item.completedAt);if(!task)return;
    const base=activeDayDate||todayKey();let date='';
    if(action==='tomorrow')date=addDays(base,1);
    else if(action==='next-monday'){const daysUntilMonday=(8-getIsoWeekday(base))%7||7;date=addDays(base,daysUntilMonday);}
    else if(action==='planning')date='';else return;
    const dayDialog=$('dayDialog'),wasOpen=dayDialog.open;
    setTaskDate(task.id,date,{keepWeek:true});
    if(wasOpen)renderDayDialog();
  }
  function openDayTaskCompletionConfirm(taskId) {
    const task=tasks.find(item=>item.id===String(taskId)&&!item.deletedAt&&!item.completedAt);if(!task)return;
    const openSubtasks=normalizeTaskSubtasks(task.subtasks).filter(item=>!item.completed);
    pendingDayTaskCompletionId=task.id;$('dayCompletionConfirmText').textContent=`Concluir “${task.title}”?`;
    const warning=$('dayCompletionChecklistWarning'),list=$('dayCompletionChecklistItems');
    warning.hidden=!openSubtasks.length;
    $('dayCompletionConfirm').classList.toggle('has-open-subtasks',openSubtasks.length>0);
    list.replaceChildren(...openSubtasks.map(item=>{const li=document.createElement('li');li.textContent=item.text;return li;}));
    $('dayCompletionConfirm').hidden=false;$('dayCompletionConfirmBtn').focus();
  }
  function closeDayTaskCompletionConfirm() {
    $('dayCompletionConfirm').hidden=true;pendingDayTaskCompletionId='';
  }
  function confirmDayTaskCompletion() {
    const task=tasks.find(item=>item.id===pendingDayTaskCompletionId&&!item.deletedAt&&!item.completedAt);if(!task){closeDayTaskCompletionConfirm();return;}
    const nextDate=toggleComplete(task.id,true);closeDayTaskCompletionConfirm();showTaskCompletionToast(nextDate);
  }
  function moveTask(taskId,direction) {
    const task=tasks.find(item=>item.id===String(taskId)&&!item.deletedAt);if(!task)return;
    const state=getKanbanState(task),key=isReminderTask(task)?'reminders':task.completedAt?'done':(userSettings.myDayTaskIds||[]).includes(task.id)?'myday':['todo','doing','blocked'].includes(state)?state:'todo';
    const peers=key==='reminders'?tasks.filter(item=>!item.deletedAt&&isReminderTask(item)&&Boolean(item.completedAt)===Boolean(task.completedAt)):key==='myday'?(userSettings.myDayTaskIds||[]).map(id=>tasks.find(item=>item.id===id&&!item.deletedAt&&!item.completedAt)).filter(Boolean):tasks.filter(item=>!item.deletedAt&&(key==='done'?Boolean(item.completedAt):!item.completedAt&&!isReminderTask(item)&&getKanbanState(item)===key&&(key!=='todo'||String(userSettings.taskWorkFolderIds?.[item.id]||'')===String(userSettings.taskWorkFolderIds?.[task.id]||''))));
    const ordered=kanbanSortTasks(peers,key),index=ordered.findIndex(item=>item.id===task.id),target=index+(direction==='up'?-1:1);if(index<0||target<0||target>=ordered.length)return;
    [ordered[index],ordered[target]]=[ordered[target],ordered[index]];userSettings.kanbanSortBy={...(userSettings.kanbanSortBy||{}),[key]:'manual'};const orderKey=key==='todo'?`todo:${String(userSettings.taskWorkFolderIds?.[task.id]||'')}`:key;userSettings.kanbanManualOrderBy={...(userSettings.kanbanManualOrderBy||{}),[orderKey]:ordered.map(item=>item.id)};
    ordered.forEach((item,i)=>{item.sortOrder=i;item.updatedAt=nowISO();});if(key==='myday')userSettings.myDayTaskIds=ordered.map(item=>item.id);saveTasks();saveUserSettings();renderKanban();refreshMobileKanbanDialog();
  }
  function reorderKanbanLaneBefore(sourceId,targetId,state){
    if(!['todo','doing','blocked'].includes(state)||sourceId===targetId)return;
    const source=tasks.find(item=>item.id===String(sourceId)&&!item.deletedAt&&!item.completedAt),target=targetId?tasks.find(item=>item.id===String(targetId)&&!item.deletedAt&&!item.completedAt):null;
    if(!source||getKanbanState(source)!==state||(target&&getKanbanState(target)!==state))return;
    const folder=state==='todo'?String(userSettings.taskWorkFolderIds?.[target.id]||''):'';
    if(state==='todo'&&String(userSettings.taskWorkFolderIds?.[source.id]||'')!==folder)return;
    const myDayIds=new Set(userSettings.myDayTaskIds||[]),peers=kanbanSortTasks(tasks.filter(item=>!item.deletedAt&&!item.completedAt&&!isReminderTask(item)&&!myDayIds.has(item.id)&&getKanbanState(item)===state&&(state!=='todo'||String(userSettings.taskWorkFolderIds?.[item.id]||'')===folder)),state),from=peers.findIndex(item=>item.id===source.id),to=target?peers.findIndex(item=>item.id===target.id):-1;
    if(from<0||(target&&to<0))return;const [moved]=peers.splice(from,1);if(target)peers.splice(to>from?to-1:to,0,moved);else peers.push(moved);
    const key=state==='todo'?`todo:${folder}`:state;userSettings.kanbanSortBy={...(userSettings.kanbanSortBy||{}),[key]:'manual'};userSettings.kanbanManualOrderBy={...(userSettings.kanbanManualOrderBy||{}),[key]:peers.map(item=>item.id)};
    peers.forEach((item,index)=>{item.sortOrder=index;item.updatedAt=nowISO();});saveTasks();saveUserSettings();renderKanban();refreshMobileKanbanDialog();
  }
  function reorderTaskBefore(sourceId,targetId) {
    if (sourceId===targetId) return;
    const source=tasks.find(item=>item.id===sourceId&&!item.deletedAt&&!item.completedAt), target=tasks.find(item=>item.id===targetId&&!item.deletedAt&&!item.completedAt);
    if (!source||!target) return;
    if ((source.executionDate||'')!==(target.executionDate||'')) source.executionDate=target.executionDate||null;
    const peers=tasks.filter(item=>!item.deletedAt&&!item.completedAt&&(item.executionDate||'')===(target.executionDate||'')).sort(taskOrder);
    const from=peers.findIndex(item=>item.id===sourceId), to=peers.findIndex(item=>item.id===targetId);
    if (from<0||to<0) return;
    peers.splice(from,1); peers.splice(to,0,source);
    peers.forEach((item,i)=>{item.sortOrder=i;item.updatedAt=nowISO();});
    source.updatedAt=nowISO(); saveTasks();
  }
  function reorderOverdueTaskBefore(sourceId,targetId='') {
    const today=todayKey(),ordered=sortOverdueTasks(tasks.filter(task=>!task.deletedAt&&!task.completedAt&&task.executionDate&&task.executionDate<today));
    const from=ordered.findIndex(task=>task.id===String(sourceId));if(from<0)return;
    const [source]=ordered.splice(from,1),to=targetId?ordered.findIndex(task=>task.id===String(targetId)):ordered.length;
    if(to<0)return;
    ordered.splice(to,0,source);userSettings.overdueTaskOrder=ordered.map(task=>task.id);saveUserSettings();renderDayDialog();showToast('Ordem do ATRASADO atualizada; as datas foram mantidas.');
  }
  function appendTaskToBucket(taskId,date) {
    const task=tasks.find(item=>item.id===taskId&&!item.deletedAt&&!item.completedAt);
    if(!task||(date&&!isDateKey(date)))return;
    task.executionDate=date||null;
    const peers=tasks.filter(item=>!item.deletedAt&&!item.completedAt&&item.id!==taskId&&(item.executionDate||'')===(date||'')).sort(taskOrder);
    peers.push(task);peers.forEach((item,i)=>{item.sortOrder=i;item.updatedAt=nowISO();});saveTasks();
  }
  function handleDayAreaDoubleClick(event) {
    const column=event.target.closest('.day-column');
    if(!column||!event.currentTarget.contains(column)||event.target.closest('.day-head-row,.task-card,button,a,input,select,textarea,details,[data-touch-drag-task]'))return;
    const header=column.querySelector('[data-open-day]');if(header)openDayDialog(header.dataset.openDay);
  }
  function handleTaskClick(event) {
    const quickReminder=event.target.closest('[data-quick-reminder]');if(quickReminder){event.preventDefault();event.stopPropagation();handleQuickReminderAction(quickReminder);refreshMobileKanbanDialog();return;}
    if(event.target.closest('[data-touch-drag-task]')){event.preventDefault();return;}
    const reprogram=event.target.closest('[data-reprogram-task]');
    if(reprogram){event.preventDefault();event.stopPropagation();const task=tasks.find(item=>item.id===String(reprogram.dataset.reprogramTask)&&!item.deletedAt&&!item.completedAt);if(!task)return;const dialog=$('dayDialog'),token=dialog.dataset.historyToken||'';dialog.close();delete dialog.dataset.historyToken;openTaskDialog(task.id,'',token);const dateInput=$('executionDate');dateInput?.focus();try{dateInput?.showPicker?.();}catch{dateInput?.click();}return;}
    const dayAction=event.target.closest('[data-day-task-action]');
    if(dayAction){event.preventDefault();event.stopPropagation();if(dayAction.dataset.dayTaskAction==='complete')openDayTaskCompletionConfirm(dayAction.dataset.dayTaskId);else moveDayDialogTask(dayAction.dataset.dayTaskId,dayAction.dataset.dayTaskAction);return;}
    const completion=event.target.closest('[data-toggle-complete-task]');
    if(completion){const complete=completion.dataset.complete==='true',nextDate=toggleComplete(completion.dataset.toggleCompleteTask,complete);if(complete)showTaskCompletionToast(nextDate);else showToast('Tarefa reaberta.');return;}
    const move=event.target.closest('[data-move-task]');
    if (move) { moveTask(move.dataset.moveTask,move.dataset.direction); return; }
    const remove=event.target.closest('[data-delete-task]');
    if (remove) { softDeleteTaskById(remove.dataset.deleteTask); return; }
    const edit=event.target.closest('[data-edit-task]');
    if (edit) { openTaskDialog(edit.dataset.editTask); return; }
    const add=event.target.closest('[data-add-date]');
    if (add) { openTaskDialog('',add.dataset.addDate); return; }
    const veryOverdue=event.target.closest('[data-open-very-overdue]');
    if(veryOverdue){event.preventDefault();event.stopPropagation();openDayDialog('very-overdue');return;}
    const openDay=event.target.closest('[data-open-day]');
    if (openDay) { openDayDialog(openDay.dataset.openDay); return; }
  }
  function openHomeAction(action) {
    if(action==='overdue'){setPage('tasks');openDayDialog('all-overdue');return;}
    if(action==='today'){setWeek(todayKey());setPage('tasks');openDayDialog(todayKey());return;}
    if(action==='planning'){setPage('tasks');togglePlannerSection('planning',true);}
  }
  function closeFloatingActionMenu() {
    if(!floatingActionMenu)return;
    floatingActionMenu.remove();floatingActionMenu=null;
  }
  function openFloatingActionMenu(details) {
    closeFloatingActionMenu();
    const source=details.querySelector('.task-menu-popover,.note-menu-popover'),summary=details.querySelector('summary');
    if(!source||!summary)return;
    const rect=summary.getBoundingClientRect(),host=details.closest('dialog[open]'),menu=document.createElement('div');
    menu.className=`floating-action-menu${host?' in-dialog':''}`;menu.innerHTML=source.innerHTML;menu.setAttribute('role','menu');
    (host||document.body).append(menu);
    menu.addEventListener('click',event=>{
      const action=event.target.closest('button'); if(!action)return;
      event.preventDefault();event.stopPropagation();
      if(action.matches('[data-reminder-snooze-toggle]')){handleReminderMenuAction(event);return;}
      if(action.matches('[data-reminder-snooze],[data-reminder-complete],[data-google-task-done],[data-google-task-edit],[data-google-task-delete],[data-google-task-id]')){handleReminderMenuAction(event);handleGoogleTaskDone(event);closeFloatingActionMenu();return;}
      if(action.matches('[data-edit-task],[data-toggle-complete-task],[data-move-task],[data-delete-task],[data-quick-reminder]'))handleTaskClick(event);
      else handleNotesClick(event);
      closeFloatingActionMenu();
    });
    const width=menu.offsetWidth,height=menu.offsetHeight;
    if(host){
      const box=host.getBoundingClientRect(),maxLeft=Math.max(8,host.clientWidth-width-8),maxTop=Math.max(8,host.clientHeight-height-8);
      let left=rect.right-box.left-host.clientLeft-width;
      if(left<8)left=rect.left-box.left-host.clientLeft;
      let top=rect.bottom-box.top-host.clientTop+host.scrollTop+5;
      if(top>maxTop)top=rect.top-box.top-host.clientTop+host.scrollTop-height-5;
      menu.style.left=`${Math.max(8,Math.min(left,maxLeft))+host.scrollLeft}px`;
      menu.style.top=`${Math.max(8,Math.min(top,maxTop))+host.scrollTop}px`;
    }else{
      const left=Math.max(8,Math.min(rect.right-width,window.innerWidth-width-8));
      let top=rect.bottom+5;if(top+height>window.innerHeight-8)top=rect.top-height-5;
      menu.style.left=`${left}px`;menu.style.top=`${Math.max(8,Math.min(top,window.innerHeight-height-8))}px`;
    }
    floatingActionMenu=menu;requestAnimationFrame(()=>menu.querySelector('button')?.focus());
  }
  function captureActionMenuClick(event) {
    const summary=event.target.closest('.task-menu>summary,.note-menu>summary');
    if(summary){event.preventDefault();event.stopPropagation();openFloatingActionMenu(summary.parentElement);return;}
    if(floatingActionMenu&&!event.target.closest('.floating-action-menu'))closeFloatingActionMenu();
  }
  function handleDragStart(event) {
    if(event.target.closest('[data-reminder-handle]'))return;
    const card=event.target.closest('.task-card[data-task-id],.dashboard-open-row[data-dashboard-open-task]');
    if (!card || event.target.closest('.task-menu')) { event.preventDefault(); return; }
    const taskId=card.dataset.taskId||card.dataset.dashboardOpenTask;const task=tasks.find(item=>item.id===taskId && !item.deletedAt && (!item.completedAt||card.closest('#kanbanBoard,#kanbanColumnDialog')));
    if (!task) { event.preventDefault(); return; }
    dragTaskId=task.id;dragTaskFromMyDay=Boolean(card.closest('.my-day-task'));card.classList.add('is-dragging');
    if (event.dataTransfer) { event.dataTransfer.effectAllowed='move'; event.dataTransfer.setData('text/plain',dragTaskId); }
  }
  function clearDropStyles() { document.querySelectorAll('.drop-active,.is-dragging').forEach(node=>node.classList.remove('drop-active','is-dragging')); }
  function handleDragOver(event) {
    if (!dragTaskId) return;
    const targetCard=event.target.closest('.task-card[data-task-id],.dashboard-open-row[data-dashboard-open-task]');
    const destination=event.target.closest('[data-my-day-drop],.kanban-column[data-kanban-column],.day-column[data-date],.day-column[data-kind="overdue"],.week-drop-zone [data-week-drop],#planningPanel,#planningBtn,#completedPanel,#completedBtn,#dayDialogList');
    if(!targetCard&&!destination)return;
    event.preventDefault();(targetCard||destination)?.classList.add('drop-active');
  }
  function performTaskDrop(id,target,fromMyDay=false) {
    if(!target)return;
    const targetCard=target.closest('.task-card[data-task-id],.dashboard-open-row[data-dashboard-open-task]'),myDay=target.closest('[data-my-day-drop]'),completed=target.closest('#completedPanel,#completedList,#completedBtn'),kanbanLane=target.closest('.kanban-column[data-kanban-column]'),day=target.closest('.day-column[data-date]'),overdueColumn=target.closest('.day-column[data-kind="overdue"]'),planning=target.closest('#planningPanel,#planningList,#planningBtn'),dayList=target.closest('#dayDialogList'),weekAction=target.closest('[data-week-drop]');
    if(weekAction){const task=tasks.find(item=>item.id===String(id)&&!item.deletedAt&&!item.completedAt);if(!task)return;if(weekAction.dataset.weekDrop==='remove-date'){appendTaskToBucket(id,'');showToast('Data de vencimento removida.');}else if(weekAction.dataset.weekDrop==='next-week'){const nextMonday=addDays(weekStart,7);appendTaskToBucket(id,nextMonday);showToast(`Data alterada para segunda-feira, ${formatDate(nextMonday,{day:'2-digit',month:'2-digit'})}.`);}else if(weekAction.dataset.weekDrop==='plan-date'){openTaskDialog(task.id);requestAnimationFrame(()=>{const input=$('executionDate');input?.focus();try{input?.showPicker?.();}catch{input?.click();}});}return;}
    if(myDay){setMyDayTask(id,targetCard?.dataset.taskId||'');return;}
    if(fromMyDay&&!kanbanLane){removeMyDayTask(id);return;}
    if(kanbanLane){const state=kanbanLane.dataset.kanbanColumn;if(!['todo','doing','blocked','done'].includes(state))return;const task=tasks.find(item=>item.id===String(id)&&!item.deletedAt),targetId=targetCard?.dataset.taskId||'';if(state==='done'&&target.closest('#kanbanColumnDialog')){if(task&&!task.completedAt){openKanbanTaskCompletionConfirm(task.id);$('kanbanCompletionConfirmBtn').dataset.kanbanReturnDialog='done';}return;}if(state==='todo'&&target.closest('#kanbanColumnDialog')&&targetId&&String(userSettings.taskWorkFolderIds?.[id]||'')!==String(userSettings.taskWorkFolderIds?.[targetId]||'')){const folderId=String(userSettings.taskWorkFolderIds?.[targetId]||'');userSettings.taskWorkFolderIds={...(userSettings.taskWorkFolderIds||{})};if(folderId)userSettings.taskWorkFolderIds[id]=folderId;else delete userSettings.taskWorkFolderIds[id];saveUserSettings();}if(fromMyDay){removeMyDayTask(id);}if(task&&!task.completedAt&&getKanbanState(task)===state){if(targetId&&targetId!==id){reorderKanbanLaneBefore(id,targetId,state);return;}if(!targetId){reorderKanbanLaneBefore(id,'',state);return;}}finishKanbanDrop(id,state);return;}
    if(completed){const task=tasks.find(item=>item.id===String(id)&&!item.deletedAt&&!item.completedAt);if(task){const nextDate=toggleComplete(id,true);showTaskCompletionToast(nextDate);}return;}
    if(overdueColumn||dayList&&activeDayKind==='all-overdue')reorderOverdueTaskBefore(id,targetCard?.dataset.taskId||'');
    else if(targetCard)reorderTaskBefore(id,targetCard.dataset.taskId||targetCard.dataset.dashboardOpenTask);
    else if(day)appendTaskToBucket(id,day.dataset.date);
    else if(planning)appendTaskToBucket(id,'');
    else if(dayList&&activeDayKind==='day')appendTaskToBucket(id,activeDayDate);
  }
  function handleDrop(event) {
    if(!dragTaskId)return;
    const id=dragTaskId,fromMyDay=dragTaskFromMyDay;dragTaskId='';dragTaskFromMyDay=false;clearDropStyles();
    if(!event.target.closest('.task-card[data-task-id],.dashboard-open-row[data-dashboard-open-task],[data-my-day-drop],.kanban-column[data-kanban-column],.day-column[data-date],.day-column[data-kind="overdue"],.week-drop-zone [data-week-drop],#planningPanel,#planningBtn,#completedPanel,#completedBtn,#dayDialogList'))return;
    event.preventDefault();performTaskDrop(id,event.target,fromMyDay);
  }
  function handleDragEnd() { dragTaskId='';dragTaskFromMyDay=false;clearDropStyles(); }
  function handleNotesClick(event) {
    if(event.target.closest('[data-touch-drag-note]')){event.preventDefault();return;}
    if(event.target.closest('a'))return;
    const lock=event.target.closest('[data-lock-note]');if(lock){requestPrivateMove(lock.dataset.lockNote);return;}
    const pin=event.target.closest('[data-pin-note]');if(pin){toggleNotePin(pin.dataset.pinNote);return;}
    const archive=event.target.closest('[data-archive-note]');if(archive){toggleNoteArchive(archive.dataset.archiveNote);return;}
    const duplicate=event.target.closest('[data-duplicate-note]');if(duplicate){duplicateNote(duplicate.dataset.duplicateNote);return;}
    const move=event.target.closest('[data-move-note]');
    if (move) { moveNote(move.dataset.moveNote,move.dataset.direction); return; }
    const remove=event.target.closest('[data-delete-note]');
    if (remove) { deleteNote(remove.dataset.deleteNote); return; }
    const edit=event.target.closest('[data-edit-note]');
    if (edit) { openNoteDialog(edit.dataset.editNote); return; }
    if (event.target.closest('.note-menu')) return;
    const card=event.target.closest('[data-note-card]');
    if (card) openNoteDialog(card.dataset.noteCard);
  }
  function handleNoteKey(event) {
    if ((event.key==='Enter'||event.key===' ')&&!event.target.closest('button,summary')) { const card=event.target.closest('[data-note-card]'); if(card){event.preventDefault();openNoteDialog(card.dataset.noteCard);} }
  }
  function handleNoteDragStart(event) {
    const card=event.target.closest('.note-card[data-note-id]');
    if (!card||event.target.closest('button,summary')) { event.preventDefault(); return; }
    noteDragId=card.dataset.noteId; card.classList.add('is-dragging');
    if (event.dataTransfer) {event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',noteDragId);}
  }
  function moveNote(noteId,direction) {
    const source=notes.find(note=>note.id===String(noteId)&&!note.deletedAt);if(!source)return;
    const list=notes.filter(note=>!note.deletedAt&&Boolean(note.isPinned)===Boolean(source.isPinned)).sort(noteOrder),index=list.findIndex(note=>note.id===source.id),target=index+(direction==='up'?-1:1);
    if(index<0||target<0||target>=list.length)return;
    [list[index],list[target]]=[list[target],list[index]];
    list.forEach((note,i)=>{note.sortOrder=i;note.updatedAt=nowISO();});saveNotes();
  }
  function reorderNoteBefore(sourceId,targetId) {
    if(sourceId===targetId)return;
    const source=notes.find(note=>note.id===sourceId&&!note.deletedAt),target=notes.find(note=>note.id===targetId&&!note.deletedAt);
    if(!source||!target||Boolean(source.isPinned)!==Boolean(target.isPinned))return;
    const list=notes.filter(note=>!note.deletedAt&&Boolean(note.isPinned)===Boolean(source.isPinned)).sort(noteOrder),from=list.findIndex(note=>note.id===sourceId),to=list.findIndex(note=>note.id===targetId);
    if(from<0||to<0)return;
    list.splice(to,0,list.splice(from,1)[0]);list.forEach((note,i)=>{note.sortOrder=i;note.updatedAt=nowISO();});saveNotes();
  }
  function handleNoteDragOver(event) {
    if(!noteDragId)return;
    const target=event.target.closest('.note-card[data-note-id]'); if(target){event.preventDefault();target.classList.add('drop-active');}
  }
  function handleNoteDrop(event) {
    if(!noteDragId)return;
    const target=event.target.closest('.note-card[data-note-id]'), source=noteDragId; noteDragId=''; clearDropStyles();
    if(target){event.preventDefault();reorderNoteBefore(source,target.dataset.noteId);}
  }
  function updateDragHighlight(drag,target) {
    document.querySelectorAll('.drop-active').forEach(node=>node.classList.remove('drop-active'));
    if(!target)return;
    let destination;
    if(drag.kind==='task')destination=target.closest('.task-card[data-task-id],.dashboard-open-row[data-dashboard-open-task],[data-my-day-drop],.kanban-column[data-kanban-column],.day-column[data-date],.day-column[data-kind="overdue"],.week-drop-zone [data-week-drop],#planningPanel,#planningBtn,#completedPanel,#completedBtn,#dayDialogList');
    else if(drag.kind==='checklist'){
      const sourceGroup=drag.card.closest('[data-task-checklist-group]'),targetGroup=target.closest('[data-task-checklist-group]');
      if(sourceGroup&&targetGroup&&sourceGroup.dataset.taskChecklistGroup===targetGroup.dataset.taskChecklistGroup)destination=target.closest('[data-task-checklist-row]')||targetGroup;
    }else destination=target.closest('.note-card[data-note-id]');
    if(destination&&destination!==drag.card)destination.classList.add('drop-active');
  }
  function finishDragAt(drag,target,cancel=false,clientY=0) {
    if(pointerDrag!==drag)return;
    pointerDrag=null;drag.card.classList.remove('is-dragging');
    if(drag.wasDraggable!==null)drag.card.setAttribute('draggable',drag.wasDraggable);
    document.querySelectorAll('.drop-active').forEach(node=>node.classList.remove('drop-active'));
    if(cancel||!target)return;
    if(drag.kind==='task')performTaskDrop(drag.id,target,Boolean(drag.card.closest('.my-day-task')));
    else if(drag.kind==='checklist')reorderTaskChecklist(drag.id,target,clientY);
    else {const note=target.closest('.note-card[data-note-id]');if(note)reorderNoteBefore(drag.id,note.dataset.noteId);}
  }
  function startPointerDrag(event) {
    if(event.pointerType==='mouse'||event.pointerType==='touch'||event.button!==0||pointerDrag)return;
    const taskHandle=event.target.closest('[data-touch-drag-task]'),noteHandle=event.target.closest('[data-touch-drag-note]'),checklistHandle=event.target.closest('[data-task-checklist-drag]');
    if(!taskHandle&&!noteHandle&&!checklistHandle)return;
    const kind=taskHandle?'task':noteHandle?'note':'checklist',card=taskHandle?taskHandle.closest('.task-card[data-task-id],.dashboard-open-row[data-dashboard-open-task]'):noteHandle?noteHandle.closest('.note-card[data-note-id]'):checklistHandle.closest('[data-task-checklist-row]');
    if(!card)return;
    event.preventDefault();pointerDrag={kind,id:taskHandle?(taskHandle.dataset.touchDragTask||card.dataset.dashboardOpenTask||card.dataset.taskId):noteHandle?noteHandle.dataset.touchDragNote:card.dataset.checklistId,pointerId:event.pointerId,source:'pointer',card,wasDraggable:card.getAttribute('draggable')};
    card.setAttribute('draggable','false');card.classList.add('is-dragging');try{event.target.setPointerCapture(event.pointerId);}catch{}
  }
  function movePointerDrag(event) {
    if(!pointerDrag||pointerDrag.source!=='pointer'||event.pointerId!==pointerDrag.pointerId)return;
    event.preventDefault();updateDragHighlight(pointerDrag,document.elementFromPoint(event.clientX,event.clientY));
  }
  function finishPointerDrag(event,cancel=false) {
    if(!pointerDrag||pointerDrag.source!=='pointer'||event.pointerId!==pointerDrag.pointerId)return;
    finishDragAt(pointerDrag,document.elementFromPoint(event.clientX,event.clientY),cancel,event.clientY);
  }
  function cancelPendingTouchDrag(){
    if(!touchDragPending)return;
    clearTimeout(touchDragPending.timer);touchDragPending.handle.classList.remove('drag-armed');
    if(touchDragPending.wasDraggable!==null)touchDragPending.card.setAttribute('draggable',touchDragPending.wasDraggable);
    touchDragPending=null;
  }
  function startTouchDrag(event) {
    if(pointerDrag||touchDragPending||event.touches?.length!==1)return;
    const taskHandle=event.target.closest('[data-touch-drag-task]'),noteHandle=event.target.closest('[data-touch-drag-note]'),checklistHandle=event.target.closest('[data-task-checklist-drag]'),touch=event.changedTouches?.[0];
    if((!taskHandle&&!noteHandle&&!checklistHandle)||!touch)return;
    const kind=taskHandle?'task':noteHandle?'note':'checklist',handle=taskHandle||noteHandle||checklistHandle,card=taskHandle?taskHandle.closest('.task-card[data-task-id],.dashboard-open-row[data-dashboard-open-task]'):noteHandle?noteHandle.closest('.note-card[data-note-id]'):checklistHandle.closest('[data-task-checklist-row]');
    if(!card)return;
    const pending={kind,handle,card,id:taskHandle?(taskHandle.dataset.touchDragTask||card.dataset.dashboardOpenTask||card.dataset.taskId):noteHandle?noteHandle.dataset.touchDragNote:card.dataset.checklistId,touchId:touch.identifier,startX:touch.clientX,startY:touch.clientY,wasDraggable:card.getAttribute('draggable')};
    // Disable native HTML5 touch dragging immediately; the custom long-press path owns the gesture.
    card.setAttribute('draggable','false');
    pending.timer=setTimeout(()=>{
      if(touchDragPending!==pending)return;
      touchDragPending=null;handle.classList.remove('drag-armed');
      pointerDrag={...pending,source:'touch',lastX:pending.startX,lastY:pending.startY,autoScrollFrame:0};
      card.setAttribute('draggable','false');card.classList.add('is-dragging');
      pointerDrag.autoScrollFrame=requestAnimationFrame(function autoScrollTouchDrag(){
        const drag=pointerDrag;if(!drag||drag.source!=='touch')return;
        const edge=78,speed=8;
        if(drag.lastY<edge)window.scrollBy(0,-speed);else if(drag.lastY>window.innerHeight-edge)window.scrollBy(0,speed);
        updateDragHighlight(drag,document.elementFromPoint(drag.lastX,drag.lastY));
        drag.autoScrollFrame=requestAnimationFrame(autoScrollTouchDrag);
      });
    },240);
    touchDragPending=pending;handle.classList.add('drag-armed');
  }
  function moveTouchDrag(event) {
    const pending=touchDragPending;
    if(pending){
      const touch=Array.from(event.changedTouches||[]).find(item=>item.identifier===pending.touchId)||Array.from(event.touches||[]).find(item=>item.identifier===pending.touchId);
      if(touch&&Math.hypot(touch.clientX-pending.startX,touch.clientY-pending.startY)>10)cancelPendingTouchDrag();
      return;
    }
    if(!pointerDrag||pointerDrag.source!=='touch')return;
    const touch=Array.from(event.changedTouches||[]).find(item=>item.identifier===pointerDrag.touchId)||Array.from(event.touches||[]).find(item=>item.identifier===pointerDrag.touchId);
    if(!touch)return;event.preventDefault();pointerDrag.lastX=touch.clientX;pointerDrag.lastY=touch.clientY;updateDragHighlight(pointerDrag,document.elementFromPoint(touch.clientX,touch.clientY));
  }
  function finishTouchDrag(event,cancel=false) {
    if(touchDragPending){cancelPendingTouchDrag();return;}
    if(!pointerDrag||pointerDrag.source!=='touch')return;
    const drag=pointerDrag,touch=Array.from(event.changedTouches||[]).find(item=>item.identifier===drag.touchId);
    if(drag.autoScrollFrame)cancelAnimationFrame(drag.autoScrollFrame);
    finishDragAt(drag,touch?document.elementFromPoint(touch.clientX,touch.clientY):null,cancel,touch?.clientY||0);
  }
  function renderNoteTagChoices(selected=[]) {
    $('noteTagChoices').innerHTML=tags.filter(tag=>!tag.deletedAt).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(tag=>`<label class="note-tag-choice"><input type="checkbox" value="${escapeHTML(tag.id)}" ${selected.includes(tag.id)?'checked':''}><span class="tag-dot" style="--tag-color:${tag.color}" aria-hidden="true"></span><span>${escapeHTML(tag.name)}</span></label>`).join('');
  }
  function openNoteDialog(noteId='') {
    noteDialogDirty=false;lastNoteCtrlEnterAt=0;
    const note=noteId ? notes.find(item=>item.id===String(noteId) && !item.deletedAt) : null;
    $('noteForm').reset();$('noteId').value=note?.id || '';
    $('noteDialogTitle').textContent=note?'Editar nota':'Nova nota';
    $('deleteNoteBtn').classList.toggle('hidden',!note);
    $('lockNoteBtn').classList.toggle('hidden',!note);
    $('noteTitle').value=note?.title || ''; $('noteContent').value=note?.content || '';if($('noteContentEditor'))$('noteContentEditor').innerHTML=markdownToRichNote(note?.content||'');
    renderNoteTagChoices(note?.tagIds||[]);void renderDriveAttachments('note',note?.id||'');$('noteTagsToggle').textContent=`＋ TAGS${(note?.tagIds||[]).length?` (${note.tagIds.length})`:''}`;$('noteTagsToggle').setAttribute('aria-expanded','false');$('noteNewTagRow').hidden=true;$('noteNewTagToggle').hidden=false;$('noteNewTagToggle').setAttribute('aria-expanded','false');$('noteTagMessage').textContent='';renderLinkInputs('noteLinksList',noteLinks(note));
    showAppDialog($('noteDialog'));
  }
  function saveNote(event,close=true) {
    event?.preventDefault?.();
    const content=$('noteContent').value.trim(),title=$('noteTitle').value.trim(),linkResult=collectNoteLinks('noteLinksList'),links=linkResult.links,link=links[0]||'';
    if(linkResult.invalid){showToast('Confira o endereço de cada link.');return false;}
    if (!title&&!content&&!links.length) { showToast('Preencha o título, o conteúdo ou adicione pelo menos um link.');return false; }
    const tagIds=Array.from($('noteTagChoices').querySelectorAll('input:checked')).map(input=>input.value);
    const id=$('noteId').value, now=nowISO(), note=id?notes.find(item=>item.id===id&&!item.deletedAt):null,savedId=note?.id||makeId();
    if (note) { note.title=title;note.content=content;note.link=link;note.links=links;note.tagIds=tagIds;note.updatedAt=now; }
    else notes.unshift({id:savedId,title,content,link,links,isPinned:false,tagIds,sortOrder:Math.min(-1,...notes.map(item=>Number(item.sortOrder)||0)),createdAt:now,updatedAt:now,deletedAt:null});
    $('noteId').value=savedId;void renderDriveAttachments('note',savedId);
    if(!close)$('noteDialogTitle').textContent='Editar nota';
    noteDialogDirty=false;if(close)$('noteDialog').close();saveNotes();showToast(close?'Nota salva.':note?'Nota atualizada.':'Nota adicionada.',close?3000:2600);return true;
  }
  function handlePopupKeyboard(event,kind) {
    if(kind==='note'&&event.target.id==='noteContent'){
      const format=noteFormatShortcut(event);if(format){event.preventDefault();applyNoteFormat('noteContent',format);return;}
    }
    if(event.key!=='Enter')return;
    const titleId=kind==='task'?'taskTitle':'noteTitle',contentId=kind==='task'?'taskContent':'noteContent';
    if(!(event.ctrlKey||event.metaKey)){
      if(event.target.id===titleId){event.preventDefault();$(contentId).focus();}
      return;
    }
    event.preventDefault();
    const now=Date.now(),last=kind==='task'?lastTaskCtrlEnterAt:lastNoteCtrlEnterAt,close=last>0&&now-last<=500;
    const saved=kind==='task'?saveTaskFromForm({preventDefault(){}},close):saveNote({preventDefault(){}},close);
    if(kind==='task')lastTaskCtrlEnterAt=saved?(close?0:now):0;
    else lastNoteCtrlEnterAt=saved?(close?0:now):0;
    if(saved)showToast(close?(kind==='task'?'Tarefa salva.':'Nota salva.'):'Salvo. Ctrl+Enter novamente em até 500 ms para fechar.',close?3000:2600);
  }
  function duplicateNote(noteId) {
    const source=notes.find(item=>item.id===String(noteId)&&!item.deletedAt);if(!source)return;
    const now=nowISO(),title=source.title?`${source.title.slice(0,132)} (cópia)`:'';
    const links=noteLinks(source);notes.unshift({id:makeId(),title,content:source.content,link:links[0]||'',links,isPinned:false,tagIds:[...(source.tagIds||[])],sortOrder:Math.min(-1,...notes.filter(item=>!item.deletedAt&&!item.isPinned).map(item=>Number(item.sortOrder)||0))-1,createdAt:now,updatedAt:now,deletedAt:null});
    saveNotes();showToast('Nota duplicada.');
  }
  function deleteNote(noteId) {
    const note=notes.find(item=>item.id===String(noteId) && !item.deletedAt);
    if (!note || !window.confirm(`Excluir a nota “${note.title || 'Nota sem título'}”?`)) return;
    note.deletedAt=nowISO(); note.updatedAt=note.deletedAt; saveNotes(); showToast('Nota excluída.');
  }
  function softDeleteNoteFromDialog() {
    const id=$('noteId').value;
    const note=notes.find(item=>item.id===id && !item.deletedAt);
    if (!note || !window.confirm(`Excluir a nota “${note.title || 'Nota sem título'}”?`)) return;
    note.deletedAt=nowISO(); note.updatedAt=note.deletedAt; $('noteDialog').close(); saveNotes(); showToast('Nota excluída.');
  }
  function setAuthMessage(message,isError=false) {
    authMessage=String(message || '');
    $('authMessage').textContent=authMessage;
    $('authMessage').classList.toggle('error',isError);
  }
  function updateAuthUI() {
    const connected=Boolean(session?.access_token && session?.user?.id);
    $('authStatus').textContent=connected ? (realtimeConnected?`Conectado ao vivo · ${session.user.email||'sua conta'}`:(syncStatus || `Conectado como ${session.user.email || 'sua conta'}`)) : 'Modo local';
    $('authFields').classList.toggle('hidden',connected);
    $('loginBtn').classList.toggle('hidden',connected);
    $('signupBtn').classList.toggle('hidden',connected);
    $('logoutBtn').classList.toggle('hidden',!connected);
    $('syncNowBtn').classList.toggle('hidden',!connected);
    $('loginBtn').disabled=authBusy || !CLOUD_READY;
    $('signupBtn').disabled=authBusy || !CLOUD_READY;
    $('syncNowBtn').disabled=authBusy || !connected;
    $('logoutBtn').disabled=authBusy || !connected;

    if (!CLOUD_READY) setAuthMessage('Login indisponível: falta a configuração pública do Supabase.',true);
    else if (!authMessage && !connected) setAuthMessage('Entre para sincronizar entre dispositivos. Sem login, os dados ficam neste aparelho.');
  }
  async function parseResponse(response) {
    const text=await response.text();
    let data=null;
    try { data=text ? JSON.parse(text) : null; } catch { data=text; }
    if (!response.ok) {
      const message=data?.msg || data?.message || data?.error_description || data?.error || `Erro ${response.status}`;
      const error=new Error(String(message)); error.status=response.status;error.code=data?.code||'';error.details=data?.details||'';error.hint=data?.hint||'';throw error;
    }
    return data;
  }
  function authHeaders(extra={}) { return { apikey:CLOUD.publishableKey,'Content-Type':'application/json',...extra }; }
  async function authRequest(path,payload,method='POST') {
    const response=await fetch(`${CLOUD.url}/auth/v1/${path}`,{method,headers:authHeaders(),body:payload ? JSON.stringify(payload) : undefined});
    return parseResponse(response);
  }
  function storeSession(data) {
    if (!data?.access_token || !data?.refresh_token) throw new Error('O login não retornou uma sessão. Tente novamente.');
    session={access_token:data.access_token,refresh_token:data.refresh_token,expires_at:Date.now()+(Number(data.expires_in)||3600)*1000,user:data.user || session?.user || null};
    localStorage.setItem(SESSION_KEY,JSON.stringify(session));
  }
  async function refreshSessionUnlocked(refreshTokenAtRequest) {
    const stored=readStored(SESSION_KEY,null);
    if(stored?.user?.id&&stored.user.id===session?.user?.id&&stored.refresh_token&&stored.refresh_token!==refreshTokenAtRequest&&stored.expires_at>Date.now()+60000){
      session=stored;
      if(realtimeClient&&session.access_token)realtimeClient.realtime.setAuth(session.access_token);
      return;
    }
    if(session?.refresh_token&&session.refresh_token!==refreshTokenAtRequest&&session.expires_at>Date.now()+60000){
      if(realtimeClient&&session.access_token)realtimeClient.realtime.setAuth(session.access_token);
      return;
    }
    if(stored?.user?.id&&stored.user.id===session?.user?.id&&stored.refresh_token&&stored.refresh_token!==session.refresh_token){session=stored;}
    if (!session?.refresh_token) throw new Error('Sessão expirada. Entre novamente.');
    try {
      const data=await authRequest('token?grant_type=refresh_token',{refresh_token:session.refresh_token});
      storeSession(data);if(realtimeClient&&session?.access_token)realtimeClient.realtime.setAuth(session.access_token);
    } catch(error) {
      const message=String(error?.message||'');
      if(/invalid refresh token.*already used|refresh token.*already used/i.test(message)){
        const until=Date.now()+2500;
        while(Date.now()<until){
          await new Promise(resolve=>setTimeout(resolve,100));
          const latest=readStored(SESSION_KEY,null);
          if(latest?.user?.id&&latest.user.id===session?.user?.id&&latest.refresh_token&&latest.refresh_token!==session.refresh_token){
            session=latest;
            if(session.expires_at&&Date.now()<session.expires_at-60000){if(realtimeClient&&session.access_token)realtimeClient.realtime.setAuth(session.access_token);return;}
            break;
          }
        }
      }
      if(/invalid refresh token.*already used|refresh token.*already used/i.test(message)){
        const latest=readStored(SESSION_KEY,null);
        if(latest?.user?.id&&latest.user.id===session?.user?.id&&latest.refresh_token&&latest.refresh_token!==session.refresh_token&&latest.expires_at>Date.now()+60000){
          session=latest;if(realtimeClient&&session.access_token)realtimeClient.realtime.setAuth(session.access_token);return;
        }
        stopRealtimeSync();session=null;
        try{if(!latest?.refresh_token||latest.refresh_token===refreshTokenAtRequest)localStorage.removeItem(SESSION_KEY);}catch{}
        syncStatus='';
        setAuthMessage('A sessão salva neste PC já foi usada e não pode ser renovada. Entre novamente para sincronizar; seus dados locais foram mantidos.',true);
        updateAuthUI();
      }
      throw error;
    }
  }
  async function refreshSession() {
    if(!session?.refresh_token)throw new Error('Sessão expirada. Entre novamente.');
    const refreshTokenAtRequest=session.refresh_token;
    if(navigator.locks?.request){
      return navigator.locks.request(SESSION_REFRESH_LOCK,{mode:'exclusive'},()=>refreshSessionUnlocked(refreshTokenAtRequest));
    }
    const lockKey=`${SESSION_KEY}.refresh-lock`,owner=makeId(),deadline=Date.now()+12000;
    while(Date.now()<deadline){
      let lock=null;try{lock=JSON.parse(localStorage.getItem(lockKey)||'null');}catch{}
      if(!lock||Number(lock.expiresAt)<Date.now()){
        try{
          localStorage.setItem(lockKey,JSON.stringify({owner,expiresAt:Date.now()+30000}));
          const check=JSON.parse(localStorage.getItem(lockKey)||'null');
          if(check?.owner===owner){
            try{
              const latest=readStored(SESSION_KEY,null);
              if(latest?.user?.id&&latest.user.id===session?.user?.id&&latest.refresh_token&&latest.refresh_token!==refreshTokenAtRequest&&latest.expires_at>Date.now()+60000){session=latest;if(realtimeClient&&session.access_token)realtimeClient.realtime.setAuth(session.access_token);return;}
              return await refreshSessionUnlocked(refreshTokenAtRequest);
            }
            finally{try{const current=JSON.parse(localStorage.getItem(lockKey)||'null');if(current?.owner===owner)localStorage.removeItem(lockKey);}catch{}}
          }
        }catch{}
      }
      await new Promise(resolve=>setTimeout(resolve,80+Math.floor(Math.random()*100)));
      const latest=readStored(SESSION_KEY,null);
      if(latest?.user?.id&&latest.user.id===session?.user?.id&&latest.refresh_token&&latest.refresh_token!==session.refresh_token&&latest.expires_at>Date.now()+60000){
        session=latest;if(realtimeClient&&session.access_token)realtimeClient.realtime.setAuth(session.access_token);return;
      }
    }
    throw new Error('A renovação da sessão já está acontecendo em outra janela. Aguarde alguns segundos e tente novamente.');
  }
  async function ensureSession() {
    if (!session?.access_token) throw new Error('Entre na sua conta para sincronizar.');
    if (!session.expires_at || Date.now()>session.expires_at-60000) await refreshSession();
  }
  async function getCurrentUser() {
    await ensureSession();
    let response=await fetch(`${CLOUD.url}/auth/v1/user`,{headers:authHeaders({Authorization:`Bearer ${session.access_token}`})});
    if (response.status===401) { await refreshSession(); response=await fetch(`${CLOUD.url}/auth/v1/user`,{headers:authHeaders({Authorization:`Bearer ${session.access_token}`})}); }
    return parseResponse(response);
  }
  async function cloudRequest(path,options={}) {
    await ensureSession();
    let response=await fetch(`${CLOUD.url}/rest/v1/${path}`,{...options,headers:authHeaders({Authorization:`Bearer ${session.access_token}`,...(options.headers||{})})});
    if (response.status===401) { await refreshSession(); response=await fetch(`${CLOUD.url}/rest/v1/${path}`,{...options,headers:authHeaders({Authorization:`Bearer ${session.access_token}`,...(options.headers||{})})}); }
    return parseResponse(response);
  }
  async function fetchAll(path) {
    const all=[]; let offset=0;
    while (true) {
      const page=await cloudRequest(`${path}&limit=1000&offset=${offset}`);
      if (!Array.isArray(page)) throw new Error('Resposta de sincronização inválida.');
      all.push(...page);
      if (page.length<1000) return all;
      offset+=1000;
    }
  }
  async function syncFinanceCashboxState() {
    if(!session?.user?.id||!CLOUD_READY||!financeState.cashboxUpdatedAt)return false;
    const payload={cashbox_amount:financeState.cashboxAmount,cashbox_updated_at:financeState.cashboxUpdatedAt,updated_at:nowISO(),planner_version:1};
    const path=`nmm_finance_state?owner_id=eq.${encodeURIComponent(session.user.id)}`;
    const updated=await cloudRequest(path,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(payload)});
    if(Array.isArray(updated)&&updated.length)return true;
    await cloudRequest('nmm_finance_state?on_conflict=owner_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({owner_id:session.user.id,...payload})});
    return true;
  }
  function taskToRow(task) {
    return {id:task.id,owner_id:session.user.id,title:task.title,details:task.content||'',link_url:task.link||'',subtasks:normalizeTaskSubtasks(task.subtasks),status:'active',release_date:null,due_date:null,execution_date:task.executionDate,recurrence:task.recurrence||null,tag_id:task.tagId,sort_order:Number(task.sortOrder)||0,planner_version:1,estimate_minutes:60,reward:'',blocker:'',time_spent_seconds:0,created_at:task.createdAt,updated_at:task.updatedAt,completed_at:task.completedAt,completed_date:task.completedAt?dateKey(new Date(task.completedAt)):null,deleted_at:task.deletedAt};
  }
  function rowToTask(row) {
    return normalizeTask({id:row.id,title:row.title,content:row.details,link_url:row.link_url,subtasks:row.subtasks,tagId:row.tag_id,area:row.area,executionDate:row.execution_date,recurrence:row.recurrence,sortOrder:row.sort_order,createdAt:row.created_at,updatedAt:row.updated_at || row.created_at,completedAt:row.completed_at,deletedAt:row.deleted_at});
  }
  function tagToRow(tag) { return {owner_id:session.user.id,id:tag.id,name:tag.name,color:tag.color,created_at:tag.createdAt,updated_at:tag.updatedAt,deleted_at:tag.deletedAt,planner_version:1}; }
  function rowToTag(row) { return normalizeTag({id:row.id,name:row.name,color:row.color,createdAt:row.created_at,updatedAt:row.updated_at || row.created_at,deletedAt:row.deleted_at}); }
  function settingsToRow() { if(!session?.user?.id||String(session.user.id)!==householdBillScopeOwner||!householdBillScopeReady)throw new Error('Isolamento local das contas fixas não está pronto.');return {owner_id:session.user.id,data:userSettings,updated_at:userSettings.updatedAt,planner_version:1}; }
  function rowToSettings(row) { return normalizeUserSettings({...row.data,updatedAt:row.updated_at||row.data?.updatedAt}); }
  function privateVaultToRow() {
    if(!privateVault||privateVault.ownerId&&privateVault.ownerId!==session.user.id)return null;
    if(!privateVault.ownerId){privateVault.ownerId=session.user.id;localStorage.setItem(PRIVATE_VAULT_KEY,JSON.stringify(privateVault));}
    return {owner_id:session.user.id,salt:privateVault.salt,verifier_iv:privateVault.verifierIv,verifier_ciphertext:privateVault.verifierCiphertext,updated_at:privateVault.updatedAt,planner_version:1};
  }
  function rowToPrivateVault(row) { return normalizePrivateVault({salt:row.salt,verifierIv:row.verifier_iv,verifierCiphertext:row.verifier_ciphertext,ownerId:row.owner_id,updatedAt:row.updated_at}); }
  function privateRowToRow(row) { return {id:row.id,owner_id:session.user.id,iv:row.iv,ciphertext:row.ciphertext,created_at:row.createdAt,updated_at:row.updatedAt,deleted_at:row.deletedAt,planner_version:1}; }
  function rowToPrivateNote(row) { return normalizePrivateRow({id:row.id,iv:row.iv,ciphertext:row.ciphertext,created_at:row.created_at,updated_at:row.updated_at,deleted_at:row.deleted_at}); }
  function noteToRow(note) { const links=noteLinks(note);return {id:note.id,owner_id:session.user.id,title:note.title,content:note.content,link_url:links[0]||'',links,is_pinned:Boolean(note.isPinned),tag_ids:note.tagIds||[],sort_order:Number(note.sortOrder)||0,planner_version:1,created_at:note.createdAt,updated_at:note.updatedAt,deleted_at:note.deletedAt}; }
  function rowToNote(row) { return normalizeNote({id:row.id,title:row.title,content:row.content,link_url:row.link_url,links:row.links,is_pinned:row.is_pinned,tag_ids:row.tag_ids,sort_order:row.sort_order,createdAt:row.created_at,updatedAt:row.updated_at || row.created_at,deletedAt:row.deleted_at}); }
  function logToRow(log) { return {id:log.id,owner_id:session.user.id,content:log.isLocked?'🔒 Registro trancado':log.content,tag_id:log.tagId||null,is_locked:Boolean(log.isLocked),planner_version:1,created_at:log.createdAt,updated_at:log.updatedAt,deleted_at:log.deletedAt}; }
  function rowToLog(row) { return normalizeLog({id:row.id,content:row.content,tag_id:row.tag_id,is_locked:row.is_locked,created_at:row.created_at,updated_at:row.updated_at||row.created_at,deleted_at:row.deleted_at}); }
  function financeToRow(entry) { return {id:entry.id,owner_id:session.user.id,title:entry.title,direction:entry.kind,tag_id:entry.tagId||(entry.kind==='income'?FINANCE_ENTRY_TAG_ID:FINANCE_EXIT_TAG_ID),amount:entry.amount,movement_date:entry.date,status:entry.status,series_id:entry.seriesId||null,occurrence_number:entry.occurrenceNumber||null,installment_count:entry.installmentCount||null,recurrence:entry.recurrence||null,planner_version:1,created_at:entry.createdAt,updated_at:entry.updatedAt,deleted_at:entry.deletedAt}; }
  function rowToFinance(row) { return normalizeFinanceEntry({id:row.id,title:row.title,kind:row.direction,tag_id:row.tag_id,amount:row.amount,date:row.movement_date,status:row.status,series_id:row.series_id,occurrence_number:row.occurrence_number,installment_count:row.installment_count,recurrence:row.recurrence,created_at:row.created_at,updated_at:row.updated_at||row.created_at,deleted_at:row.deleted_at}); }
  function rowToFinanceState(row) { return normalizeFinanceState({account_balance:row.account_balance,balance_updated_at:row.balance_updated_at,cashbox_amount:row.cashbox_amount,cashbox_updated_at:row.cashbox_updated_at,updated_at:row.updated_at}); }
  function mergeById(local,remote) {
    const map=new Map();
    for (const item of [...remote,...local]) {
      const old=map.get(item.id);
      if (!old || Date.parse(item.updatedAt || item.createdAt || '')>=Date.parse(old.updatedAt || old.createdAt || '')) map.set(item.id,item);
    }
    return Array.from(map.values());
  }
  const REALTIME_TABLES=['nmm_tasks','nmm_notes','nmm_logs','nmm_finance_entries','nmm_finance_state','nmm_bank_transactions','nmm_tags','nmm_user_settings','nmm_private_vaults','nmm_private_notes'];
  function stopRealtimeSync(){if(realtimeRefreshTimer){clearTimeout(realtimeRefreshTimer);realtimeRefreshTimer=null;}if(realtimeReconnectTimer){clearTimeout(realtimeReconnectTimer);realtimeReconnectTimer=null;}realtimeConnected=false;if(realtimeChannel&&realtimeClient)void realtimeClient.removeChannel(realtimeChannel);realtimeChannel=null;realtimeClient=null;}
  function scheduleRealtimeRefresh(){if(!session?.user?.id||!realtimeClient)return;clearTimeout(realtimeRefreshTimer);realtimeRefreshTimer=setTimeout(()=>{realtimeRefreshTimer=null;void refreshRealtimeSnapshot();},180);}
  async function startRealtimeSync(){
    if(!session?.user?.id||!CLOUD_READY||!window.supabase?.createClient)return;
    if(realtimeClient&&realtimeChannel)return;
    if(realtimeReconnectTimer){clearTimeout(realtimeReconnectTimer);realtimeReconnectTimer=null;}
    stopRealtimeSync();const userId=String(session.user.id);
    try{
      realtimeClient=window.supabase.createClient(CLOUD.url,CLOUD.publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});realtimeClient.realtime.setAuth(session.access_token);
      let channel=realtimeClient.channel(`tnm-user-${userId}`);for(const table of REALTIME_TABLES)channel=channel.on('postgres_changes',{event:'*',schema:'public',table,filter:`owner_id=eq.${userId}`},scheduleRealtimeRefresh);
      realtimeChannel=channel.subscribe(status=>{if(status==='SUBSCRIBED'){realtimeConnected=true;syncStatus=`Conectado ao vivo · ${new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}`;updateAuthUI();}else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED'){realtimeConnected=false;updateAuthUI();if(session?.user?.id&&!realtimeReconnectTimer)realtimeReconnectTimer=setTimeout(()=>{realtimeReconnectTimer=null;stopRealtimeSync();if(session?.user?.id)void startRealtimeSync();},3000);}});
    }catch{stopRealtimeSync();}
  }
  async function refreshRealtimeSnapshot(){
    if(session?.user?.id&&String(session.user.id)!==householdBillScopeOwner)return false;
    if(realtimePullInFlight||!session?.user?.id||!CLOUD_READY||authBusy||taskDialogDirty||$('taskDialog')?.open||$('noteDialog')?.open||$('financeDialog')?.open){if(session?.user?.id)setTimeout(scheduleRealtimeRefresh,700);return false;}
    realtimePullInFlight=true;
    try{
      const [taskRows,noteRows,logRows,financeRows,stateRows,bankRows,tagRows,settingRows,vaultRows,privateRows]=await Promise.all([
        fetchAll(`nmm_tasks?select=*&planner_version=eq.1&created_at=gte.${encodeURIComponent(RESET_CUTOFF)}`),fetchAll(`nmm_notes?select=*&planner_version=eq.1&created_at=gte.${encodeURIComponent(RESET_CUTOFF)}`),fetchAll('nmm_logs?select=*&planner_version=eq.1'),fetchAll('nmm_finance_entries?select=*&planner_version=eq.1'),fetchAll('nmm_finance_state?select=*&planner_version=eq.1'),fetchAll(`nmm_bank_transactions?select=*&owner_id=eq.${encodeURIComponent(session.user.id)}&planner_version=eq.1`),fetchAll('nmm_tags?select=*&planner_version=eq.1'),fetchAll('nmm_user_settings?select=*&planner_version=eq.1'),fetchAll('nmm_private_vaults?select=*&planner_version=eq.1'),fetchAll('nmm_private_notes?select=*&planner_version=eq.1')
      ]);
      tasks=mergeById(tasks,taskRows.map(rowToTask).filter(Boolean)).map(normalizeTask).filter(Boolean);notes=mergeById(notes,noteRows.map(rowToNote).filter(Boolean)).map(normalizeNote).filter(Boolean);logs=mergeById(logs,logRows.map(rowToLog).filter(Boolean)).map(normalizeLog).filter(Boolean);finances=mergeById(finances,financeRows.map(rowToFinance).filter(Boolean)).map(normalizeFinanceEntry).filter(Boolean);tags=ensureDefaultTags(mergeById(tags,tagRows.map(rowToTag).filter(Boolean)).map(normalizeTag).filter(Boolean));prunePageFilters();
      const remoteStateRow=stateRows.find(row=>row.owner_id===session.user.id),remoteState=remoteStateRow?rowToFinanceState(remoteStateRow):null,localCashboxAt=Date.parse(financeState.cashboxUpdatedAt)||0,remoteCashboxAt=Date.parse(remoteState?.cashboxUpdatedAt||'')||0;
      if(remoteState)financeState=normalizeFinanceState({accountBalance:remoteState.accountBalance??financeState.accountBalance,balanceUpdatedAt:remoteState.balanceUpdatedAt||financeState.balanceUpdatedAt,cashboxAmount:remoteCashboxAt>=localCashboxAt?remoteState.cashboxAmount:financeState.cashboxAmount,cashboxUpdatedAt:remoteCashboxAt>=localCashboxAt?remoteState.cashboxUpdatedAt:financeState.cashboxUpdatedAt,updatedAt:remoteState.updatedAt||financeState.updatedAt});
      bankTransactions=mergeBankTransactions(bankTransactions,bankRows);
      const pendingBankLabels=bankTransactions.some(item=>item.displayName&&item.updatedAt&&(!bankRows.some(row=>row.transaction_key===item.transactionKey&&row.display_name===item.displayName)&&(Date.parse(item.updatedAt)||0)>=(Date.now()-5*60*1000)));if(pendingBankLabels)await syncLocalBankDisplayNames(bankRows);
      const remoteSettingsRow=settingRows.find(row=>row.owner_id===session.user.id),remoteSettings=remoteSettingsRow?rowToSettings(remoteSettingsRow):null;if(remoteSettings){if(!Object.prototype.hasOwnProperty.call(remoteSettingsRow.data&&typeof remoteSettingsRow.data==='object'?remoteSettingsRow.data:{},'householdBills'))remoteSettings.householdBills=normalizeHouseholdBills(userSettings.householdBills);const remoteWins=Date.parse(remoteSettings.updatedAt)>=Date.parse(userSettings.updatedAt||''),mergedEvents=mergeCalendarEventCompletions(userSettings.calendarEventCompletions,remoteSettings.calendarEventCompletions);userSettings=normalizeUserSettings({... (remoteWins?remoteSettings:userSettings),calendarEventCompletions:mergedEvents});applyTheme();if(JSON.stringify(mergedEvents)!==JSON.stringify(remoteSettings.calendarEventCompletions||{}))scheduleSync();}
      applyRemoteHouseholdBillScope(remoteSettingsRow);const remoteVaultRow=vaultRows.find(row=>row.owner_id===session.user.id),remoteVault=remoteVaultRow?rowToPrivateVault(remoteVaultRow):null;if(remoteVault&&(!privateVault||remoteVault.ownerId===session.user.id&&Date.parse(remoteVault.updatedAt)>=Date.parse(privateVault.updatedAt||'')))privateVault=remoteVault;
      privateCipherRows=mergeById(privateCipherRows,privateRows.map(rowToPrivateNote).filter(Boolean)).map(normalizePrivateRow).filter(Boolean);
      localStorage.setItem(TASKS_KEY,JSON.stringify(tasks));localStorage.setItem(NOTES_KEY,JSON.stringify(notes));localStorage.setItem(LOGS_KEY,JSON.stringify(logs));localStorage.setItem(FINANCE_KEY,JSON.stringify(finances));localStorage.setItem(FINANCE_STATE_KEY,JSON.stringify(financeState));localStorage.setItem(BANK_TRANSACTIONS_KEY,JSON.stringify(bankTransactions));localStorage.setItem(TAGS_KEY,JSON.stringify(tags));persistUserSettingsLocal();localStorage.setItem(PRIVATE_ROWS_KEY,JSON.stringify(privateCipherRows));if(privateVault)localStorage.setItem(PRIVATE_VAULT_KEY,JSON.stringify(privateVault));
      if(privateNotesUnlocked&&privateCryptoKey)setDecryptedVaultItems(await loadDecryptedPrivateNotes());renderAll();if($('financeSummaryDialog')?.open)renderFinanceSummaryDialog(financeSummaryDialogMonth);updateAuthUI();return true;
    }catch{return false;}finally{realtimePullInFlight=false;}
  }
  async function refreshFinanceCloudData() {
    if(!session?.user?.id||!CLOUD_READY)return false;
    try{
      const [financeRows,stateRows,bankRows]=await Promise.all([fetchAll('nmm_finance_entries?select=*&planner_version=eq.1'),fetchAll('nmm_finance_state?select=*&planner_version=eq.1'),fetchAll(`nmm_bank_transactions?select=*&owner_id=eq.${encodeURIComponent(session.user.id)}&planner_version=eq.1`)]);
      const remoteEntries=financeRows.map(rowToFinance).filter(Boolean),remoteRow=stateRows.find(row=>row.owner_id===session.user.id)||stateRows[0]||null,remoteState=remoteRow?rowToFinanceState(remoteRow):null,localState=normalizeFinanceState(financeState);
      bankTransactions=mergeBankTransactions(bankTransactions,bankRows);localStorage.setItem(BANK_TRANSACTIONS_KEY,JSON.stringify(bankTransactions));
      const localCashboxAt=Date.parse(localState.cashboxUpdatedAt)||0,remoteCashboxAt=Date.parse(remoteState?.cashboxUpdatedAt||'')||0,localCashboxIsNewer=localCashboxAt>remoteCashboxAt;
      finances=mergeById(finances,remoteEntries).map(normalizeFinanceEntry).filter(Boolean);
      financeState=normalizeFinanceState({accountBalance:remoteState?.accountBalance??localState.accountBalance,balanceUpdatedAt:remoteState?.balanceUpdatedAt||localState.balanceUpdatedAt,cashboxAmount:localCashboxIsNewer?localState.cashboxAmount:(remoteState?remoteState.cashboxAmount:localState.cashboxAmount),cashboxUpdatedAt:localCashboxIsNewer?localState.cashboxUpdatedAt:(remoteState?remoteState.cashboxUpdatedAt:localState.cashboxUpdatedAt),updatedAt:remoteState?.updatedAt||localState.updatedAt});
      localStorage.setItem(FINANCE_KEY,JSON.stringify(finances));localStorage.setItem(FINANCE_STATE_KEY,JSON.stringify(financeState));
      if(localCashboxIsNewer)await syncFinanceCashboxState();
      renderFinancePage();renderDashboard();return true;
    }catch{return false;}
  }
  async function loadCloudData() {
    if(!session?.user?.id)return false;
    activateHouseholdBillScope(session.user.id);
    if(String(session.user.id)!==householdBillScopeOwner)return false;
    const localTasks=tasks.map(task=>({...task})),localNotes=notes.map(note=>({...note})),localLogs=logs.map(log=>({...log})),localFinances=finances.map(entry=>({...entry})),localFinanceState=normalizeFinanceState({...financeState}),localTags=tags.map(tag=>({...tag})),localSettings={...userSettings},localVault=privateVault?{...privateVault}:null,localPrivateRows=privateCipherRows.map(row=>({...row}));
    const [remoteTaskRows,remoteNoteRows,remoteLogRows,remoteFinanceRows,remoteFinanceStateRows,remoteBankRows,remoteTagRows,remoteSettingRows,remoteVaultRows,remotePrivateRows]=await Promise.all([
      fetchAll(`nmm_tasks?select=*&planner_version=eq.1&created_at=gte.${encodeURIComponent(RESET_CUTOFF)}`),
      fetchAll(`nmm_notes?select=*&planner_version=eq.1&created_at=gte.${encodeURIComponent(RESET_CUTOFF)}`),
      fetchAll('nmm_logs?select=*&planner_version=eq.1'),
      fetchAll('nmm_finance_entries?select=*&planner_version=eq.1'),
      fetchAll('nmm_finance_state?select=*&planner_version=eq.1'),
      fetchAll(`nmm_bank_transactions?select=*&owner_id=eq.${encodeURIComponent(session.user.id)}&planner_version=eq.1`),
      fetchAll('nmm_tags?select=*&planner_version=eq.1'),
      fetchAll('nmm_user_settings?select=*&planner_version=eq.1'),
      fetchAll('nmm_private_vaults?select=*&planner_version=eq.1'),
      fetchAll('nmm_private_notes?select=*&planner_version=eq.1')
    ]);
    const remoteTasks=remoteTaskRows.map(rowToTask).filter(Boolean),remoteNotes=remoteNoteRows.map(rowToNote).filter(Boolean),remoteLogs=remoteLogRows.map(rowToLog).filter(Boolean),remoteFinances=remoteFinanceRows.map(rowToFinance).filter(Boolean),remoteFinanceStateRow=remoteFinanceStateRows.find(row=>row.owner_id===session.user.id)||remoteFinanceStateRows[0]||null,remoteFinanceState=remoteFinanceStateRow?rowToFinanceState(remoteFinanceStateRow):null,remoteBank=remoteBankRows.map(normalizeBankTransaction).filter(Boolean),remoteTags=remoteTagRows.map(rowToTag).filter(Boolean),remoteSettingsRow=remoteSettingRows.find(row=>row.owner_id===session.user.id)||null,remoteSettings=remoteSettingsRow?rowToSettings(remoteSettingsRow):null,remoteVault=remoteVaultRows.length?rowToPrivateVault(remoteVaultRows[0]):null,remotePrivateNotes=remotePrivateRows.map(rowToPrivateNote).filter(Boolean);
    const localCashboxIsNewer=(Date.parse(localFinanceState.cashboxUpdatedAt)||0)>(Date.parse(remoteFinanceState?.cashboxUpdatedAt||'')||0);
    tags=ensureDefaultTags(mergeById(localTags,remoteTags).map(normalizeTag).filter(Boolean));
    prunePageFilters();
    localStorage.setItem(TAGS_KEY,JSON.stringify(tags));
    const localActiveTasks=localTasks.filter(item=>!item.deletedAt),localActiveNotes=localNotes.filter(item=>!item.deletedAt),localActiveLogs=localLogs.filter(item=>!item.deletedAt),localActiveFinances=localFinances.filter(item=>!item.deletedAt),localActiveBank=bankTransactions.filter(item=>!item.isInternalTransfer);
    if(!remoteTasks.length&&!remoteNotes.length&&!remoteLogs.length&&!remoteFinances.length&&!remoteFinanceStateRows.length&&!remoteBank.length&&(localActiveTasks.length||localActiveNotes.length||localActiveLogs.length||localActiveFinances.length||localActiveBank.length)&&!window.confirm('A conta está vazia. Enviar as tarefas, notas, logs e finanças deste aparelho para ela?')){
      setAuthMessage('Nada foi enviado. Seus dados continuam neste aparelho.'); return false;
    }
    tasks=mergeById(localTasks,remoteTasks).map(normalizeTask).filter(Boolean);
    notes=mergeById(localNotes,remoteNotes).map(normalizeNote).filter(Boolean);
    logs=mergeById(localLogs,remoteLogs).map(normalizeLog).filter(Boolean);
    finances=mergeById(localFinances,remoteFinances).map(normalizeFinanceEntry).filter(Boolean);
    financeState=normalizeFinanceState({accountBalance:remoteFinanceState?.accountBalance??localFinanceState.accountBalance,balanceUpdatedAt:remoteFinanceState?.balanceUpdatedAt||localFinanceState.balanceUpdatedAt,cashboxAmount:localCashboxIsNewer?localFinanceState.cashboxAmount:(remoteFinanceState?remoteFinanceState.cashboxAmount:localFinanceState.cashboxAmount),cashboxUpdatedAt:localCashboxIsNewer?localFinanceState.cashboxUpdatedAt:(remoteFinanceState?remoteFinanceState.cashboxUpdatedAt:localFinanceState.cashboxUpdatedAt),updatedAt:remoteFinanceState?.updatedAt||localFinanceState.updatedAt});
    localStorage.setItem(TASKS_KEY,JSON.stringify(tasks));localStorage.setItem(NOTES_KEY,JSON.stringify(notes));localStorage.setItem(LOGS_KEY,JSON.stringify(logs));localStorage.setItem(FINANCE_KEY,JSON.stringify(finances));localStorage.setItem(FINANCE_STATE_KEY,JSON.stringify(financeState));
    const selectedSettings=remoteSettings&&Date.parse(remoteSettings.updatedAt)>=Date.parse(localSettings.updatedAt)?remoteSettings:normalizeUserSettings(localSettings),mergedEventCompletions=mergeCalendarEventCompletions(localSettings.calendarEventCompletions,remoteSettings?.calendarEventCompletions),mergedEventDismissals=mergeCalendarEventStates(localSettings.calendarEventDismissals,remoteSettings?.calendarEventDismissals);userSettings=normalizeUserSettings({...selectedSettings,calendarEventCompletions:mergedEventCompletions,calendarEventDismissals:mergedEventDismissals});applyRemoteHouseholdBillScope(remoteSettingsRow);applyTheme();
    persistUserSettingsLocal();
    const foreignLocalVault=localVault?.ownerId&&localVault.ownerId!==session.user.id;
    privateVault=foreignLocalVault?localVault:(remoteVault&&(!localVault||Date.parse(remoteVault.updatedAt)>=Date.parse(localVault.updatedAt))?remoteVault:localVault);
    if(privateVault&&!privateVault.ownerId&&!foreignLocalVault)privateVault.ownerId=session.user.id;
    privateCipherRows=foreignLocalVault?localPrivateRows:mergeById(localPrivateRows,remotePrivateNotes).map(normalizePrivateRow).filter(Boolean);
    if(privateVault)localStorage.setItem(PRIVATE_VAULT_KEY,JSON.stringify(privateVault));else localStorage.removeItem(PRIVATE_VAULT_KEY);
    localStorage.setItem(PRIVATE_ROWS_KEY,JSON.stringify(privateCipherRows));
    if(foreignLocalVault&&privateNotesUnlocked)await lockPrivateNotes();
    else if(privateNotesUnlocked&&privateCryptoKey)setDecryptedVaultItems(await loadDecryptedPrivateNotes());
    bankTransactions=mergeBankTransactions(localActiveBank,remoteBank);localStorage.setItem(BANK_TRANSACTIONS_KEY,JSON.stringify(bankTransactions));await syncLocalBankDisplayNames(remoteBank);
    const synced=await syncCloudAndWait();
    if(localCashboxIsNewer)try{await syncFinanceCashboxState();}catch{}
    renderAll(); createAutomaticBackup(false); updateAuthUI();
    return synced;
  }
  function describeSyncError(error,stage='Supabase') {
    const status=Number(error?.status)||0,code=String(error?.code||'').toUpperCase(),raw=String(error?.message||error||'Falha sem detalhes'),detail=raw.replace(/https?:\/\/\S+/g,'endereço removido').replace(/[\r\n\t]+/g,' ').slice(0,240);
    if(status===401||status===403||/^(401|403|JWT|PGRST301|PGRST302)$/.test(code)||/invalid jwt|jwt expired|refresh token.*(invalid|not found)|not authenticated/i.test(raw))return 'Sessão expirada ou sem autorização. Entre novamente no TNM e tente sincronizar.';
    if(status===0||/failed to fetch|networkerror|load failed|fetch failed|network request failed/i.test(raw))return 'Falha de conexão com o Supabase. Verifique a internet e tente novamente.';
    if(code==='PGRST204'||code==='42703'||/column .* does not exist|could not find the .* column/i.test(raw))return `Esquema do Supabase incompatível em ${stage}. Atualize a estrutura do banco antes de tentar novamente.`;
    if(code==='42P01'||code==='PGRST205'||/relation .* does not exist|could not find the table/i.test(raw))return `A tabela ${stage} não existe ou não está visível no Supabase.`;
    if(code==='42501'||status===403||/row-level security|violates row-level security|permission denied/i.test(raw))return `O Supabase bloqueou a gravação em ${stage} por permissão/RLS. Nenhum dado local foi apagado.`;
    if(/duplicate key|unique constraint/i.test(raw))return `Conflito de registro ao sincronizar ${stage}. Os dados locais foram mantidos.`;
    if(/violates .* constraint|invalid input syntax|out of range/i.test(raw))return `O Supabase rejeitou os dados de ${stage}: ${detail}`;
    return `Falha em ${stage}${status?` (HTTP ${status})`:''}${code?` [${code}]`:''}: ${detail}`;
  }
  function scheduleSync() {
    if (!session?.user?.id) return;
    clearTimeout(syncTimer); syncTimer=setTimeout(()=>{ void syncCloud(); },500);
  }
  async function syncCloud() {
    if (!session?.user?.id) {setAuthMessage('Entre na sua conta para sincronizar. Seus dados permanecem neste aparelho.',true);return false;}
    if(String(session.user.id)!==householdBillScopeOwner||!householdBillScopeReady){setAuthMessage('A sincronização aguardará a confirmação do escopo desta conta.',true);return false;}
    if (syncInFlight) { syncQueued=true; return true; }
    syncInFlight=true;let syncStage='autenticação/sessão';
    try {
      do {
        syncQueued=false;
        syncStage='extrato Banco Jota';await syncLocalBankDisplayNames();
        syncStage='tags';
        const tagRows=tags.map(tagToRow);
        syncStage='tarefas';const taskRows=tasks.map(taskToRow);
        syncStage='notas';const noteRows=notes.map(noteToRow);
        syncStage='logs';const logRows=logs.map(logToRow);
        syncStage='finanças';const financeRows=finances.map(financeToRow);syncStage='extrato Banco Jota';const bankRows=bankTransactions.map(normalizeBankTransaction).filter(Boolean).map(bankTransactionToRow);
        syncStage='configurações';const remoteSettingsRows=await fetchAll(`nmm_user_settings?select=*&owner_id=eq.${encodeURIComponent(session.user.id)}&planner_version=eq.1`),remoteSettingsRow=remoteSettingsRows.find(row=>row.owner_id===session.user.id),remoteSettings=remoteSettingsRow?rowToSettings(remoteSettingsRow):null;reconcileHouseholdBillsForCloudSync(remoteSettingsRow);if(remoteSettings){const mergedEvents=mergeCalendarEventCompletions(userSettings.calendarEventCompletions,remoteSettings.calendarEventCompletions),mergedDismissals=mergeCalendarEventStates(userSettings.calendarEventDismissals,remoteSettings.calendarEventDismissals);if(JSON.stringify(mergedEvents)!==JSON.stringify(userSettings.calendarEventCompletions)||JSON.stringify(mergedDismissals)!==JSON.stringify(userSettings.calendarEventDismissals)){userSettings=normalizeUserSettings({...userSettings,calendarEventCompletions:mergedEvents,calendarEventDismissals:mergedDismissals,updatedAt:nowISO()});persistUserSettingsLocal();}}
        const settingsSyncAt=new Date(Math.max(Date.now(),(Date.parse(remoteSettingsRow?.updated_at||'')||0)+1)).toISOString();userSettings=normalizeUserSettings({...userSettings,updatedAt:settingsSyncAt});persistUserSettingsLocal();const settingsRow=settingsToRow(),settingsWrite=settingsWriteRequest(remoteSettingsRow),vaultRow=privateVaultToRow(),canSyncPrivate=Boolean(privateVault)&&(!privateVault.ownerId||privateVault.ownerId===session.user.id),privateRows=canSyncPrivate?privateCipherRows.map(privateRowToRow):[];
        if (tagRows.length) {syncStage='tags';await cloudRequest('nmm_tags?on_conflict=owner_id,id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(tagRows)});}
        if (taskRows.length) {syncStage='tarefas';await cloudRequest('nmm_tasks?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(taskRows)});}
        if (noteRows.length) {syncStage='notas';await cloudRequest('nmm_notes?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(noteRows)});}
        if (logRows.length) {syncStage='logs';await cloudRequest('nmm_logs?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(logRows)});}
        if (financeRows.length) {syncStage='finanças';await cloudRequest('nmm_finance_entries?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(financeRows)});}
        if (bankRows.length) {syncStage='extrato Banco Jota';await cloudRequest('nmm_bank_transactions?on_conflict=owner_id,transaction_key',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(bankRows)});}
        syncStage='configurações';const writtenSettings=await cloudRequest(settingsWrite.path,{method:settingsWrite.method,headers:settingsWrite.headers,body:JSON.stringify(settingsRow)});if(!Array.isArray(writtenSettings)||!writtenSettings.length)throw new Error('As configurações mudaram em outro dispositivo durante a sincronização; nenhuma versão concorrente foi sobrescrita. Sincronize novamente.');
        if(vaultRow){syncStage='cofre privado';await cloudRequest('nmm_private_vaults?on_conflict=owner_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(vaultRow)});}
        if(privateRows.length){syncStage='notas privadas';await cloudRequest('nmm_private_notes?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(privateRows)});}
        syncStatus=`Sincronizado · ${new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}`;
        updateAuthUI();
      } while (syncQueued);
      return true;
    } catch(error) {
      syncStatus='Sincronização pendente'; updateAuthUI();
      setAuthMessage(`${describeSyncError(error,syncStage)} Os dados continuam salvos neste aparelho.`,true);
      return false;
    } finally { syncInFlight=false; updateAuthUI(); }
  }
  async function syncCloudAndWait() {
    if (!session?.user?.id) return false;
    const ok=await syncCloud();
    if (!ok) return false;
    while (syncInFlight) await new Promise(resolve=>setTimeout(resolve,50));
    return syncStatus.startsWith('Sincronizado ·');
  }
  async function finishLogin(data) {
    storeSession(data);
    session.user=data.user || await getCurrentUser();
    localStorage.setItem(SESSION_KEY,JSON.stringify(session));
    const ok=await loadCloudData();
    if(ok)void startRealtimeSync();
    updateAuthUI();
    return ok;
  }
  async function signIn() {
    const email=$('authEmail').value.trim(), password=$('authPassword').value;
    if (!CLOUD_READY || !email || !password) { setAuthMessage('Informe e-mail e senha.',true); return; }
    authBusy=true; setAuthMessage('Entrando…'); updateAuthUI();
    try { await finishLogin(await authRequest('token?grant_type=password',{email,password})); setAuthMessage('Login concluído.'); }
    catch(error) { setAuthMessage(`Não consegui entrar: ${error.message}`,true); }
    finally { authBusy=false; updateAuthUI(); }
  }
  async function signUp() {
    const email=$('authEmail').value.trim(), password=$('authPassword').value;
    if (!CLOUD_READY || !email || password.length<8) { setAuthMessage('Informe e-mail e senha com pelo menos 8 caracteres.',true); return; }
    authBusy=true; setAuthMessage('Criando conta…'); updateAuthUI();
    try {
      const data=await authRequest('signup',{email,password});
      if (data.access_token) { await finishLogin(data); setAuthMessage('Conta criada e conectada.'); }
      else setAuthMessage('Cadastro iniciado. Confirme o e-mail enviado pelo Supabase e depois entre.');
    } catch(error) { setAuthMessage(`Não consegui criar a conta: ${error.message}`,true); }
    finally { authBusy=false; updateAuthUI(); }
  }
  async function signOut() {
    if (!session?.access_token) return;
    if(privateNotesUnlocked&&!await lockPrivateNotes()){showToast('Não consegui salvar a edição privada; você continua conectado.');return;}
    authBusy=true; updateAuthUI();
    try { await fetch(`${CLOUD.url}/auth/v1/logout`,{method:'POST',headers:authHeaders({Authorization:`Bearer ${session.access_token}`})}); } catch {}
    stopRealtimeSync();activateHouseholdBillScope('');session=null; localStorage.removeItem(SESSION_KEY); syncStatus=''; authBusy=false;renderFinancePage();
    setAuthMessage('Você saiu. Os dados continuam neste aparelho e na conta.'); updateAuthUI();
  }
  async function refreshTasksFromCloud() {
    if(document.visibilityState!=='visible'||!session?.user?.id||realtimeConnected||authBusy||syncInFlight||taskDialogDirty||$('taskDialog')?.open||taskPullInFlight||!CLOUD_READY)return false;
    taskPullInFlight=true;
    try{
      const remoteRows=await fetchAll(`nmm_tasks?select=*&planner_version=eq.1&created_at=gte.${encodeURIComponent(RESET_CUTOFF)}`),remoteTasks=remoteRows.map(rowToTask).filter(Boolean),merged=mergeById(tasks,remoteTasks).map(normalizeTask).filter(Boolean);
      if(JSON.stringify(merged)!==JSON.stringify(tasks)){tasks=merged;localStorage.setItem(TASKS_KEY,JSON.stringify(tasks));renderTasks();renderHome();renderDashboard();}
      return true;
    }catch{return false;}
    finally{taskPullInFlight=false;}
  }
  function syncTasksOnForeground() {
    if(document.visibilityState!=='visible'||!session?.user?.id||authBusy||syncInFlight||taskDialogDirty||$('taskDialog')?.open||Date.now()-lastTasksForegroundSyncAt<15000)return;
    lastTasksForegroundSyncAt=Date.now();void refreshTasksFromCloud();
  }
  async function syncNow() {
    if (!session?.user?.id) return false;
    authBusy=true; setAuthMessage('Sincronizando…'); updateAuthUI();
    try { const ok=await loadCloudData(); if(ok){void startRealtimeSync();setAuthMessage('Sincronização concluída.')} return ok; }
    catch { setAuthMessage('Não consegui atualizar agora; seus dados locais foram mantidos.',true); return false; }
    finally { authBusy=false; updateAuthUI(); }
  }
  async function refreshAndSync(event) {
    const button=event?.currentTarget||$('refreshSyncBtn');if(!button||button.getAttribute('aria-busy')==='true')return;
    if(taskDialogDirty||noteDialogDirty||financeDialogDirty||privateNoteDirty||String($('financeCashboxInput')?.value||'').trim()){showToast('Salve suas alterações antes de atualizar.',5000);return;}
    if(!navigator.onLine){showToast('Sem internet. Seus dados locais foram mantidos.',5000);return;}
    button.disabled=true;button.setAttribute('aria-busy','true');showToast('Atualizando o TNM…',15000);
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
    try {
      const url=new URL(window.location.href);url.searchParams.set('tnm_refresh',String(Date.now()));
      const response=await fetch(url.href,{cache:'no-store',signal:controller.signal});
      if(!response.ok||!String(response.headers.get('content-type')||'').includes('text/html'))throw new Error('Página indisponível');
      const freshHTML=await response.text();
      if(!freshHTML.includes('TNM!')||!freshHTML.includes('app.js'))throw new Error('Versão indisponível');
      try{sessionStorage.setItem('tnm.refresh.completed','1');}catch{}
      window.location.assign(url.href);
    } catch(error) {
      showToast('Não consegui atualizar. Confira a internet e tente novamente; seus dados locais foram mantidos.',6000);
      button.disabled=false;button.removeAttribute('aria-busy');
    } finally {clearTimeout(timeout);}
  }
  async function initializeAuth() {
    updateAuthUI();
    if (!CLOUD_READY || !session?.access_token) return;
    authBusy=true; setAuthMessage('Verificando login…'); updateAuthUI();
    try {
      await ensureSession(); session.user=await getCurrentUser(); localStorage.setItem(SESSION_KEY,JSON.stringify(session));
      const ok=await loadCloudData();
      if(ok){void startRealtimeSync();setAuthMessage('Sincronização concluída.');}
      else if(authMessage==='Verificando login…')setAuthMessage('Conta conectada, mas a sincronização não foi concluída. Seus dados locais foram mantidos.',true);
    } catch(error) {
      if(Number(error?.status)===400&&/invalid refresh token.*already used|refresh token.*already used/i.test(String(error?.message||''))){
        stopRealtimeSync();session=null;localStorage.removeItem(SESSION_KEY);syncStatus='';
        setAuthMessage('A sessão salva neste PC já foi usada e não pode ser renovada. Entre novamente para sincronizar; seus dados locais foram mantidos.',true);
      } else setAuthMessage(`Não consegui verificar a conta: ${describeSyncError(error,'autenticação')}`,true);
    }
    finally { authBusy=false; updateAuthUI(); }
  }
  function automaticBackupSnapshot() {
    return {format:'tnm-weekly-autobackup-v7',createdAt:nowISO(),tasks:tasks.filter(task=>!task.deletedAt),notes:notes.filter(note=>!note.deletedAt),logs:logs.filter(log=>!log.deletedAt),financeEntries:finances.filter(entry=>!entry.deletedAt),bankTransactions,financeState,privateVault,privateNotesEncrypted:privateCipherRows,tags:tags.filter(tag=>!tag.deletedAt)};
  }
  function updateAutoBackupStatus(timestamp='') {
    const node=$('autoBackupStatus');
    if (!node) return;
    const date=timestamp?new Date(timestamp):null;
    node.textContent=date&&Number.isFinite(date.getTime())?`Último backup automático: ${date.toLocaleDateString('pt-BR')} às ${date.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}.`:'O backup automático será salvo neste aparelho a cada 5 minutos.';
  }
  function createAutomaticBackup(notify=true) {
    const backup=automaticBackupSnapshot();
    try {
      localStorage.setItem(AUTO_BACKUP_KEY,JSON.stringify(backup));
      updateAutoBackupStatus(backup.createdAt);
      if (notify&&document.visibilityState==='visible') showToast(`Backup automático salvo às ${new Date(backup.createdAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}.`);
      return true;
    } catch {
      const node=$('autoBackupStatus'); if(node) node.textContent='Não consegui criar o snapshot local. Exporte um backup JSON.';
      if(notify&&document.visibilityState==='visible') showToast('Não consegui salvar o backup automático.');
      return false;
    }
  }
  function startAutomaticBackup() {
    const last=readStored(AUTO_BACKUP_KEY,null), date=last?.createdAt?Date.parse(last.createdAt):0;
    if (!date||Date.now()-date>=AUTO_BACKUP_EVERY) createAutomaticBackup(false); else updateAutoBackupStatus(last.createdAt);
    setInterval(()=>createAutomaticBackup(false),AUTO_BACKUP_EVERY);
    setInterval(checkWeekRollover,60*1000);
    setInterval(()=>{void refreshFinanceCloudData();},5*60*1000);
    setInterval(()=>{if(document.visibilityState==='visible'&&session?.user?.id&&!realtimeConnected&&!authBusy){if(realtimeClient)scheduleRealtimeRefresh();else void refreshRealtimeSnapshot();}},30000);
    setInterval(syncTasksOnForeground,15*1000);
    document.addEventListener('visibilitychange',()=>{
      checkWeekRollover();
      if(document.visibilityState==='visible'){void refreshFinanceCloudData();syncTasksOnForeground();}
      const latest=readStored(AUTO_BACKUP_KEY,null), lastAt=latest?.createdAt?Date.parse(latest.createdAt):0;
      if(document.visibilityState==='visible'&&Date.now()-lastAt>=AUTO_BACKUP_EVERY)createAutomaticBackup(true);
    });
  }
  function exportBackup() {
    const data={format:'tnm-weekly-backup-v8',exportedAt:nowISO(),tasks:tasks.filter(task=>!task.deletedAt),notes:notes.filter(note=>!note.deletedAt),logs:logs.filter(log=>!log.deletedAt),financeEntries:finances.filter(entry=>!entry.deletedAt),bankTransactions,financeState,privateVault,privateNotesEncrypted:privateCipherRows,tags:tags.filter(tag=>!tag.deletedAt)};
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    const link=document.createElement('a'); link.href=url; link.download=`tnm-backup-${todayKey()}.json`; link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000); $('backupMessage').textContent='Backup exportado.';
  }
  resetOldBrowserData();
  loadLocalTags();
  loadLocalData();
  document.querySelectorAll('[data-filter-open]').forEach(button=>button.addEventListener('click',openFilterDialog));
  $('closeFilterDialog').addEventListener('click',()=>$('filterDialog').close());
  $('clearFiltersBtn').addEventListener('click',()=>setTagFilter('',false));
  $('filterTagList').addEventListener('click',event=>{
    const button=event.target.closest('button[data-filter-tag]'); if(button)setTagFilter(button.dataset.filterTag,true);
  });
  $('tagForm').addEventListener('submit',createTag);
  $('headerTagsBtn').addEventListener('click',()=>openTagManager());
  $('closeTagManager').addEventListener('click',()=>$('tagManagerDialog').close());
  $('tagManagerDialog').addEventListener('close',()=>{pendingLogAddTagId='';});
  $('tagManagerAddForm').addEventListener('submit',addManagedTag);
  $('tagManagerList').addEventListener('submit',saveManagedTag);
  document.querySelectorAll('[data-note-format]').forEach(button=>{button.addEventListener('mousedown',event=>event.preventDefault());button.addEventListener('click',()=>applyNoteFormat(button.dataset.formatTarget,button.dataset.noteFormat));});
  window.TNMBasecampToggle=()=>{
    const next=currentPage==='home'?'tasks':'home';
    setPage(next);
    if(next==='tasks')jumpToCurrentWeek();
  };
  document.querySelector('.main-nav').addEventListener('click',event=>{
    const button=event.target.closest('button[data-page]');if(!button)return;
    if(button.dataset.page==='tasks'){userSettings.plannerSubpage='kanban';saveUserSettings();setPage('tasks');return;}
    setPage(button.dataset.page);
  });
  $('tasksPage').addEventListener('click',event=>{const card=event.target.closest('[data-central-page]');if(card)setPage(card.dataset.centralPage);});
  $('refreshSyncBtn')?.addEventListener('click',refreshAndSync);
  $('dashboardPage').addEventListener('click',event=>{if(event.target.closest('[data-dashboard-choose-event]'))openDashboardEventPicker();});
  $('dashboardEventPickerList').addEventListener('click',event=>{const button=event.target.closest('[data-dashboard-pick-event]');if(button)selectDashboardEvent(button.dataset.dashboardPickEvent);});
  $('dashboardEventPickerClear').addEventListener('click',clearDashboardEventSelection);
  $('dashboardDayEventsClose').addEventListener('click',()=>$('dashboardDayEventsDialog').close());
  function handleDashboardWeekDayOpen(event){const day=event.target.closest('[data-dashboard-week-day]');if(day)openDashboardDayEvents(day.dataset.dashboardWeekDay);}
  function handleDashboardWeekDayKey(event){if(event.key!=='Enter'&&event.key!==' ')return;const day=event.target.closest('[data-dashboard-week-day]');if(day){event.preventDefault();openDashboardDayEvents(day.dataset.dashboardWeekDay);}}
  $('dashboardWeekAgenda').addEventListener('click',handleDashboardWeekDayOpen);$('dashboardWeekAgenda').addEventListener('keydown',handleDashboardWeekDayKey);
  $('dashboardEventPickerClose').addEventListener('click',()=>$('dashboardEventPickerDialog').close());
  function handleKanbanChange(event){
    const sort=event.target.closest('[data-kanban-sort]');if(sort){const key=sort.dataset.kanbanSort;if(['myday','todo','doing','blocked','done','events','reminders'].includes(key)&&['manual','date','title','created'].includes(sort.value)){userSettings.kanbanSortBy={...(userSettings.kanbanSortBy||{}),[key]:sort.value};saveUserSettings();renderKanban();refreshMobileKanbanDialog();}return;}
    const control=event.target.closest('[data-kanban-state]');if(!control)return;
    const taskId=control.dataset.kanbanState,choice=control.value;if($('kanbanColumnDialog')?.dataset.mobileDashboard==='true'&&$('kanbanColumnDialog').dataset.columnKey==='myday'&&choice!=='my-day')removeMyDayTask(taskId);
    if(choice==='reminder-today'){applyQuickReminder(taskId,todayKey());refreshMobileKanbanDialog();return;}
    if(choice==='reminder-tomorrow'){applyQuickReminder(taskId,addDays(todayKey(),1));refreshMobileKanbanDialog();return;}
    if(choice==='reminder-other'){const task=tasks.find(item=>item.id===String(taskId));control.value=task?getKanbanState(task):'todo';chooseQuickReminderDate(taskId);return;}
    if(choice==='my-day'){setMyDayTask(taskId);refreshMobileKanbanDialog();return;}
    if(choice==='done'){const task=tasks.find(item=>item.id===taskId);if(task&&!task.completedAt){openKanbanTaskCompletionConfirm(task.id);$('kanbanCompletionConfirmBtn').dataset.kanbanReturnDialog='done';}refreshMobileKanbanDialog();return;}
    setKanbanState(taskId,choice);refreshMobileKanbanDialog();
  }
  function handleWorkFolderControls(event){const open=event.target.closest('[data-work-folder-open]');if(open){event.preventDefault();openWorkFolder(open.dataset.workFolderOpen);return;}const create=event.target.closest('[data-work-folder-create]');if(create){event.preventDefault();startWorkFolderCreate();return;}const edit=event.target.closest('[data-work-folder-edit]');if(edit){event.preventDefault();startWorkFolderCreate(edit.dataset.workFolderEdit);return;}const reorder=event.target.closest('[data-work-folder-order]');if(reorder){event.preventDefault();moveWorkFolder(reorder.dataset.workFolderOrder,reorder.dataset.direction);return;}const remove=event.target.closest('[data-work-folder-delete]');if(remove){event.preventDefault();deleteWorkFolder(remove.dataset.workFolderDelete);return;}const select=event.target.closest('[data-work-folder-assign]');if(select){assignTaskWorkFolder(select.dataset.workFolderAssign,select.value);}}
  function handleReminderMenuAction(event){
    const toggle=event.target.closest('[data-reminder-snooze-toggle]');if(toggle){event.preventDefault();event.stopPropagation();const menuRoot=toggle.closest('.task-menu,.floating-action-menu'),pop=menuRoot?.querySelector('.reminder-snooze-options');if(pop)pop.hidden=!pop.hidden;return true;}
    const snooze=event.target.closest('[data-reminder-snooze]');if(snooze){event.preventDefault();event.stopPropagation();const id=snooze.dataset.id,choice=snooze.dataset.reminderSnooze,task=tasks.find(row=>row.id===id&&!row.deletedAt);if(task){if(choice==='plan'){openTaskDialog(task.id);requestAnimationFrame(()=>{const input=$('executionDate');input?.focus();try{input?.showPicker?.();}catch{input?.click();}});return true;}const date=choice==='today'?todayKey():choice==='tomorrow'?addDays(todayKey(),1):addDays(startOfWeek(addDays(todayKey(),7)),0);setTaskDate(id,date);renderKanban();refreshMobileKanbanDialog();return true;}const item=googleTasksCache.find(row=>row.id===id);if(item&&choice==='plan'){const sourceId=taskIdFromGoogleTask(item),source=tasks.find(row=>row.id===sourceId&&!row.deletedAt);if(source){openTaskDialog(source.id);requestAnimationFrame(()=>{const input=$('executionDate');input?.focus();try{input?.showPicker?.();}catch{input?.click();}});}else{showGoogleTaskDetail(item);$('googleTaskDetailEdit')?.click();}return true;}if(item){const date=choice==='today'?todayKey():choice==='tomorrow'?addDays(todayKey(),1):addDays(startOfWeek(addDays(todayKey(),7)),0);void (async()=>{try{const token=await ensureGoogleWriteToken(),saved=await googleCalendarApi(`https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(item.taskListId||googleTaskListId)}/tasks/${encodeURIComponent(item.id)}`,token,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({due:`${date}T00:00:00.000Z`})});Object.assign(item,saved);refreshGoogleTaskViews();}catch(error){showToast(`Não consegui adiar o lembrete: ${error.message}`);}})();}return true;}
    const done=event.target.closest('[data-reminder-complete]');if(done){event.preventDefault();event.stopPropagation();const task=tasks.find(row=>row.id===done.dataset.reminderComplete&&!row.deletedAt);if(task){const next=toggleComplete(task.id,true);showTaskCompletionToast(next);refreshMobileKanbanDialog();}return true;}
    const remove=event.target.closest('[data-google-task-delete]');if(remove){event.preventDefault();event.stopPropagation();const id=remove.dataset.googleTaskDelete,item=googleTasksCache.find(row=>row.id===id);if(item&&window.confirm(`Excluir o lembrete “${item.title}” do Google Tasks?`))void (async()=>{try{const token=await ensureGoogleWriteToken();await googleCalendarApi(`https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(item.taskListId||googleTaskListId)}/tasks/${encodeURIComponent(item.id)}`,token,{method:'DELETE'});googleTasksCache=googleTasksCache.filter(row=>row.id!==id);refreshGoogleTaskViews();}catch(error){showToast(`Não consegui excluir: ${error.message}`);}})();return true;}
    if(event.target.closest('[data-connect-calendar]')){event.preventDefault();void connectGoogleCalendar();return true;}return false;
  }
  function handleKanbanClick(event){if(event.target.closest('#kanbanColumnDialog')&&handleReminderMenuAction(event))return;const removeMyDay=event.target.closest('[data-my-day-remove]');if(removeMyDay){removeMyDayTask(removeMyDay.dataset.myDayRemove);refreshMobileKanbanDialog();return;}const taskCardNode=event.target.closest('.kanban-task .task-card');if(taskCardNode&&!event.target.closest('button,summary,input,select,a,[data-kanban-state],[data-task-touch-handle]')){openTaskDialog(taskCardNode.dataset.taskId);return;}const addReminder=event.target.closest('[data-kanban-add-reminder]');if(addReminder){openQuickReminder();return;}const add=event.target.closest('[data-kanban-add]');if(add){if(['events','reminders'].includes(add.dataset.kanbanAdd))return;openKanbanAddTask(add.dataset.kanbanAdd);return;}if(event.target.closest('[data-mobile-kanban-open]'))return;const complete=event.target.closest('[data-kanban-complete]');if(complete){openKanbanTaskCompletionConfirm(complete.dataset.kanbanComplete);return;}const collapse=event.target.closest('[data-kanban-collapse]');if(collapse){toggleKanbanCollapsed(collapse.dataset.kanbanCollapse);return;}if(event.target.closest('[data-close-kanban-dialog]')){$('kanbanColumnDialog').close();return;}handleTaskClick(event);}
  function updateKanbanMobileNav(){const nav=$('kanbanMobileNav'),board=$('kanbanBoard');if(!nav||!board)return;const buttons=[...nav.querySelectorAll('[data-kanban-jump]')],line=150;let active=buttons[0];for(const button of buttons){const lane=board.querySelector(`[data-kanban-column="${button.dataset.kanbanJump}"]`);if(lane&&lane.getBoundingClientRect().top<=line)active=button;}buttons.forEach(button=>button===active?button.setAttribute('aria-current','true'):button.removeAttribute('aria-current'));}
  let kanbanNavTapTimer=0,kanbanNavTapKey='';
  function navigateKanbanNav(button){const key=button.dataset.kanbanJump,lane=$('kanbanBoard')?.querySelector(`[data-kanban-column="${key}"]`);if(!lane)return;document.querySelectorAll('#kanbanMobileNav [data-kanban-jump]').forEach(item=>item===button?item.setAttribute('aria-current','true'):item.removeAttribute('aria-current'));lane.scrollIntoView({behavior:'smooth',block:'start'});}
  $('kanbanMobileNav').addEventListener('click',event=>{const button=event.target.closest('[data-kanban-jump]');if(!button)return;const key=button.dataset.kanbanJump;if(kanbanNavTapTimer&&kanbanNavTapKey===key){clearTimeout(kanbanNavTapTimer);kanbanNavTapTimer=0;kanbanNavTapKey='';navigateKanbanNav(button);toggleKanbanCollapsed(key);return;}if(kanbanNavTapTimer){clearTimeout(kanbanNavTapTimer);const previous=$(`kanbanMobileNav [data-kanban-jump="${kanbanNavTapKey}"]`);if(previous)navigateKanbanNav(previous);}kanbanNavTapKey=key;kanbanNavTapTimer=setTimeout(()=>{kanbanNavTapTimer=0;kanbanNavTapKey='';navigateKanbanNav(button);},350);});
  window.addEventListener('scroll',()=>requestAnimationFrame(updateKanbanMobileNav),{passive:true});document.addEventListener('scroll',()=>requestAnimationFrame(updateKanbanMobileNav),{passive:true,capture:true});
  $('kanbanBoard').addEventListener('click',event=>{const tile=event.target.closest('[data-mobile-kanban-open]');if(tile){event.preventDefault();event.stopImmediatePropagation();openMobileKanbanDialog(tile.dataset.mobileKanbanOpen);}});$('kanbanBoard').addEventListener('change',handleKanbanChange);$('kanbanBoard').addEventListener('click',handleWorkFolderControls);$('kanbanBoard').addEventListener('change',handleWorkFolderControls);$('kanbanColumnDialog').addEventListener('click',handleWorkFolderControls);$('kanbanColumnDialog').addEventListener('change',handleWorkFolderControls);$('workFolderDialog').addEventListener('change',event=>{handleWorkFolderControls(event);if(event.target.matches('[data-kanban-state]')){handleKanbanChange(event);if($('workFolderDialog').open)renderWorkFolderDialog();}});$('workFolderDialog').addEventListener('click',handleWorkFolderControls);$('workFolderDialog').addEventListener('click',event=>{handleTaskClick(event);if($('workFolderDialog').open)setTimeout(renderWorkFolderDialog,0);});$('workFolderDialog').addEventListener('dragstart',handleDragStart);$('workFolderDialog').addEventListener('dragover',handleDragOver);$('workFolderDialog').addEventListener('drop',handleDrop);$('kanbanBoard').addEventListener('click',handleKanbanClick);$('kanbanBoard').addEventListener('click',handleKanbanTitleClick);$('kanbanBoard').addEventListener('dblclick',event=>{const title=event.target.closest('[data-kanban-title]');if(title){if(document.body.classList.contains('view-mobile'))return;clearTimeout(kanbanTitleClickTimer);openKanbanColumnDialog(title.dataset.kanbanTitle);}});$('kanbanBoard').addEventListener('dragstart',handleDragStart);$('kanbanBoard').addEventListener('dragover',handleDragOver);$('kanbanBoard').addEventListener('drop',handleDrop);
  for(const container of [$('kanbanBoard'),$('kanbanColumnDialog')]){container.addEventListener('dragstart',reminderDragStart);container.addEventListener('dragover',reminderDragOver);container.addEventListener('drop',reminderDrop);container.addEventListener('dragend',()=>{draggingReminderId='';});container.addEventListener('touchstart',reminderTouchStart,{passive:true});container.addEventListener('touchmove',reminderTouchMove,{passive:false});container.addEventListener('touchend',reminderTouchEnd,{passive:false});container.addEventListener('touchcancel',()=>{reminderTouch=null;});}
  $('kanbanColumnDialog').addEventListener('change',event=>{if(event.target.matches('input[data-calendar-id]')){handleCalendarFilterChange(event);return;}handleKanbanChange(event);});$('kanbanColumnDialog').addEventListener('close',()=>{restoreCalendarFilterFrame();delete $('kanbanColumnDialog').dataset.mobileDashboard;if($('kanbanColumnDialog').dataset.columnKey==='done'){delete userSettings.kanbanDoneDialogOpen;renderKanban();}});$('kanbanColumnDialog').addEventListener('click',handleKanbanClick);$('kanbanColumnDialog').addEventListener('click',handleKanbanTitleClick);$('kanbanColumnDialog').addEventListener('dblclick',event=>{const title=event.target.closest('[data-kanban-title]');if(title){clearTimeout(kanbanTitleClickTimer);openKanbanColumnDialog(title.dataset.kanbanTitle);}});$('kanbanColumnDialog').addEventListener('dragstart',handleDragStart);$('kanbanColumnDialog').addEventListener('dragover',handleDragOver);$('kanbanColumnDialog').addEventListener('drop',handleDrop);
  $('kanbanCompletionCancelBtn').addEventListener('click',closeKanbanTaskCompletionConfirm);
  $('kanbanCompletionConfirmBtn').addEventListener('click',confirmKanbanTaskCompletion);
  $('kanbanCompletionConfirm').addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();closeKanbanTaskCompletionConfirm();}});
  function enforceExternalLinkTargets(root=document){const links=root.querySelectorAll?root.querySelectorAll('a[href]'):[];for(const link of links){try{const url=new URL(link.getAttribute('href'),location.href);if((url.protocol==='http:'||url.protocol==='https:')&&url.origin!==location.origin){link.target='_blank';link.rel='noopener noreferrer';}}catch{}}}
  enforceExternalLinkTargets();
  new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1){if(node.matches?.('a[href]'))enforceExternalLinkTargets(node.parentNode||document);else enforceExternalLinkTargets(node);}}).observe(document.documentElement,{childList:true,subtree:true});
  document.addEventListener('click',event=>{const link=event.target.closest('a[href]');if(!link)return;try{const url=new URL(link.href,location.href);if((url.protocol==='http:'||url.protocol==='https:')&&url.origin!==location.origin){link.target='_blank';link.rel='noopener noreferrer';}}catch{}},true);
  document.addEventListener('click',event=>{const button=event.target.closest('[data-calendar-event-dismiss]');if(!button)return;event.preventDefault();event.stopPropagation();dismissCalendarEvent(button.dataset.calendarEventDismiss);setTimeout(refreshMobileKanbanDialog,0);},true);
  document.addEventListener('click',event=>{const button=event.target.closest('[data-calendar-event-complete]');if(!button)return;event.preventDefault();event.stopPropagation();toggleCalendarEventCompletion(button.dataset.calendarEventComplete);setTimeout(()=>{const dialog=$('kanbanColumnDialog');if(dialog?.open&&dialog.dataset.columnKey==='events'&&dialog.dataset.mobileDashboard!=='true')openKanbanColumnDialog('events');else refreshMobileKanbanDialog();},0);},true);
  document.addEventListener('click',event=>{
    if(event.target.closest('[data-open-basecamp-calendar]')){renderBasecampCalendarWeek();return;}const calendarTask=event.target.closest('[data-basecamp-task]');if(calendarTask){openTaskDialog(calendarTask.dataset.basecampTask);return;}const calendarDay=event.target.closest('[data-basecamp-open-day]');if(calendarDay){setPage('tasks');setPlannerSubpage('kanban',false);setWeek(calendarDay.dataset.basecampOpenDay);openDayDialog(calendarDay.dataset.basecampOpenDay);return;}
    if(event.target.closest('[data-basecamp-clients]')){setPage('tasks');jumpToCurrentWeek();return;}const clientFilter=event.target.closest('[data-basecamp-client-filter]');if(clientFilter){setPage('tasks');setTagFilter(clientFilter.dataset.basecampClientFilter,false);jumpToCurrentWeek();return;}
    if(event.target.closest('[data-basecamp-connect-calendar]')){setPage('settings');$('calendarConnectBtn')?.click();return;}if(event.target.closest('[data-focus-message-board]')){$('basecampQuickText')?.focus();return;}
    const edit=event.target.closest('[data-basecamp-edit-message]');if(edit){const rows=userSettings.basecampMessages||[],item=rows.find(row=>row.id===edit.dataset.basecampEditMessage);if(!item)return;const replacement=window.prompt('Editar nota rápida:',item.text);if(replacement===null)return;const text=replacement.trim();if(!text){showToast('A nota não foi alterada.');return;}item.text=text.slice(0,5000);item.updatedAt=nowISO();saveUserSettings();renderBasecampBoard();return;}
    const remove=event.target.closest('[data-basecamp-delete-message]');if(remove){const rows=userSettings.basecampMessages||[],item=rows.find(row=>row.id===remove.dataset.basecampDeleteMessage);if(item&&window.confirm('Excluir esta nota rápida do Message Board?')){userSettings.basecampMessages=rows.filter(row=>row.id!==item.id);saveUserSettings();renderBasecampBoard();}return;}
  });
  $('basecampQuickForm')?.addEventListener('submit',event=>{event.preventDefault();const input=$('basecampQuickText'),content=input.value.trim(),tagId=$('basecampQuickTag').value;if(!content)return;const now=nowISO();userSettings.basecampMessages=[{id:makeId(),text:content.slice(0,5000),tagId,createdAt:now,updatedAt:now},...(userSettings.basecampMessages||[])].slice(0,100);saveUserSettings();input.value='';renderBasecampBoard();showToast('Publicado no Message Board.');});
  $('globalSearchOpenBtn').addEventListener('click',openGlobalSearch);$('globalSearchForm').addEventListener('submit',event=>{event.preventDefault();renderGlobalSearchResults();});$('globalSearchResults').addEventListener('click',handleGlobalSearchOpen);$('globalSearchClearBtn').addEventListener('click',()=>{$('globalSearchInput').value='';renderGlobalSearchResults();$('globalSearchInput').focus();});$('closeGlobalSearchBtn').addEventListener('click',()=>$('globalSearchDialog').close());$('closeGlobalSearchDetailBtn').addEventListener('click',()=>$('globalSearchDetailDialog').close());
  $('basecampBoardSearch')?.addEventListener('input',renderBasecampBoard);
  $('basecampBoardTagFilter')?.addEventListener('change',renderBasecampBoard);
  $('taskForm').addEventListener('submit',saveTaskFromForm);
  $('taskForm').addEventListener('keydown',event=>handlePopupKeyboard(event,'task'));
  $('taskForm').addEventListener('input',event=>{taskDialogDirty=true;if(event.target.matches('[data-task-checklist-text]'))resizeTaskChecklistTextarea(event.target);});
  $('taskForm').addEventListener('change',()=>{taskDialogDirty=true;});
  $('taskChecklistAddBtn').addEventListener('click',addTaskChecklistItem);
  $('taskChecklistList').addEventListener('click',event=>{const saveComment=event.target.closest('[data-save-checklist-comment]');if(saveComment){saveTaskChecklistComment(saveComment);return;}const button=event.target.closest('[data-remove-task-checklist-item]');if(!button)return;button.closest('[data-task-checklist-row]')?.remove();renderTaskChecklist(readTaskChecklistDraft(true),{completedOpen:Boolean($('taskChecklistList').querySelector('.task-checklist-completed')?.open)});taskDialogDirty=true;});
  $('taskChecklistList').addEventListener('change',event=>{const checkbox=event.target.closest('[data-task-checklist-done]');if(checkbox)handleTaskChecklistToggle(checkbox);});
  $('taskChecklistList').addEventListener('dragstart',handleTaskChecklistDragStart);
  $('taskChecklistList').addEventListener('dragover',handleTaskChecklistDragOver);
  $('taskChecklistList').addEventListener('drop',handleTaskChecklistDrop);
  $('taskChecklistList').addEventListener('keydown',event=>{if(event.target.matches('[data-task-checklist-text]')&&event.key==='Enter'&&!(event.ctrlKey||event.metaKey)&&!event.shiftKey){event.preventDefault();event.stopPropagation();addTaskChecklistItem();}});
  $('taskTagsToggle').addEventListener('click',()=>{const panel=$('taskExtraTagsPanel'),expanded=panel.hidden;panel.hidden=!expanded;$('taskTagsToggle').setAttribute('aria-expanded',String(expanded));$('taskTagsToggle').textContent=expanded?'− TAGS':'＋ TAG';if(expanded)panel.querySelector('input')?.focus();});
  $('taskRecurrence').addEventListener('change',()=>updateTaskRecurrenceUI(true));
  $('taskLinkToggle').addEventListener('click',()=>toggleLinkAttachment('task'));
  $('taskLinkRemove').addEventListener('click',()=>clearLinkAttachment('task'));
  $('closeTaskDialog').addEventListener('click',closeTaskDialogSafely);
  $('deleteTaskBtn').addEventListener('click',softDeleteTask);
  $('taskDialogCompleteBtn').addEventListener('click',completeTaskFromDialog);
  $('weekGrid').addEventListener('click',handleTaskClick);
  $('weekGrid').addEventListener('click',event=>{if(handleReminderMenuAction(event))return;handleGoogleTaskDone(event);});
  $('weekGrid').addEventListener('keydown',event=>{if(event.target.closest('.planner-calendar-events-open-day')&&(event.key==='Enter'||event.key===' ')){event.preventDefault();openDayDialog(event.target.closest('.planner-calendar-events-open-day').dataset.openDay);}});
  $('weekGrid').addEventListener('dblclick',handleDayAreaDoubleClick);
  $('homePage').addEventListener('click',handleTaskClick);
  $('dayDialogList').addEventListener('click',handleTaskClick);
  $('dayDialogList').addEventListener('click',event=>{if(handleReminderMenuAction(event))return;handleGoogleTaskDone(event);});
  $('dayCompletionCancelBtn').addEventListener('click',closeDayTaskCompletionConfirm);
  $('dayCompletionConfirmBtn').addEventListener('click',confirmDayTaskCompletion);
  $('dayCompletionConfirm').addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();closeDayTaskCompletionConfirm();}});
  $('planningList').addEventListener('click',handleTaskClick);
  $('completedList').addEventListener('click',handleTaskClick);
  for (const node of [$('weekGrid'),$('dayDialogList'),$('planningPanel'),$('planningBtn'),$('completedPanel'),$('completedBtn')]) {
    node.addEventListener('dragstart',handleDragStart);
    node.addEventListener('dragover',handleDragOver);
    node.addEventListener('drop',handleDrop);
  }
  $('weekPrevTop').addEventListener('click',()=>setWeek(addDays(weekStart,-7)));$('weekNextTop').addEventListener('click',()=>setWeek(addDays(weekStart,7)));$('weekAddTop').addEventListener('click',()=>openTaskDialog());
  $('prevWeekBtn').addEventListener('click',()=>setWeek(addDays(weekStart,-7)));
  $('nextWeekBtn').addEventListener('click',()=>setWeek(addDays(weekStart,7)));
  $('planningBtn').addEventListener('click',()=>togglePlannerSection('planning'));
  $('completedBtn').addEventListener('click',()=>togglePlannerSection('completed'));
  $('weekDockAddTaskBtn').addEventListener('click',()=>openTaskDialog());
  $('dayDialogList').addEventListener('click',event=>{if(!event.target.closest('#dayDialogMobileAddBtn'))return;const date=activeDayKind==='day'?activeDayDate:'',dialog=$('dayDialog'),token=dialog.dataset.historyToken||'';dialog.close();delete dialog.dataset.historyToken;openTaskDialog('',date,token);});
  $('planningMoreBtn').addEventListener('click',()=>{planningVisibleLimit+=12;renderTasks();});
  $('completedMoreBtn').addEventListener('click',()=>{completedVisibleLimit+=6;renderTasks();});
  $('dayDialogAddBtn').addEventListener('click',()=>{const date=activeDayKind==='day'?activeDayDate:'',dialog=$('dayDialog'),token=dialog.dataset.historyToken||'';dialog.close();delete dialog.dataset.historyToken;openTaskDialog('',date,token);});
  $('dayDialogPrevBtn').addEventListener('click',()=>navigateDayDialog(-1));
  $('dayDialogNextBtn').addEventListener('click',()=>navigateDayDialog(1));
  $('dayDialog').addEventListener('touchstart',handleDayDialogTouchStart,{passive:true});
  $('dayDialog').addEventListener('touchend',handleDayDialogTouchEnd,{passive:true});
  $('dayDialog').addEventListener('touchcancel',()=>{dayDialogTouchStart=null;},{passive:true});
  $('closeDayDialog').addEventListener('click',()=>$('dayDialog').close());
  $('dayDialogList').addEventListener('click',event=>{if(event.target.closest('#closeDayDialogOverdue'))$('dayDialog').close();});
  $('notesArchiveToggle')?.addEventListener('click',()=>{renderArchivedNotes();showAppDialog($('archivedNotesDialog'));});
  $('notesList').addEventListener('click',handleNotesClick);$('archivedNotesList')?.addEventListener('click',event=>{const action=event.target.closest('[data-archive-note]');if(action){toggleNoteArchive(action.dataset.archiveNote);renderArchivedNotes();event.stopPropagation();return;}handleNotesClick(event);setTimeout(()=>{if($('archivedNotesDialog')?.open)renderArchivedNotes();},0);});$('closeArchivedNotesDialog')?.addEventListener('click',()=>$('archivedNotesDialog').close());
  $('notesList').addEventListener('keydown',handleNoteKey);
  $('notesList').addEventListener('dragstart',handleNoteDragStart);
  $('notesList').addEventListener('dragover',handleNoteDragOver);
  $('notesList').addEventListener('drop',handleNoteDrop);
  $('noteForm').addEventListener('submit',saveNote);
  $('noteForm').addEventListener('keydown',event=>handlePopupKeyboard(event,'note'));
  $('noteForm').addEventListener('input',()=>{noteDialogDirty=true;});$('noteContentEditor')?.addEventListener('input',syncRichNoteContent);$('noteContentEditor')?.addEventListener('keydown',event=>{const format=noteFormatShortcut(event);if(format){event.preventDefault();applyNoteFormat('noteContent',format);}});
  $('noteForm').addEventListener('change',()=>{noteDialogDirty=true;});$('noteTagChoices').addEventListener('change',()=>{noteDialogDirty=true;const count=$('noteTagChoices').querySelectorAll('input:checked').length;$('noteTagsToggle').textContent=`＋ TAGS${count?` (${count})`:''}`;});
  $('noteTagsToggle')?.addEventListener('click',()=>{showAppDialog($('noteTagsDialog'));$('noteTagsToggle').setAttribute('aria-expanded','true');});$('closeNoteTagsDialog')?.addEventListener('click',()=>{$('noteTagsDialog').close();$('noteTagsToggle').setAttribute('aria-expanded','false');});$('noteTagsDialog')?.addEventListener('close',()=>$('noteTagsToggle').setAttribute('aria-expanded','false'));$('noteNewTagToggle').addEventListener('click',()=>{const open=$('noteNewTagRow').hidden;$('noteNewTagRow').hidden=!open;$('noteNewTagToggle').setAttribute('aria-expanded',String(open));if(open)$('noteNewTagName').focus();});
  $('noteNewTagAdd').addEventListener('click',createNoteTag);
  $('noteNewTagName').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();createNoteTag();}});
  $('noteLinkAddBtn').addEventListener('click',()=>{addLinkInput('noteLinksList');noteDialogDirty=true;});
  $('noteLinksList').addEventListener('click',event=>{const button=event.target.closest('[data-remove-note-link]');if(button){removeLinkInput('noteLinksList',button.dataset.removeNoteLink);noteDialogDirty=true;}});
  $('closeNoteDialog').addEventListener('click',closeNoteDialogSafely);
  $('deleteNoteBtn').addEventListener('click',softDeleteNoteFromDialog);
  $('lockNoteBtn').addEventListener('click',()=>requestPrivateMove($('noteId').value));
  $('loginBtn').addEventListener('click',signIn);
  $('signupBtn').addEventListener('click',signUp);
  $('logoutBtn').addEventListener('click',signOut);
  $('syncNowBtn').addEventListener('click',syncNow);
  document.querySelectorAll('.refresh-sync-action').forEach(button=>button.addEventListener('click',refreshAndSync));
  $('logForm').addEventListener('submit',saveLogFromForm);
  $('logsList').addEventListener('click',handleLogsClick);
  $('logsList').addEventListener('change',handleLogTagChange);
  document.querySelectorAll('[data-log-range]').forEach(button=>button.addEventListener('click',()=>setLogRange(button.dataset.logRange)));
  $('financeForm').addEventListener('submit',saveFinanceFromForm);
  $('financeForm').addEventListener('input',()=>{financeDialogDirty=true;});
  $('financeForm').addEventListener('change',()=>{financeDialogDirty=true;});
  $('financeCashboxSaveBtn').addEventListener('click',()=>{void saveFinanceCashbox();});
  $('financeCashboxWithdrawBtn').addEventListener('click',()=>{void withdrawFinanceCashbox();});
  $('financeCashboxWithdrawInput').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();void withdrawFinanceCashbox();}});
  $('calendarConnectBtn').addEventListener('click',()=>{void connectGoogleCalendar();});
  $('calendarSyncBtn').addEventListener('click',()=>{void syncGoogleCalendar(true);});
  $('calendarFilters').addEventListener('change',handleCalendarFilterChange);
  $('financeAddBtn').addEventListener('click',()=>openFinanceDialog());
  $('financePrevMonth').addEventListener('click',()=>shiftFinanceMonth(-1));
  $('financeNextMonth').addEventListener('click',()=>shiftFinanceMonth(1));
  $('financeEntriesList').addEventListener('click',handleFinanceClick);
  $('financeSummary').addEventListener('click',event=>{const card=event.target.closest('[data-finance-summary-open]');if(card)openFinanceSummaryDialog(card.dataset.financeSummaryOpen);});
  $('financeSummaryDialog').addEventListener('click',event=>{const rename=event.target.closest('[data-bank-rename]');if(rename){void renameBankTransaction(rename.dataset.bankRename);return;}handleFinanceClick(event);});
  $('financeSummaryDialog').addEventListener('keydown',event=>{const row=event.target.closest('.finance-bank-row[data-finance-open]');if(row&&(event.key==='Enter'||event.key===' ')){event.preventDefault();openFinanceDialog(row.dataset.financeOpen);}});
  $('closeFinanceSummaryDialog').addEventListener('click',()=>$('financeSummaryDialog').close());$('financeSummaryPrevMonth')?.addEventListener('click',()=>shiftFinanceSummaryMonth(-1));$('financeSummaryNextMonth')?.addEventListener('click',()=>shiftFinanceSummaryMonth(1));
  $('financeUpcomingList').addEventListener('click',handleFinanceClick);
  $('plannerUpcomingIncomeList').addEventListener('click',handleFinanceClick);
  $('householdBucketsGrid').addEventListener('click',event=>{const edit=event.target.closest('[data-household-bill-edit]');if(edit){openHouseholdBillEditor(edit.dataset.householdBillEdit);return;}const remove=event.target.closest('[data-household-bill-delete]');if(remove){void deleteHouseholdBill(remove.dataset.householdBillDelete);return;}const button=event.target.closest('[data-household-bill-toggle]');if(button){void toggleHouseholdBillPaid(button.dataset.householdBillToggle);return;}const deposit=event.target.closest('[data-savings-goal-deposit]');if(deposit)void saveSavingsGoalDeposit(deposit.closest('[data-savings-goal-form]'));const withdrawal=event.target.closest('[data-savings-goal-withdraw]');if(withdrawal)void withdrawSavingsGoal(withdrawal.closest('[data-savings-goal-withdraw-form]'));});
  $('householdBucketsGrid').addEventListener('submit',event=>{const form=event.target.closest('[data-savings-goal-form]');if(form){event.preventDefault();void saveSavingsGoalDeposit(form);return;}const withdrawal=event.target.closest('[data-savings-goal-withdraw-form]');if(withdrawal){event.preventDefault();void withdrawSavingsGoal(withdrawal);}});
  $('householdBillAddBtn').addEventListener('click',()=>openHouseholdBillEditor());
  $('householdBillForm').addEventListener('submit',event=>{event.preventDefault();void saveHouseholdBill(event.currentTarget);});
  $('closeHouseholdBillDialog').addEventListener('click',()=>$('householdBillDialog').close());
  $('householdPaymentDeductBtn').addEventListener('click',()=>{void completeHouseholdBillPayment(true);});
  $('householdPaymentKeepBtn').addEventListener('click',()=>{void completeHouseholdBillPayment(false);});
  $('closeHouseholdPaymentDialog').addEventListener('click',()=>$('householdPaymentDialog').close());
  $('financeRecurrence').addEventListener('change',updateFinanceRecurrenceUI);
  $('closeFinanceDialog').addEventListener('click',()=>$('financeDialog').close());
  document.querySelectorAll('[data-theme-choice]').forEach(button=>button.addEventListener('click',()=>setTheme(button.dataset.themeChoice)));
  $('layoutPreference')?.addEventListener('change',event=>setLayoutPreference(event.target.value));
  $('drivePreviewClose')?.addEventListener('click',closeDrivePreview);$('drivePreviewDialog')?.addEventListener('click',event=>{if(event.target===$('drivePreviewDialog'))closeDrivePreview();});document.addEventListener('keydown',event=>{if(event.key==='Escape'&&$('drivePreviewDialog')?.open)closeDrivePreview();});  $('driveConnectBtn')?.addEventListener('click',connectDriveAccount);$('driveDisconnectBtn')?.addEventListener('click',disconnectDrive);bindDriveAttachments();
  if(compactViewportQuery.addEventListener)compactViewportQuery.addEventListener('change',handleViewportLayoutChange);else compactViewportQuery.addListener(handleViewportLayoutChange);
  $('financeDeleteBtn').addEventListener('click',()=>deleteFinanceEntry($('financeId').value));
  $('financeStopSeriesBtn').addEventListener('click',()=>stopFinanceSeries($('financeId').value));
    $('notesDockAddBtn').addEventListener('click',()=>{if(privateNotesMode){if(privateNotesUnlocked)openPrivateNoteEditor();else showToast('Desbloqueie as Notas privadas primeiro.');}else openNoteDialog();});
  $('regularNotesTab').addEventListener('click',()=>setNotesMode('public'));
  $('privateNotesTab').addEventListener('click',()=>setNotesMode('private'));
  $('privateSetupForm').addEventListener('submit',event=>{void createPrivateVault(event);});
  $('privateUnlockForm').addEventListener('submit',event=>{void unlockPrivateVault(event);});
  $('privateNoteForm').addEventListener('submit',event=>{void savePrivateNote(event);});
  $('privateNoteForm').addEventListener('input',()=>{privateNoteDirty=true;});
  $('privateNoteForm').addEventListener('change',()=>{privateNoteDirty=true;});
  $('privateNoteForm').addEventListener('keydown',event=>{if(event.target.id!=='privateNoteContent')return;const format=noteFormatShortcut(event);if(format){event.preventDefault();applyNoteFormat('privateNoteContent',format);}});
  $('privateNoteLinkAddBtn').addEventListener('click',()=>{addLinkInput('privateNoteLinksList');privateNoteDirty=true;});
  $('privateNoteLinksList').addEventListener('click',event=>{const button=event.target.closest('[data-remove-note-link]');if(button){removeLinkInput('privateNoteLinksList',button.dataset.removeNoteLink);privateNoteDirty=true;}});
  $('privateNewNoteBtn').addEventListener('click',()=>openPrivateNoteEditor());
  $('privateLockBtn').addEventListener('click',()=>{void lockPrivateNotes();});
  $('privateCancelEditBtn').addEventListener('click',()=>{privateNoteDirty=false;$('privateNoteForm').reset();$('privateNoteForm').hidden=true;$('privateNoteId').value='';});
  $('privateNotesList').addEventListener('click',handlePrivateNotesClick);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&privateNotesUnlocked)privateHiddenAt=Date.now();else if(privateHiddenAt&&Date.now()-privateHiddenAt>=5*60*1000)lockPrivateNotes();if(document.visibilityState==='visible'&&calendarTokenIsValid()&&userSettings.calendarIds.length&&!calendarSyncInProgress)void syncGoogleCalendar(false);});

  $('exportBtn').addEventListener('click',exportBackup);
  window.addEventListener('focus',syncTasksOnForeground);
  document.addEventListener('dragend',()=>{handleDragEnd();noteDragId='';checklistDragId='';checklistDragGroup='';clearDropStyles();});
  document.addEventListener('pointerdown',startPointerDrag,true);
  document.addEventListener('pointermove',movePointerDrag,{passive:false});
  document.addEventListener('pointerup',event=>finishPointerDrag(event),true);
  document.addEventListener('pointercancel',event=>finishPointerDrag(event,true),true);
  document.addEventListener('touchstart',startTouchDrag,{capture:true,passive:false});
  document.addEventListener('touchmove',moveTouchDrag,{capture:true,passive:false});
  document.addEventListener('touchend',event=>finishTouchDrag(event),true);
  document.addEventListener('touchcancel',event=>finishTouchDrag(event,true),true);
  for(const dialog of document.querySelectorAll('dialog')){
    dialog.addEventListener('cancel',event=>{event.preventDefault();handleDialogBack(dialog);});
    dialog.addEventListener('close',()=>{
      const token=dialog.dataset.historyToken;if(!token)return;
      delete dialog.dataset.historyToken;
      if(history.state?.tnmDialogToken===token)history.back();
    });
    dialog.addEventListener('click',event=>{
      if(event.target!==dialog)return;
      const rect=dialog.getBoundingClientRect();
      if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom){
        closeFloatingActionMenu();
        if(dialog.id==='taskDialog')closeTaskDialogSafely();else if(dialog.id==='noteDialog')closeNoteDialogSafely();else if(dialog.open)dialog.close();
      }
    });
  }
  window.addEventListener('popstate',event=>{
    const openDialogs=Array.from(document.querySelectorAll('dialog[open]'));
    const dialog=openDialogs[openDialogs.length-1];if(!dialog)return;
    if(dialog.dataset.historyToken&&event.state?.tnmDialogToken===dialog.dataset.historyToken)return;
    handleDialogBack(dialog);
    if(dialog.open)pushDialogHistory(dialog);
  });
  document.addEventListener('click',captureActionMenuClick,true);
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&floatingActionMenu){event.preventDefault();event.stopPropagation();closeFloatingActionMenu();}},true);
  document.addEventListener('scroll',()=>{if(floatingActionMenu)closeFloatingActionMenu();},true);
  window.addEventListener('resize',()=>updateNavIndicator());
  window.addEventListener('online',()=>{ if (session?.user?.id) void syncCloud();if(calendarTokenIsValid()&&userSettings.calendarIds.length&&!calendarSyncInProgress)void syncGoogleCalendar(false); });


  let googleTaskEditingId='';
  function showGoogleTaskDetail(item){const dialog=$('googleTaskDetailDialog'),title=$('googleTaskDetailTitle'),body=$('googleTaskDetailBody'),edit=$('googleTaskDetailEdit');if(!dialog||!title||!body)return;title.textContent=item.title||'Lembrete do Google Tasks';body.textContent=String(item.notes||'').replace(/^TNM-REMINDER-ID:[^\n]*\n?/,'').trim()||'Este lembrete não tem detalhes adicionais.';if(edit)edit.dataset.googleTaskEdit=item.id;showAppDialog(dialog);}
  $('googleTaskDetailEdit')?.addEventListener('click',()=>{const item=googleTasksCache.find(row=>row.id===$('googleTaskDetailEdit')?.dataset.googleTaskEdit);if(!item)return;const sourceId=taskIdFromGoogleTask(item),source=tasks.find(task=>task.id===sourceId&&!task.deletedAt);$('googleTaskDetailDialog')?.close();if(source){openTaskDialog(source.id);return;}googleTaskEditingId=item.id;$('googleTaskEditTitle').value=item.title||'';$('googleTaskEditNotes').value=String(item.notes||'').replace(/^TNM-REMINDER-ID:[^\n]*\n?/,'').trim();$('googleTaskEditDue').value=String(item.due||'').slice(0,10);showAppDialog($('googleTaskEditDialog'));});
  $('googleTaskEditForm')?.addEventListener('submit',async event=>{event.preventDefault();const item=googleTasksCache.find(row=>row.id===googleTaskEditingId);if(!item)return;try{const token=await ensureGoogleWriteToken(),due=$('googleTaskEditDue').value||null,updated=await googleCalendarApi(`https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(item.taskListId||googleTaskListId)}/tasks/${encodeURIComponent(item.id)}`,token,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:$('googleTaskEditTitle').value.trim(),notes:$('googleTaskEditNotes').value,due:due?`${due}T00:00:00.000Z`:null})});if(!updated?.id)throw new Error('O Google não confirmou as alterações.');Object.assign(item,updated,{taskListId:item.taskListId||googleTaskListId});$('googleTaskEditDialog').close();googleTaskEditingId='';refreshGoogleTaskViews();showToast('Lembrete atualizado no Google Tasks.');}catch(error){showToast(`Não consegui atualizar o lembrete: ${error.message}`);}});
  $('googleTaskEditClose')?.addEventListener('click',()=>$('googleTaskEditDialog')?.close());
  $('workFolderEditForm')?.addEventListener('submit',saveWorkFolder);$('workFolderAddTask')?.addEventListener('click',()=>{const folder=userSettings.workFolders.find(item=>item.id===activeWorkFolderId);if(!folder)return;pendingKanbanAddState='todo';pendingTaskFolderId=folder.id;openTaskDialog('');});$('closeWorkFolderDialog')?.addEventListener('click',()=>$('workFolderDialog').close());$('closeWorkFolderEditDialog')?.addEventListener('click',()=>$('workFolderEditDialog').close());$('googleTasksConnectBtn')?.addEventListener('click',()=>void connectGoogleTasks());$('googleTasksMigrateBtn')?.addEventListener('click',()=>void migrateTnmReminders().catch(error=>showToast(`Migração interrompida: ${error.message}`)));
  $('calendarEventCreateForm')?.addEventListener('submit',async event=>{event.preventDefault();const date=$('calendarCreateDate').value,start=$('calendarCreateStart').value,end=$('calendarCreateEnd').value;if(!date||!start||!end||end<=start){showToast('Confira a data e os horários do evento.');return;}const startAt=new Date(`${date}T${start}:00-03:00`).toISOString(),endAt=new Date(`${date}T${end}:00-03:00`).toISOString();try{const created=await createGoogleCalendarEvent($('calendarCreateTitle').value,startAt,endAt,$('calendarCreateDescription').value);if(created?.id){calendarEvents.push(normalizeCalendarEvent({...created,id:`giovanni.p.rimoli@gmail.com:${created.id}`,calendarId:'giovanni.p.rimoli@gmail.com'}));setCalendarEvents(calendarEvents);$('calendarEventCreateDialog').close();$('calendarEventCreateForm').reset();showToast('Evento criado no Google Calendar.');}else showToast('O Google não confirmou a criação do evento.');}catch(error){showToast(`Não consegui criar o evento: ${error.message}`);}});
  $('googleTaskCreateForm')?.addEventListener('submit',async event=>{event.preventDefault();try{const created=await createGoogleTask($('googleTaskTitle').value,$('googleTaskDue').value,$('googleTaskNotes').value);if(created?.id){googleTasksCache.push({...created,taskListId:googleTaskListId});refreshGoogleTaskViews();$('googleTaskCreateDialog').close();$('googleTaskCreateForm').reset();showToast('Lembrete criado no Google Tasks.');}else showToast('O Google não confirmou a criação do lembrete.');}catch(error){showToast(`Não consegui criar o lembrete: ${error.message}`);}});
  function handleGoogleReminderControls(event){const calendarConnect=event.target.closest('[data-connect-calendar]');if(calendarConnect){event.preventDefault();void connectGoogleCalendar();return;}const migrate=event.target.closest('[data-migrate-tnm-reminders]');if(migrate){event.preventDefault();void migrateTnmReminders().catch(error=>showToast(`Migração interrompida: ${error.message}`));return;}const add=event.target.closest('[data-kanban-add="events"],[data-kanban-add="reminders"]');if(!add)return;event.preventDefault();const eventDialog=add.dataset.kanbanAdd==='events',dialog=$(eventDialog?'calendarEventCreateDialog':'googleTaskCreateDialog');if(calendarTokenIsValid())showAppDialog(dialog);else void ensureGoogleWriteToken().then(()=>showAppDialog(dialog)).catch(error=>showToast(error.message));}
  $('kanbanBoard').addEventListener('click',handleGoogleReminderControls);$('kanbanColumnDialog').addEventListener('click',handleGoogleReminderControls);
  function handleGoogleTaskDone(event){const done=event.target.closest('[data-google-task-done]');if(done){event.preventDefault();event.stopPropagation();void completeGoogleTask(done.dataset.googleTaskDone).catch(error=>showToast(`Não consegui concluir: ${error.message}`));return;}const googleEdit=event.target.closest('[data-google-task-edit]');if(googleEdit){event.preventDefault();event.stopPropagation();const item=googleTasksCache.find(row=>row.id===googleEdit.dataset.googleTaskEdit);if(item)showGoogleTaskDetail(item);return;}const google=event.target.closest('[data-google-task-id]');if(google){event.preventDefault();event.stopPropagation();const item=googleTasksCache.find(row=>row.id===google.dataset.googleTaskId);if(item)showGoogleTaskDetail(item);return;}const edit=event.target.closest('[data-edit-task]');if(edit&&event.target.closest('.kanban-reminder-row,.kanban-quote-task')){event.preventDefault();event.stopImmediatePropagation();openTaskDialog(edit.dataset.editTask);return;}const row=event.target.closest('[data-reminder-row]');if(!row||event.target.closest('button,summary,a,input,select'))return;const task=tasks.find(item=>item.id===row.dataset.reminderRow&&!item.deletedAt);if(task)openTaskDialog(task.id);}
  $('kanbanBoard').addEventListener('click',handleGoogleTaskDone);$('kanbanColumnDialog').addEventListener('click',handleGoogleTaskDone);$('googleTaskDetailClose')?.addEventListener('click',()=>$('googleTaskDetailDialog')?.close());
  document.querySelectorAll('[data-close-calendar-create]').forEach(button=>button.addEventListener('click',()=>$('calendarEventCreateDialog').close()));document.querySelectorAll('[data-close-google-task]').forEach(button=>button.addEventListener('click',()=>$('googleTaskCreateDialog').close()));
  async function refreshGoogleTasks(){try{googleTasksCache=await loadGoogleTasks();refreshGoogleTaskViews();}catch(error){console.warn('Google Tasks sync unavailable',error);}}

    applyTheme();applyLayoutPreference(false);attachDateQuickButtons();new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1)attachDateQuickButtons(node);}).observe(document.body,{childList:true,subtree:true});renderAll(); setPage(currentPage); startAutomaticBackup(); startCalendarAutoSync(); void initializeAuth();if(googleWriteScopesGranted&&calendarTokenIsValid())void refreshGoogleTasks();
  try{if(sessionStorage.getItem('tnm.refresh.completed')==='1'){sessionStorage.removeItem('tnm.refresh.completed');showToast(session?.access_token?'TNM atualizado. Sincronização em andamento.':'TNM atualizado.',4000);}}catch{}
})();
