/* Campuspilot — CALENDAR page logic (month/year navigation, campus +
   personal events, filters, add-schedule modal, event-detail modal). */

var MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];
function monthName(m){ return MONTH_NAMES[m-1]; }
function pad2(n){ return n < 10 ? '0'+n : ''+n; }
function daysInMonth(y,m){ return new Date(y, m, 0).getDate(); }
function firstWeekday(y,m){ return new Date(y, m-1, 1).getDay(); }

/* "Today" always tracks the real, current date -- not a fixed demo
   date -- so it keeps changing day to day on its own. (The September
   2026 seed events below are last year's/last semester's history from
   "today"'s point of view; they stay browsable by navigating the
   month picker back to September, same as any other past month.) */
var TODAY = (function(){
  var d = new Date();
  return {year: d.getFullYear(), month: d.getMonth() + 1, date: d.getDate()};
})();

/* Campus events are admin-managed data, registered through the same
   "+ Add Schedule" modal on this page (see openAddModal/addSchedule
   below -- it behaves differently for an admin session), persisted
   under CAL_STORE_KEY so they show up to every student immediately.
   CAMPUS_EVENTS_SEED is only the one-time starting content the store
   is initialized with on first load.

   Category (cat) is one of 'official' / 'career' / 'food' / 'deadline'
   -- what KIND of event it is. RSVP is a separate, orthogonal concern:
   any category can optionally carry an rsvpLink (the admin's Google
   Form / Microsoft Forms / etc. URL for that event); its mere presence
   is what turns on the RSVP button for students, rather than a
   dedicated "RSVP-required" category of its own. Bumped to .v2 since
   older saved events used a different shape (a 'rsvp' category plus a
   separate 'career' checkbox flag). */
var CAL_STORE_KEY = 'campuspilot.calendar.events.v2';
/* No seed/demo events -- the calendar starts genuinely empty until an
   admin registers a real official event via "+ Add Schedule". Students
   just see an empty month grid (and "No events today" in the day-detail
   areas that read this list) until that happens, same as any other
   empty-state in this app. */
var CAMPUS_EVENTS_SEED = [];
function calLoadEvents(){
  try {
    var raw = localStorage.getItem(CAL_STORE_KEY);
    if(raw) return JSON.parse(raw);
  } catch(e){}
  try { localStorage.setItem(CAL_STORE_KEY, JSON.stringify(CAMPUS_EVENTS_SEED)); } catch(e){}
  return CAMPUS_EVENTS_SEED.slice();
}
function calPersistEvents(){
  try { localStorage.setItem(CAL_STORE_KEY, JSON.stringify(CAMPUS_EVENTS)); } catch(e){}
  if(typeof cpSyncPush === 'function') cpSyncPush(CAL_STORE_KEY, CAMPUS_EVENTS);
}
var CAMPUS_EVENTS = calLoadEvents();
/* Pick up a change made from another tab/page immediately. */
window.addEventListener('storage', function(e){
  if(e.key === CAL_STORE_KEY){ CAMPUS_EVENTS = calLoadEvents(); renderCalendar(); }
});
/* Personal Schedule is each student's own private calendar, not a
   shared campus list -- so it's keyed by the signed-in account's unid
   and loaded/saved only for that one account (never for admin: see
   calPersonalKey, and the [data-role="student"] Personal Schedule
   toggle in index.html that keeps the feature out of the admin view
   entirely). calLoadPersonal() is called once SESSION exists (from the
   inline script at the bottom of index.html, after requireSession()),
   since this file itself loads before that. */
var CAL_PERSONAL_KEY = 'campuspilot.calendar.personal.v1';
/* No seed/demo entries -- a new account's Personal Schedule starts
   genuinely empty until the student adds their own events. */
var CAL_PERSONAL_SEED = [];
var personalEvents = []; /* {year,month,date,title,time}; populated per-account by calLoadPersonal() */
function calPersonalKey(){
  return (typeof SESSION !== 'undefined' && SESSION && SESSION.role === 'student' && SESSION.unid) ? SESSION.unid : null;
}
function calLoadPersonal(){
  var key = calPersonalKey();
  if(!key){ personalEvents = []; return; }
  var all = {};
  try { all = JSON.parse(localStorage.getItem(CAL_PERSONAL_KEY)) || {}; } catch(e){}
  if(!(key in all) || !Array.isArray(all[key])){
    /* first time this account opens Calendar (or its stored record got
       corrupted/was left over from an older data shape): seed it with
       the demo's own two examples, same as before -- just scoped to
       this one account now instead of shared globally with everyone.
       The Array.isArray guard matters: without it, a non-array leftover
       value here gets assigned straight into personalEvents below, and
       the next personalEvents.filter()/.forEach() call throws -- which
       silently aborts the rest of the page's init script (including
       mountNavRail()), leaving the left nav rail empty. */
    all[key] = CAL_PERSONAL_SEED.slice();
    try { localStorage.setItem(CAL_PERSONAL_KEY, JSON.stringify(all)); } catch(e){}
  }
  personalEvents = all[key];
}
function calSavePersonal(){
  var key = calPersonalKey();
  if(!key) return;
  var all = {};
  try { all = JSON.parse(localStorage.getItem(CAL_PERSONAL_KEY)) || {}; } catch(e){}
  all[key] = personalEvents;
  try { localStorage.setItem(CAL_PERSONAL_KEY, JSON.stringify(all)); } catch(e){}
  if(typeof cpSyncPush === 'function') cpSyncPush(CAL_PERSONAL_KEY, all);
}

/* My RSVPs: which RSVP-able events (an event is RSVP-able simply by
   having an rsvpLink) THIS student has actually confirmed they
   submitted the form for -- same per-account scoping as Personal
   Schedule above (never shared between students, never shown to
   admin), but tracked as a list of event ids rather than full event
   records, since the event itself still lives in the one shared
   CAMPUS_EVENTS list. Clicking "Open RSVP Form" does NOT add an event
   here by itself -- only checking "I've submitted the form" in the
   event-detail modal does (see openCalModal). */
var CAL_RSVP_KEY = 'campuspilot.calendar.myrsvps.v1';
var myRsvpIds = [];
function calLoadMyRsvps(){
  var key = calPersonalKey();
  if(!key){ myRsvpIds = []; return; }
  var all = {};
  try { all = JSON.parse(localStorage.getItem(CAL_RSVP_KEY)) || {}; } catch(e){}
  myRsvpIds = Array.isArray(all[key]) ? all[key] : [];
}
function calSaveMyRsvps(){
  var key = calPersonalKey();
  if(!key) return;
  var all = {};
  try { all = JSON.parse(localStorage.getItem(CAL_RSVP_KEY)) || {}; } catch(e){}
  all[key] = myRsvpIds;
  try { localStorage.setItem(CAL_RSVP_KEY, JSON.stringify(all)); } catch(e){}
  if(typeof cpSyncPush === 'function') cpSyncPush(CAL_RSVP_KEY, all);
}
function calIsRsvpd(eventId){ return !!eventId && myRsvpIds.indexOf(eventId) !== -1; }
function calSetRsvpd(eventId, done){
  if(!eventId) return;
  var idx = myRsvpIds.indexOf(eventId);
  if(done && idx === -1) myRsvpIds.push(eventId);
  if(!done && idx !== -1) myRsvpIds.splice(idx, 1);
  calSaveMyRsvps();
}

var viewYear = TODAY.year, viewMonth = TODAY.month;

/* ---------------- event-detail modal wiring (shared/modal.js) ---------------- */
/* cat -> {color, label}: color drives both the chip's border/fill
   (.ev-chip--<cat> in calendar.css) and the modal badge color
   (.badge.<color>); label is the modal badge's fallback text when the
   event has no host (org) of its own. */
var CAL_CAT_META = {
  official: {color:'granite', label:'Campus Event'},
  career:   {color:'teal',    label:'Career Event'},
  food:     {color:'gold',    label:'Free Food Event'},
  deadline: {color:'red',     label:'Deadline'},
  personal: {color:'green',   label:'Personal Schedule'}
};
var chipCounter = 0;
function registerEventDetail(e, cat, personalIdx){
  var key = 'cal-evt-' + (chipCounter++);
  var meta = CAL_CAT_META[cat] || CAL_CAT_META.official;
  var when = monthName(e.month) + ' ' + e.date + ', ' + e.year + (e.time ? ' · ' + e.time : '');
  var rows = [];
  if(cat === 'personal'){
    /* A personal entry has no location/host/contact/perks at all --
       showing those as a wall of "—" only confused people, so a personal
       event's card just gets the one row that actually applies, plus
       Edit/Delete buttons (wired up below) in place of the RSVP section. */
    rows.push({color: meta.color, icon:'calendar', label:'Date/Time', value: when});
  } else {
    /* Every official-type event shows the same five rows, in the same
       order, so the card's height (and the A4-ratio poster panel beside
       it) stays consistent from event to event -- a field the source
       data doesn't have just shows as "—" instead of being left out. */
    rows.push({color: meta.color, icon:'calendar', label:'Date/Time', value: when});
    rows.push({color:'granite', icon:'pin', label:'Location', value: e.location || '—'});
    rows.push({color:'granite', icon:'people', label:'Host', value: e.org || '—'});
    rows.push({color:'granite', icon:'mail', label:'Contact', value: e.contact || '—'});
    rows.push({color:'gold', icon:'food', label:'Perks', value: e.perks || '—'});
  }
  EVENTS_DETAIL[key] = {
    badge: e.org || meta.label,
    title: e.title,
    rows: rows,
    badgeClass: meta.color,
    poster: e.poster || null,
    rsvpLink: e.rsvpLink || null,
    eventId: e.id || null,
    isPersonal: cat === 'personal',
    personalIdx: (typeof personalIdx === 'number') ? personalIdx : null
  };
  return key;
}
/* Placeholder markup for events with no admin-uploaded poster photo
   (the default state for every event until one is added). */
var CAL_POSTER_PLACEHOLDER = '<svg width="120" height="120" viewBox="0 0 24 24" fill="none" stroke="#8B93A0" stroke-width="1.3"><rect x="4" y="6" width="16" height="14" rx="2"/><path d="M8 4v4M16 4v4M4 10h16"/><path d="M8 14h2M8 17h2M14 14h2M14 17h2"/></svg>';
var calCurrentModalKey = null;
function openCalModal(key){
  var det = EVENTS_DETAIL[key];
  calCurrentModalKey = key;
  calResetPersonalDeleteArm();
  calResetOfficialDeleteArm();
  openModal(key);
  var b = document.getElementById('modal-badge');
  if(b) b.className = 'badge ' + (det.badgeClass || 'red');
  var personalActions = document.getElementById('modal-personal-actions');
  if(personalActions) personalActions.classList.toggle('hidden', !det.isPersonal);
  /* Admin editing/deleting an Official/RSVP/Free-Food event -- the
     mirror of modal-personal-actions above, but for CAMPUS_EVENTS
     records (det.eventId) instead of a student's own personalEvents. */
  var officialAdminActions = document.getElementById('modal-official-admin-actions');
  if(officialAdminActions) officialAdminActions.classList.toggle('hidden', !(calIsAdmin() && !det.isPersonal && det.eventId));
  var rsvpSection = document.getElementById('modal-rsvp-section');
  var rsvpLinkEl = document.getElementById('modal-rsvp-link');
  var rsvpDoneWrap = document.getElementById('modal-rsvp-done-wrap');
  var rsvpDoneBox = document.getElementById('modal-rsvp-done');
  if(rsvpSection){
    if(det.rsvpLink){
      /* Same RSVP section for admin and student now -- no more
         "here's what a student would see" stand-in text for admin;
         checking the box behaves identically for both (for admin it
         simply has no visible effect anywhere else, since
         calSetRsvpd/calIsRsvpd are no-ops without a student unid). */
      rsvpSection.style.display = '';
      if(rsvpLinkEl) rsvpLinkEl.href = det.rsvpLink;
      if(rsvpDoneWrap) rsvpDoneWrap.classList.remove('hidden');
      if(rsvpDoneBox){
        rsvpDoneBox.checked = calIsRsvpd(det.eventId);
        rsvpDoneBox.onchange = function(){
          calSetRsvpd(det.eventId, this.checked);
          renderCalendar();
        };
      }
    } else {
      rsvpSection.style.display = 'none';
    }
  }
  var posterEl = document.getElementById('modal-poster');
  if(posterEl){
    posterEl.innerHTML = det.poster ? '<img src="' + det.poster + '" alt="Event poster">' : CAL_POSTER_PLACEHOLDER;
  }
}

/* Edit/Delete for a personal schedule entry, from inside its detail
   modal. Delete uses the two-click "arm then confirm" pattern (not
   window.confirm/alert) since this app is also viewed inside a
   sandboxed preview where native confirm() dialogs are silently
   auto-dismissed and would make the button a silent no-op there. */
var calPersonalDeleteArmed = false;
var calPersonalDeleteArmTimer = null;
function calResetPersonalDeleteArm(){
  calPersonalDeleteArmed = false;
  clearTimeout(calPersonalDeleteArmTimer);
  var btn = document.getElementById('modal-personal-delete-btn');
  var label = document.getElementById('modal-personal-delete-label');
  if(btn) btn.classList.remove('armed');
  if(label) label.textContent = 'Delete';
}
function calEditPersonalFromModal(){
  var det = EVENTS_DETAIL[calCurrentModalKey];
  if(!det || !det.isPersonal || det.personalIdx === null) return;
  closeModal();
  openAddModal(det.personalIdx);
}
function calDeletePersonalFromModal(){
  var det = EVENTS_DETAIL[calCurrentModalKey];
  if(!det || !det.isPersonal || det.personalIdx === null) return;
  if(!calPersonalDeleteArmed){
    calPersonalDeleteArmed = true;
    var btn = document.getElementById('modal-personal-delete-btn');
    var label = document.getElementById('modal-personal-delete-label');
    if(btn) btn.classList.add('armed');
    if(label) label.textContent = 'Click again to confirm';
    clearTimeout(calPersonalDeleteArmTimer);
    calPersonalDeleteArmTimer = setTimeout(calResetPersonalDeleteArm, 4000);
    return;
  }
  calResetPersonalDeleteArm();
  var removed = personalEvents.splice(det.personalIdx, 1)[0];
  calSavePersonal();
  closeModal();
  renderCalendar();
  showToast('Deleted "' + (removed ? removed.title : 'event') + '" from your Personal Schedule');
}

/* Edit/Delete for an Official/RSVP/Free-Food event, admin-only, from
   inside its detail modal -- same two-click arm-then-confirm delete
   pattern as the personal version above, kept as a separate armed
   state/timer since the two action blocks can never be visible at the
   same time (a modal is either a personal entry or an official one)
   but resetting one must never interfere with the other. */
var calOfficialDeleteArmed = false;
var calOfficialDeleteArmTimer = null;
function calResetOfficialDeleteArm(){
  calOfficialDeleteArmed = false;
  clearTimeout(calOfficialDeleteArmTimer);
  var btn = document.getElementById('modal-official-delete-btn');
  var label = document.getElementById('modal-official-delete-label');
  if(btn) btn.classList.remove('armed');
  if(label) label.textContent = 'Delete';
}
function calEditOfficialFromModal(){
  var det = EVENTS_DETAIL[calCurrentModalKey];
  if(!det || det.isPersonal || !det.eventId) return;
  closeModal();
  openAddModal(null, det.eventId);
}
function calDeleteOfficialFromModal(){
  var det = EVENTS_DETAIL[calCurrentModalKey];
  if(!det || det.isPersonal || !det.eventId) return;
  if(!calOfficialDeleteArmed){
    calOfficialDeleteArmed = true;
    var btn = document.getElementById('modal-official-delete-btn');
    var label = document.getElementById('modal-official-delete-label');
    if(btn) btn.classList.add('armed');
    if(label) label.textContent = 'Click again to confirm';
    clearTimeout(calOfficialDeleteArmTimer);
    calOfficialDeleteArmTimer = setTimeout(calResetOfficialDeleteArm, 4000);
    return;
  }
  calResetOfficialDeleteArm();
  var idx = -1;
  for(var i = 0; i < CAMPUS_EVENTS.length; i++){ if(CAMPUS_EVENTS[i].id === det.eventId){ idx = i; break; } }
  if(idx === -1) return;
  var removed = CAMPUS_EVENTS.splice(idx, 1)[0];
  calPersistEvents();
  closeModal();
  renderCalendar();
  showToast('Deleted "' + (removed ? removed.title : 'event') + '" from the Calendar');
}

function makeChip(e){
  var span = document.createElement('span');
  span.className = 'ev-chip ev-chip--' + e.cat + ' clickable';
  span.setAttribute('data-cat', e.cat);
  if(e.id) span.setAttribute('data-event-id', e.id);
  var prefix = (e.rsvpLink && calIsRsvpd(e.id)) ? "[RSVP'd] " : '';
  var bits = [prefix + e.title];
  if(e.location) bits.push('— ' + e.location);
  if(e.time) bits.push('· ' + e.time);
  span.textContent = bits.join(' ');
  var key = registerEventDetail(e, e.cat);
  span.addEventListener('click', function(){ openCalModal(key); });
  return span;
}

function makePersonalChip(e){
  var span = document.createElement('span');
  span.className = 'ev-chip ev-chip--personal clickable';
  span.setAttribute('data-cat', 'personal');
  span.textContent = '[Personal] ' + e.title + (e.time ? ' · ' + e.time : '');
  var idx = personalEvents.indexOf(e);
  var key = registerEventDetail(e, 'personal', idx);
  span.addEventListener('click', function(){ openCalModal(key); });
  return span;
}

/* ---------------- calendar grid rendering ---------------- */
function makeCell(num, dim, realDate, isToday){
  var cell = document.createElement('div');
  cell.className = 'cal-cell' + (isToday ? ' today' : '');
  if(!dim) cell.setAttribute('data-date', String(realDate));
  if(dim){
    cell.innerHTML = '<div class="cal-date dim">' + num + '</div>';
    return cell;
  }
  if(isToday){
    cell.innerHTML = '<div class="date-row"><span class="cal-date" style="color:#BE0000;">' + num + '</span><span class="today-chip">TODAY</span></div>';
  } else {
    cell.innerHTML = '<div class="cal-date">' + num + '</div>';
  }
  CAMPUS_EVENTS.filter(function(e){ return e.year === viewYear && e.month === viewMonth && e.date === num; })
    .forEach(function(e){ cell.appendChild(makeChip(e)); });
  personalEvents.filter(function(e){ return e.year === viewYear && e.month === viewMonth && e.date === num; })
    .forEach(function(e){ cell.appendChild(makePersonalChip(e)); });
  return cell;
}

function renderCalendar(){
  var body = document.getElementById('cal-body');
  body.innerHTML = '';
  var numDays = daysInMonth(viewYear, viewMonth);
  var startDow = firstWeekday(viewYear, viewMonth);
  var prevY = viewMonth === 1 ? viewYear - 1 : viewYear;
  var prevM = viewMonth === 1 ? 12 : viewMonth - 1;
  var prevDays = daysInMonth(prevY, prevM);

  for(var i = 0; i < startDow; i++){
    body.appendChild(makeCell(prevDays - startDow + 1 + i, true, null, false));
  }
  for(var d = 1; d <= numDays; d++){
    var isToday = (viewYear === TODAY.year && viewMonth === TODAY.month && d === TODAY.date);
    body.appendChild(makeCell(d, false, d, isToday));
  }
  var totalCells = startDow + numDays;
  var trailing = (7 - (totalCells % 7)) % 7;
  for(var j = 1; j <= trailing; j++){
    body.appendChild(makeCell(j, true, null, false));
  }

  renderRightPanel();
  updateFilterCounts();
  applyFilters();
}

var DOW_NAMES = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
function daysUntil(e){
  var target = new Date(e.year, e.month-1, e.date);
  var today = new Date(TODAY.year, TODAY.month-1, TODAY.date);
  return Math.round((target - today) / 86400000);
}
function renderRightPanel(){
  var panel = document.querySelector('.right-panel');
  var monthEvents = CAMPUS_EVENTS.filter(function(e){ return e.year === viewYear && e.month === viewMonth; });
  var foodEvents = monthEvents.filter(function(e){ return e.cat === 'food'; });
  /* "My RSVPs" is per-student now: any event with an rsvpLink qualifies,
     but it only shows up here once THIS student has checked "I've
     submitted the form" on it (see calIsRsvpd/openCalModal) -- never
     just because it exists on the shared campus calendar. For admin,
     calIsRsvpd() is always false (no personal unid to key off of), so
     this list is naturally always empty for them. */
  var rsvpEvents = monthEvents.filter(function(e){ return e.rsvpLink && calIsRsvpd(e.id); });
  var html = '';
  if(foodEvents.length){
    html += '<div class="rp-head"><div class="rp-head-title">🍴 FREE FOOD EVENTS</div></div>';
    foodEvents.forEach(function(e){
      var dateAbbr = monthName(e.month).slice(0,3).toUpperCase() + ' ' + e.date;
      html += '<div class="rp-food-box">'
        + '<div class="rp-food-top"><span class="rp-food-date">' + dateAbbr + '</span>' + (e.time ? '<span class="rp-food-time">' + e.time + '</span>' : '') + '</div>'
        + '<div class="rp-food-title">' + e.title + '</div>'
        + (e.location ? '<div class="rp-food-loc">' + e.location + '</div>' : '')
        + '</div>';
    });
  }
  if(foodEvents.length && rsvpEvents.length) html += '<div class="rp-divider"></div>';
  if(rsvpEvents.length){
    html += '<div class="rp-head"><div class="rp-head-title">🔖 MY RSVPS (' + rsvpEvents.length + ')</div></div>';
    rsvpEvents.forEach(function(e){
      var dday = daysUntil(e);
      var ddayText = dday > 0 ? ('D-' + dday) : (dday === 0 ? 'D-DAY' : ('D+' + Math.abs(dday)));
      var dow = DOW_NAMES[new Date(e.year, e.month-1, e.date).getDay()];
      var locAbbr = e.locAbbr || e.location || '';
      html += '<div class="rp-rsvp-box">'
        + '<div class="rp-rsvp-top"><span class="rp-rsvp-confirmed">CONFIRMED</span><span class="rp-rsvp-dday">' + ddayText + '</span></div>'
        + '<div class="rp-rsvp-title">' + e.title + '</div>'
        + '<div class="rp-rsvp-sub">' + dow + ', ' + monthName(e.month).slice(0,3) + ' ' + e.date + (e.time ? ' · ' + e.time : '') + (locAbbr ? ' (' + locAbbr + ')' : '') + '</div>'
        + '</div>';
    });
  }
  if(!foodEvents.length && !rsvpEvents.length){
    html = '<div class="rp-head"><div class="rp-head-title">📅 THIS MONTH</div></div><div class="rp-empty">No official campus events on the calendar for ' + monthName(viewMonth) + ' ' + viewYear + '.</div>';
  }
  panel.innerHTML = html;
}

function updateFilterCounts(){
  var monthEvents = CAMPUS_EVENTS.filter(function(e){ return e.year === viewYear && e.month === viewMonth; });
  var counts = {all: monthEvents.length, rsvp: 0, food: 0, career: 0};
  monthEvents.forEach(function(e){
    if(e.rsvpLink && calIsRsvpd(e.id)) counts.rsvp++;
    if(e.cat === 'food') counts.food++;
    if(e.cat === 'career') counts.career++;
  });
  var setCount = function(sel, n){
    var el = document.querySelector(sel);
    if(el) el.textContent = '(' + n + ')';
  };
  setCount('[data-filter="all"] .count', counts.all);
  setCount('[data-filter="rsvp"] .count', counts.rsvp);
  setCount('[data-filter="food"] .count', counts.food);
  setCount('[data-filter="career"] .count', counts.career);
}

/* ---------------- year/month dropdown ---------------- */
function updateSelectLabels(){
  var yLabel = document.querySelector('#cal-select-year .cal-select-label');
  var mLabel = document.querySelector('#cal-select-month .cal-select-label');
  if(yLabel) yLabel.textContent = viewYear;
  if(mLabel) mLabel.textContent = monthName(viewMonth);
  document.querySelectorAll('#cal-select-year-menu .cal-select-opt').forEach(function(o){
    o.classList.toggle('active', parseInt(o.getAttribute('data-value'), 10) === viewYear);
  });
  document.querySelectorAll('#cal-select-month-menu .cal-select-opt').forEach(function(o){
    o.classList.toggle('active', parseInt(o.getAttribute('data-value'), 10) === viewMonth);
  });
}
function toggleCalSelect(which){
  var menu = document.getElementById('cal-select-' + which + '-menu');
  var isOpen = menu.classList.contains('open');
  document.querySelectorAll('.cal-select-menu').forEach(function(m){ m.classList.remove('open'); });
  if(!isOpen) menu.classList.add('open');
}
document.addEventListener('click', function(e){
  if(!e.target.closest('.cal-select')){
    document.querySelectorAll('.cal-select-menu').forEach(function(m){ m.classList.remove('open'); });
  }
});
function selectCalOption(e, which, value){
  e.stopPropagation();
  document.getElementById('cal-select-' + which + '-menu').classList.remove('open');
  if(which === 'year') viewYear = parseInt(value, 10);
  else viewMonth = parseInt(value, 10);
  updateSelectLabels();
  renderCalendar();
}
function goToToday(){
  viewYear = TODAY.year;
  viewMonth = TODAY.month;
  updateSelectLabels();
  renderCalendar();
}

/* ---------------- add schedule modal ---------------- */
/* Date is a free Year/Month/Day pick -- not limited to whatever month
   the grid happens to be showing, same as registering a real calendar
   event. Year/Month options are filled once; Day options refresh
   whenever Year or Month changes (months have different lengths). */
var CAL_YEAR_OPTIONS = [2024, 2025, 2026, 2027, 2028];
function calFillYearMonthSelects(){
  var ySel = document.getElementById('as-year');
  var mSel = document.getElementById('as-month');
  if(!ySel || !mSel) return;
  ySel.innerHTML = CAL_YEAR_OPTIONS.map(function(y){ return '<option value="'+y+'">'+y+'</option>'; }).join('');
  mSel.innerHTML = MONTH_NAMES.map(function(name, i){ return '<option value="'+(i+1)+'">'+name+'</option>'; }).join('');
}
function calRefreshDaySelect(keepDay){
  var ySel = document.getElementById('as-year'), mSel = document.getElementById('as-month'), dSel = document.getElementById('as-day');
  if(!ySel || !mSel || !dSel) return;
  var y = parseInt(ySel.value, 10), m = parseInt(mSel.value, 10);
  var n = daysInMonth(y, m);
  var prev = keepDay ? parseInt(dSel.value, 10) : null;
  var opts = '';
  for(var d = 1; d <= n; d++){ opts += '<option value="'+d+'">'+d+'</option>'; }
  dSel.innerHTML = opts;
  if(prev && prev <= n) dSel.value = prev;
}

/* Admin uses this exact same modal/button to register an Official,
   RSVP-required or Free-Food event instead of a personal one -- same
   calendar page, same "+ Add Schedule" flow, just a different target
   store depending on who's signed in. */
function calIsAdmin(){ return typeof SESSION !== 'undefined' && SESSION && SESSION.role === 'admin'; }
var calPendingPoster = null;
var calImageProcessing = false; // true while cpResizeImageFile() is still running on a just-picked poster photo
function calResetAddForm(){
  document.getElementById('as-title').value = '';
  calResetTimeField('start');
  calResetTimeField('end');
  var loc = document.getElementById('as-location'); if(loc) loc.value = '';
  var org = document.getElementById('as-org'); if(org) org.value = '';
  var contact = document.getElementById('as-contact'); if(contact) contact.value = '';
  var perks = document.getElementById('as-perks'); if(perks) perks.value = '';
  var locAbbr = document.getElementById('as-locAbbr'); if(locAbbr) locAbbr.value = '';
  var rsvpLink = document.getElementById('as-rsvp-link'); if(rsvpLink) rsvpLink.value = '';
  var posterInput = document.getElementById('as-poster'); if(posterInput) posterInput.value = '';
  var posterName = document.getElementById('as-poster-filename'); if(posterName) posterName.textContent = 'No file chosen';
  var catSel = document.getElementById('as-cat'); if(catSel) catSel.value = 'official';
  calPendingPoster = null;
  var preview = document.getElementById('as-poster-preview-wrap');
  if(preview) preview.classList.add('hidden');
  var locAbbrField = document.getElementById('as-locAbbr-field');
  if(locAbbrField) locAbbrField.classList.add('hidden');
  var errEl = document.getElementById('as-error'); if(errEl) errEl.textContent = '';
}
/* editIdx: pass a personalEvents array index to open this same modal in
   "edit" mode for that entry (used by calEditPersonalFromModal). Leave
   out / pass nothing for the normal add flow.
   editOfficialId: same idea but for an admin editing an existing
   Official/RSVP/Free-Food event from CAMPUS_EVENTS, keyed by its id
   (used by calEditOfficialFromModal) -- mutually exclusive with
   editIdx, since a session is either a student or an admin. */
var calEditingPersonalIdx = null;
var calEditingOfficialId = null;
function openAddModal(editIdx, editOfficialId){
  var admin = calIsAdmin();
  calEditingPersonalIdx = (typeof editIdx === 'number') ? editIdx : null;
  calEditingOfficialId = (admin && editOfficialId) ? editOfficialId : null;
  var editingOfficial = calEditingOfficialId !== null;
  var editing = calEditingPersonalIdx !== null || editingOfficial;
  calResetAddForm();
  document.getElementById('add-official-fields-top').classList.toggle('hidden', !admin);
  document.getElementById('add-official-fields-bottom').classList.toggle('hidden', !admin);
  document.getElementById('add-modal-title').textContent = editingOfficial ? 'Edit Official Event' : (editing ? 'Edit Personal Schedule' : (admin ? 'Register Official Event' : 'Add Personal Schedule'));
  document.getElementById('add-modal-sub').textContent = admin
    ? "This publishes to the shared Calendar data used across the app. (Demo note: this prototype stores data in this browser only, so it won't appear on other devices or browsers.)"
    : "This event is visible only to you and won't appear as an Official Campus event.";
  document.getElementById('add-schedule-btn').textContent = editing ? 'Save Changes' : (admin ? 'Register Event' : 'Add Schedule');
  var titleInput = document.getElementById('as-title');
  if(titleInput) titleInput.placeholder = admin ? 'e.g. 2026 Fall Career Fair' : 'e.g. Study group — CS 3500';

  if(editingOfficial){
    var oev = null;
    for(var oi = 0; oi < CAMPUS_EVENTS.length; oi++){ if(CAMPUS_EVENTS[oi].id === calEditingOfficialId){ oev = CAMPUS_EVENTS[oi]; break; } }
    if(oev){
      if(titleInput) titleInput.value = oev.title;
      document.getElementById('as-year').value = oev.year;
      document.getElementById('as-month').value = oev.month;
      calRefreshDaySelect(false);
      document.getElementById('as-day').value = oev.date;
      var catSel2 = document.getElementById('as-cat'); if(catSel2) catSel2.value = oev.cat;
      var locEl = document.getElementById('as-location'); if(locEl) locEl.value = oev.location || '';
      var orgEl = document.getElementById('as-org'); if(orgEl) orgEl.value = oev.org || '';
      var contactEl = document.getElementById('as-contact'); if(contactEl) contactEl.value = oev.contact || '';
      var perksEl = document.getElementById('as-perks'); if(perksEl) perksEl.value = oev.perks || '';
      var rsvpEl = document.getElementById('as-rsvp-link'); if(rsvpEl) rsvpEl.value = oev.rsvpLink || '';
      var locAbbrField = document.getElementById('as-locAbbr-field');
      if(locAbbrField) locAbbrField.classList.toggle('hidden', !oev.rsvpLink);
      var locAbbrEl = document.getElementById('as-locAbbr'); if(locAbbrEl) locAbbrEl.value = oev.locAbbr || '';
      if(oev.poster){
        calPendingPoster = oev.poster;
        var posterPreview = document.getElementById('as-poster-preview'); if(posterPreview) posterPreview.src = oev.poster;
        var posterPreviewWrap = document.getElementById('as-poster-preview-wrap'); if(posterPreviewWrap) posterPreviewWrap.classList.remove('hidden');
        var posterName = document.getElementById('as-poster-filename'); if(posterName) posterName.textContent = 'Current photo';
      }
    }
    /* Time is re-entered rather than parsed back from its saved display
       string ("6–7:30pm") -- simpler and safer than reverse-parsing that
       string into exact hour/minute/am-pm picks, and it's required below
       just like a new entry, so nothing saves until it's set again. */
  } else if(editing){
    var ev = personalEvents[calEditingPersonalIdx];
    if(ev){
      if(titleInput) titleInput.value = ev.title;
      document.getElementById('as-year').value = ev.year;
      document.getElementById('as-month').value = ev.month;
      calRefreshDaySelect(false);
      document.getElementById('as-day').value = ev.date;
    }
    /* Time is re-entered rather than parsed back from its saved display
       string ("6–7:30pm") -- simpler and safer than reverse-parsing that
       string into exact hour/minute/am-pm picks, and it's required below
       just like a new entry, so nothing saves until it's set again. */
  } else {
    /* Always defaults to the REAL current day, never whatever month the
       grid happens to be showing -- so leaving every field untouched
       and hitting Add never silently creates a junk entry on the wrong
       date. */
    document.getElementById('as-year').value = TODAY.year;
    document.getElementById('as-month').value = TODAY.month;
    calRefreshDaySelect(false);
    document.getElementById('as-day').value = TODAY.date;
  }
  document.getElementById('add-modal').classList.remove('hidden');
}
function closeAddModal(){ document.getElementById('add-modal').classList.add('hidden'); calEditingPersonalIdx = null; calEditingOfficialId = null; }
document.getElementById('as-year').addEventListener('change', function(){ calRefreshDaySelect(true); });
document.getElementById('as-month').addEventListener('change', function(){ calRefreshDaySelect(true); });
calFillYearMonthSelects();

/* 24h "HH:MM" input -> demo-style 12h label ("5pm", "7:30pm") */
function calFormatTime12(t){
  if(!t) return '';
  var bits = t.split(':');
  var h = parseInt(bits[0], 10), m = bits[1];
  var ampm = h >= 12 ? 'pm' : 'am';
  var h12 = h % 12; if(h12 === 0) h12 = 12;
  return h12 + (m !== '00' ? ':' + m : '') + ampm;
}
/* start+end -> "5–7:30pm" when both share am/pm, "11am–2pm" otherwise;
   either side alone just shows that one time, matching existing data. */
function calFormatTimeRange(start, end){
  if(!start && !end) return '';
  if(start && !end) return calFormatTime12(start);
  if(!start && end) return calFormatTime12(end);
  var sMer = parseInt(start.split(':')[0], 10) >= 12 ? 'pm' : 'am';
  var eMer = parseInt(end.split(':')[0], 10) >= 12 ? 'pm' : 'am';
  var startLabel = calFormatTime12(start);
  if(sMer === eMer) startLabel = startLabel.slice(0, -2); /* drop the shared am/pm off the start half */
  return startLabel + '–' + calFormatTime12(end);
}

/* Custom start/end time picker -- plain English hour/minute/AM-PM
   columns styled to match the year/month dropdowns above (.cal-select),
   instead of the native <input type="time">, whose picker UI is drawn
   by the OS/browser in the system locale (e.g. Korean AM/PM labels on
   a Korean-locale machine) and can't be forced to stay in English. */
var calTimeState = { start: {h:null, m:null, ap:null}, end: {h:null, m:null, ap:null} };
function calBuildTimeMenu(field){
  var hourCol = document.getElementById('as-time-' + field + '-hour');
  var minCol = document.getElementById('as-time-' + field + '-minute');
  var apCol = document.getElementById('as-time-' + field + '-ampm');
  if(!hourCol || !minCol || !apCol) return;
  hourCol.innerHTML = Array.from({length: 12}, function(_, i){ var h = i + 1; return '<div class="time-menu-opt" data-kind="h" data-val="' + h + '">' + h + '</div>'; }).join('');
  /* every minute 0-59, not just 00/15/30/45 -- a meeting at, say, 2:10
     should be settable exactly, not rounded to the nearest quarter-hour. */
  minCol.innerHTML = Array.from({length: 60}, function(_, m){ var mm = (m < 10 ? '0' : '') + m; return '<div class="time-menu-opt" data-kind="m" data-val="' + mm + '">' + mm + '</div>'; }).join('');
  apCol.innerHTML = ['AM', 'PM'].map(function(ap){ return '<div class="time-menu-opt" data-kind="ap" data-val="' + ap + '">' + ap + '</div>'; }).join('');
  [hourCol, minCol, apCol].forEach(function(col){
    col.querySelectorAll('.time-menu-opt').forEach(function(opt){
      opt.addEventListener('click', function(e){
        e.stopPropagation();
        var kind = opt.getAttribute('data-kind'), val = opt.getAttribute('data-val');
        if(kind === 'h') calTimeState[field].h = parseInt(val, 10);
        if(kind === 'm') calTimeState[field].m = val;
        if(kind === 'ap') calTimeState[field].ap = val;
        calRefreshTimeMenuActive(field);
        calUpdateTimeLabel(field);
      });
    });
  });
}
function calRefreshTimeMenuActive(field){
  var st = calTimeState[field];
  document.querySelectorAll('#as-time-' + field + '-hour .time-menu-opt').forEach(function(o){ o.classList.toggle('active', st.h !== null && parseInt(o.getAttribute('data-val'), 10) === st.h); });
  document.querySelectorAll('#as-time-' + field + '-minute .time-menu-opt').forEach(function(o){ o.classList.toggle('active', st.m !== null && o.getAttribute('data-val') === st.m); });
  document.querySelectorAll('#as-time-' + field + '-ampm .time-menu-opt').forEach(function(o){ o.classList.toggle('active', st.ap !== null && o.getAttribute('data-val') === st.ap); });
}
function calUpdateTimeLabel(field){
  var st = calTimeState[field];
  var label = document.getElementById('as-time-' + field + '-label');
  if(!label) return;
  if(st.h !== null && st.m !== null && st.ap !== null){
    label.textContent = st.h + ':' + st.m + ' ' + st.ap;
    label.classList.add('set');
  } else {
    label.textContent = field === 'start' ? 'Start time' : 'End time';
    label.classList.remove('set');
  }
}
function toggleTimeMenu(field){
  var other = field === 'start' ? 'end' : 'start';
  var otherField = document.getElementById('as-time-' + other + '-field');
  if(otherField) otherField.classList.remove('open');
  var el = document.getElementById('as-time-' + field + '-field');
  var opening = !el.classList.contains('open');
  el.classList.toggle('open');
  if(opening){
    /* the minute column has 60 rows -- jump straight to whatever is
       already picked (or to :00) instead of making every open start
       scrolled to the top. */
    ['hour', 'minute', 'ampm'].forEach(function(part){
      var col = document.getElementById('as-time-' + field + '-' + part);
      if(!col) return;
      var active = col.querySelector('.time-menu-opt.active') || col.querySelector('.time-menu-opt');
      if(active) col.scrollTop = active.offsetTop - col.offsetTop - (col.clientHeight / 2) + (active.clientHeight / 2);
    });
  }
}
document.addEventListener('click', function(e){
  if(!e.target.closest('.time-field')){
    ['start', 'end'].forEach(function(field){
      var f = document.getElementById('as-time-' + field + '-field');
      if(f) f.classList.remove('open');
    });
  }
});
/* Picked hour/minute/am-pm -> 24h "HH:MM" string (what calFormatTimeRange expects); '' if nothing picked yet. */
function calGetTimeValue24(field){
  var st = calTimeState[field];
  if(st.h === null || st.m === null || st.ap === null) return '';
  var h24 = st.h % 12;
  if(st.ap === 'PM') h24 += 12;
  return (h24 < 10 ? '0' : '') + h24 + ':' + st.m;
}
function calResetTimeField(field){
  calTimeState[field] = {h: null, m: null, ap: null};
  calUpdateTimeLabel(field);
  calRefreshTimeMenuActive(field);
  var f = document.getElementById('as-time-' + field + '-field');
  if(f) f.classList.remove('open');
}
calBuildTimeMenu('start');
calBuildTimeMenu('end');

/* the short location label is only useful once an event is RSVP-able
   (it's what shows on the My RSVPs sidebar card), so it only reveals
   itself once an RSVP link is actually entered -- not tied to category
   anymore, since any category can carry an RSVP link now. */
var calRsvpLinkEl = document.getElementById('as-rsvp-link');
if(calRsvpLinkEl){
  calRsvpLinkEl.addEventListener('input', function(){
    document.getElementById('as-locAbbr-field').classList.toggle('hidden', !this.value.trim());
  });
}
var calPosterInputEl = document.getElementById('as-poster');
if(calPosterInputEl){
  calPosterInputEl.addEventListener('change', function(input){
    var file = input.target.files && input.target.files[0];
    if(!file) return;
    var nameEl = document.getElementById('as-poster-filename');
    if(nameEl) nameEl.textContent = file.name;
    /* cpResizeImageFile (shared/session.js) scales the photo down and
       re-encodes it as JPEG first -- an unresized phone photo of a
       printed flyer is easily big enough to silently fail the sync to
       the shared server store (see that function's comment), so the
       poster only ever shows up on the admin's own browser, never to
       students. 1600px keeps a flyer's own text/QR code legible while
       staying far under any size limit. While that resize is running,
       block Add/Save Schedule (calImageProcessing) so the form can't be
       submitted with a stale/unset calPendingPoster from before this
       photo finished processing. */
    calImageProcessing = true;
    var submitBtn = document.getElementById('add-schedule-btn');
    var prevBtnLabel = submitBtn ? submitBtn.textContent : null;
    if(submitBtn){ submitBtn.disabled = true; submitBtn.textContent = 'Processing photo…'; }
    cpResizeImageFile(file, 1600, 0.85).then(function(dataUrl){
      calImageProcessing = false;
      if(submitBtn){ submitBtn.disabled = false; submitBtn.textContent = prevBtnLabel; }
      if(!dataUrl){
        /* Could not produce a safely-sized image for this photo (format
           the browser can't decode -- most likely an iPhone HEIC photo
           opened outside Safari -- or one that's still too large after
           resizing). Don't silently keep whatever was there before;
           clear the field so it's obvious the poster wasn't attached. */
        calPendingPoster = null;
        document.getElementById('as-poster').value = '';
        if(nameEl) nameEl.textContent = 'No file chosen';
        document.getElementById('as-poster-preview-wrap').classList.add('hidden');
        showToast("Couldn't process that photo — try a JPG or PNG (not HEIC), or a smaller image.");
        return;
      }
      calPendingPoster = dataUrl;
      document.getElementById('as-poster-preview').src = calPendingPoster;
      document.getElementById('as-poster-preview-wrap').classList.remove('hidden');
    });
  });
}
var calPosterRemoveEl = document.getElementById('as-poster-remove');
if(calPosterRemoveEl){
  calPosterRemoveEl.addEventListener('click', function(){
    calPendingPoster = null;
    document.getElementById('as-poster').value = '';
    var nameEl = document.getElementById('as-poster-filename');
    if(nameEl) nameEl.textContent = 'No file chosen';
    document.getElementById('as-poster-preview-wrap').classList.add('hidden');
  });
}

function calUid(){ return 'e' + Math.random().toString(36).slice(2, 9); }
function addSchedule(){
  if(calImageProcessing){
    showToast('Still processing the photo — give it a second and try again.');
    return;
  }
  var title = document.getElementById('as-title').value.trim();
  var year = parseInt(document.getElementById('as-year').value, 10);
  var month = parseInt(document.getElementById('as-month').value, 10);
  var date = parseInt(document.getElementById('as-day').value, 10);
  var timeStart = calGetTimeValue24('start');
  var timeEnd = calGetTimeValue24('end');
  var time = calFormatTimeRange(timeStart, timeEnd);
  var errEl = document.getElementById('as-error');

  /* Title and a start time used to be optional and silently fell back to
     a placeholder like "New Personal Event" -- that just produced junk
     entries on the calendar, so both are required now, for the admin
     official-event form and the student personal-schedule form alike. */
  if(!title){
    if(errEl) errEl.textContent = 'Title is required.';
    return;
  }
  if(!timeStart){
    if(errEl) errEl.textContent = 'A start time is required.';
    return;
  }

  if(calIsAdmin()){
    var cat = document.getElementById('as-cat').value;
    var location = document.getElementById('as-location').value.trim();
    if(!location){
      if(errEl) errEl.textContent = 'Location is required.';
      return;
    }
    if(errEl) errEl.textContent = '';
    var rsvpLink = document.getElementById('as-rsvp-link').value.trim();
    var rec = {
      cat: cat,
      title: title,
      year: year, month: month, date: date,
      time: time,
      location: location,
      org: document.getElementById('as-org').value.trim(),
      contact: document.getElementById('as-contact').value.trim(),
      perks: document.getElementById('as-perks').value.trim(),
      rsvpLink: rsvpLink,
      poster: calPendingPoster
    };
    if(rsvpLink) rec.locAbbr = document.getElementById('as-locAbbr').value.trim();
    if(calEditingOfficialId){
      /* Editing an existing event: keep its id (so chips/RSVPs/the
         modal still point at the same record) and overwrite the rest
         of its fields in place, instead of pushing a second copy. */
      var existingOfficial = null;
      for(var ei = 0; ei < CAMPUS_EVENTS.length; ei++){ if(CAMPUS_EVENTS[ei].id === calEditingOfficialId){ existingOfficial = CAMPUS_EVENTS[ei]; break; } }
      if(existingOfficial){
        rec.id = existingOfficial.id;
        CAMPUS_EVENTS[CAMPUS_EVENTS.indexOf(existingOfficial)] = rec;
      } else {
        rec.id = calUid();
        CAMPUS_EVENTS.push(rec);
      }
      calPersistEvents();
      closeAddModal();
      calResetAddForm();
      renderCalendar();
      showToast('Updated "' + title + '"');
      return;
    }
    rec.id = calUid();
    CAMPUS_EVENTS.push(rec);
    calPersistEvents();
    closeAddModal();
    calResetAddForm();
    renderCalendar();
    showToast('Registered "' + title + '" as an Official Campus event for ' + monthName(month).slice(0,3) + ' ' + date + ', ' + year);
    return;
  }

  if(errEl) errEl.textContent = '';
  if(calEditingPersonalIdx !== null && personalEvents[calEditingPersonalIdx]){
    var existing = personalEvents[calEditingPersonalIdx];
    existing.title = title; existing.year = year; existing.month = month; existing.date = date; existing.time = time;
    calSavePersonal();
    closeAddModal();
    calResetAddForm();
    renderCalendar();
    showToast('Updated "' + title + '" on ' + monthName(month).slice(0,3) + ' ' + date + ', ' + year);
    return;
  }

  personalEvents.push({year: year, month: month, date: date, title: title, time: time});
  calSavePersonal();
  closeAddModal();
  calResetAddForm();
  renderCalendar();
  showToast('Personal schedule added to ' + monthName(month).slice(0,3) + ' ' + date + ', ' + year);
}

/* ---------------- calendar filters ---------------- */
var currentFilter = 'all';
var personalOn = true;
function applyFilters(){
  document.querySelectorAll('.ev-chip').forEach(function(chip){
    var cat = chip.getAttribute('data-cat');
    var eventId = chip.getAttribute('data-event-id');
    var pass = true;
    if(currentFilter === 'rsvp') pass = calIsRsvpd(eventId);
    else if(currentFilter === 'food') pass = cat === 'food';
    else if(currentFilter === 'career') pass = cat === 'career';
    if(cat === 'personal' && !personalOn) pass = false;
    chip.classList.toggle('chip-hidden', !pass);
  });
}
document.getElementById('filter-row').addEventListener('click', function(e){
  var btn = e.target.closest('.pill');
  if(!btn) return;
  document.querySelectorAll('#filter-row .pill').forEach(function(p){ p.classList.remove('active'); });
  btn.classList.add('active');
  currentFilter = btn.getAttribute('data-filter');
  applyFilters();
});
function togglePersonal(){
  personalOn = !personalOn;
  document.getElementById('personal-switch').classList.toggle('on', personalOn);
  document.getElementById('personal-toggle').style.opacity = personalOn ? '1' : '.6';
  applyFilters();
  showToast(personalOn ? 'Personal schedule shown' : 'Personal schedule hidden');
}

/* keeps the "Today (...)" button's label in sync with the real TODAY
   computed at the top of this file -- it's never a stale hardcoded
   string, so it reads correctly no matter what day this loads on. */
function calUpdateTodayBtnLabel(){
  var btn = document.getElementById('cal-today-btn');
  if(btn) btn.textContent = 'Today (' + monthName(TODAY.month).slice(0,3) + ' ' + TODAY.date + ')';
}

/* The page-level trigger button used to always read "+ Add Schedule"
   even for admin, who actually gets a modal titled "Register Official
   Event" -- a naming mismatch. It (and the breadcrumb) now matches
   whichever role opened the page. */
function calApplyRoleUI(){
  var admin = calIsAdmin();
  var addBtn = document.getElementById('calAddBtn');
  if(addBtn) addBtn.textContent = admin ? '+ Register Event' : '+ Add Schedule';
  var portalEl = document.getElementById('calPortalLabel');
  if(portalEl) portalEl.textContent = admin ? 'Admin Portal' : 'Student Portal';
}
calApplyRoleUI();
calUpdateTodayBtnLabel();
updateSelectLabels();
renderCalendar();
