/**
 * QR Attendance - Google Apps Script backend (API only).
 *
 * Paste this whole file into Extensions > Apps Script of your Google Sheet.
 * 1. Project Settings > Script Properties: add ADMIN_PASSWORD.
 * 2. Run setup() once (select it in the toolbar, click Run, authorize).
 * 3. Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 *
 * All requests are POST with a JSON string body sent as text/plain:
 *   { "action": "timeIn", ...params, "token": "<admin token, admin actions only>" }
 * All responses:
 *   { "ok": true, "data": ... }  or  { "ok": false, "error": "message", "code": "CODE" }
 */

// ============================================================================
// Settings
// ============================================================================

var TZ = 'Asia/Manila';
var PERIOD_SECONDS = 30;           // QR rotates every 30 seconds
var SESSION_HOURS = 8;             // admin session length
var CACHE_SECONDS = 60;            // events cache
var LOCK_WAIT_MS = 20000;          // how long a request waits for its turn
var TIME_IN_FORMAT = 'MM/dd/yyyy hh:mm:ss AM/PM'; // Google Sheets number format
var MAX_BODY_CHARS = 5000;

var SHEETS = {
  attendance: {
    name: 'Attendance',
    // New columns go at the end so existing rows keep their positions.
    headers: ['Full Name', 'Adviser', 'Time In', 'Event Name', 'Event ID', 'Student ID', 'Device ID', 'Time Out', 'Year Level', 'Department - Section', 'Method'],
    widths: [240, 220, 200, 220, 130, 280, 280, 200, 70, 160, 110]
  },
  students: {
    name: 'Students',
    headers: ['Student ID', 'Last Name', 'First Name', 'MI', 'Full Name', 'Adviser', 'Device ID', 'Registered At', 'Year Level', 'Department - Section'],
    widths: [280, 150, 150, 40, 240, 220, 280, 200, 70, 160]
  },
  events: {
    name: 'Events',
    headers: ['Event ID', 'Name', 'Date', 'Start Time', 'End Time', 'Active', 'Created At', 'Requirements', 'Time Out Open', 'Time In Open'],
    widths: [130, 260, 110, 90, 90, 70, 200, 320, 110]
  }
};

// Year levels 1-5, stored as the number; the app shows "1st Year" etc.
var GRADES = ['1', '2', '3', '4', '5'];

var LIMITS = { requirements: 300, personName: 50, section: 50, adviser: 80, eventName: 100, qr: 120, password: 200 };

var CACHE_KEYS = { events: 'events_v2' }; // bump when the event fields change

// ============================================================================
// Setup (run once from the editor)
// ============================================================================

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone(TZ);

  Object.keys(SHEETS).forEach(function (key) {
    var def = SHEETS[key];
    var sheet = ss.getSheetByName(def.name) || ss.insertSheet(def.name);
    var header = sheet.getRange(1, 1, 1, def.headers.length);
    header.setValues([def.headers]).setFontWeight('bold').setBackground('#e8eaed');
    sheet.setFrozenRows(1);
    def.widths.forEach(function (w, i) { sheet.setColumnWidth(i + 1, w); });
  });

  // Column formats (applied to the whole column so new rows inherit them).
  var att = ss.getSheetByName(SHEETS.attendance.name);
  att.getRange('C2:C').setNumberFormat(TIME_IN_FORMAT);
  att.getRange('E2:G').setNumberFormat('@');
  att.getRange('H2:H').setNumberFormat(TIME_IN_FORMAT);
  att.getRange('I2:J').setNumberFormat('@');

  var stu = ss.getSheetByName(SHEETS.students.name);
  stu.getRange('A2:A').setNumberFormat('@');
  stu.getRange('G2:G').setNumberFormat('@');
  stu.getRange('H2:H').setNumberFormat(TIME_IN_FORMAT);
  stu.getRange('I2:J').setNumberFormat('@');

  var ev = ss.getSheetByName(SHEETS.events.name);
  ev.getRange('A2:A').setNumberFormat('@');
  ev.getRange('C2:E').setNumberFormat('@'); // keep "2026-12-11" and "07:30" as plain text
  ev.getRange('G2:G').setNumberFormat(TIME_IN_FORMAT);

  // Remove the default empty "Sheet1" if it is still there.
  var defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) ss.deleteSheet(defaultSheet);
  ss.setActiveSheet(att);
  ss.moveActiveSheet(1);

  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('QR_SECRET')) {
    props.setProperty('QR_SECRET', randomHex_(64));
    Logger.log('Generated a new QR_SECRET.');
  }
  if (!props.getProperty('ADMIN_PASSWORD')) {
    Logger.log('WARNING: ADMIN_PASSWORD is not set. Add it in Project Settings > Script Properties.');
  }

  clearCaches_();
  Logger.log('Setup complete. Sheets: ' + Object.keys(SHEETS).map(function (k) { return SHEETS[k].name; }).join(', '));
}

// ============================================================================
// HTTP entry points
// ============================================================================

function doGet() {
  return json_({ ok: true, data: { status: 'ok', service: 'qr-attendance', time: formatManila_(new Date(), "yyyy-MM-dd'T'HH:mm:ssXXX") } });
}

var PUBLIC_ACTIONS = {
  register: actionRegister_,
  timeIn: actionTimeIn_,
  timeOut: actionTimeOut_,
  getStatus: actionGetStatus_,
  getMyQr: actionGetMyQr_,
  ping: function () { return null; }, // the maintenance page checks with this whether it can leave
  adminLogin: actionAdminLogin_
};

var ADMIN_ACTIONS = {
  adminLogout: actionAdminLogout_,
  getEvents: actionGetEvents_,
  createEvent: actionCreateEvent_,
  setEventActive: actionSetEventActive_,
  updateEvent: actionUpdateEvent_,
  deleteEvent: actionDeleteEvent_,
  getQrToken: actionGetQrToken_,
  getSheetUrl: actionGetSheetUrl_,
  getStudents: actionGetStudents_,
  staffScan: actionStaffScan_,
  deleteStudent: actionDeleteStudent_,
  setTimeOutOpen: actionSetTimeOutOpen_,
  setTimeInOpen: actionSetTimeInOpen_,
  getMaintenance: function () { return maintenanceOn_(); },
  walkInTimeIn: actionWalkInTimeIn_,
  getWalkIns: actionGetWalkIns_,
  walkInTimeOut: actionWalkInTimeOut_,
  getDeskRoster: actionGetDeskRoster_,
  deskTimeIn: actionDeskTimeIn_,
  setMaintenance: actionSetMaintenance_
};

// Staff (ADMIN_PASSWORD) only run the event; everything else needs the super admin.
var STAFF_ACTIONS = { adminLogout: true, getEvents: true, getQrToken: true, staffScan: true, getMaintenance: true, walkInTimeIn: true, getWalkIns: true, walkInTimeOut: true, getDeskRoster: true, deskTimeIn: true };

function doPost(e) {
  try {
    var raw = e && e.postData && typeof e.postData.contents === 'string' ? e.postData.contents : '';
    if (!raw || raw.length > MAX_BODY_CHARS) throw new AppError('BAD_REQUEST', 'Invalid request.');

    var req;
    try {
      req = JSON.parse(raw);
    } catch (parseErr) {
      throw new AppError('BAD_REQUEST', 'Invalid request.');
    }
    if (!req || typeof req !== 'object' || Array.isArray(req) || typeof req.action !== 'string') {
      throw new AppError('BAD_REQUEST', 'Invalid request.');
    }

    var action = req.action;
    if (Object.prototype.hasOwnProperty.call(PUBLIC_ACTIONS, action)) {
      // Admins can still log in during maintenance, to turn it off.
      if (action !== 'adminLogin') requireNoMaintenance_();
      return json_({ ok: true, data: PUBLIC_ACTIONS[action](req) });
    }
    if (Object.prototype.hasOwnProperty.call(ADMIN_ACTIONS, action)) {
      var role = requireSession_(req.token);
      if (role !== 'super' && !STAFF_ACTIONS[action]) {
        throw new AppError('FORBIDDEN', 'Only the super admin can do this.');
      }
      return json_({ ok: true, data: ADMIN_ACTIONS[action](req) });
    }
    throw new AppError('UNKNOWN_ACTION', 'Unknown action.');
  } catch (err) {
    if (err instanceof AppError) return json_({ ok: false, error: err.message, code: err.code });
    console.error(err && err.stack ? err.stack : err);
    return json_({ ok: false, error: 'Something went wrong on the server. Please try again.', code: 'SERVER_ERROR' });
  }
}

// ============================================================================
// Public actions
// ============================================================================

/** Checks and cleans the student fields shared by self-registration and walk-in. */
function readStudentFields_(req) {
  var f = {
    lastName: properCase_(requireString_(req.lastName, 'Last name', LIMITS.personName)),
    firstName: properCase_(requireString_(req.firstName, 'First name', LIMITS.personName)),
    mi: cleanInitial_(optionalString_(req.mi, 'Middle initial', 5)),
    grade: requireString_(req.grade, 'Year level', 2),
    section: cleanText_(requireString_(req.section, 'Department - Section', LIMITS.section)),
    adviser: cleanText_(requireString_(req.adviser, 'Adviser', LIMITS.adviser))
  };
  if (!f.lastName) throw new AppError('VALIDATION', 'Last name must contain letters.');
  if (!f.firstName) throw new AppError('VALIDATION', 'First name must contain letters.');
  if (GRADES.indexOf(f.grade) < 0) throw new AppError('VALIDATION', 'Choose your year level.');
  if (!f.section) throw new AppError('VALIDATION', 'Department - Section is required.');
  if (!f.adviser) throw new AppError('VALIDATION', 'Adviser is required.');
  f.fullName = buildFullName_(f.lastName, f.firstName, f.mi);
  return f;
}

// A student is identified by name + grade + section (case-insensitive).
function studentKey_(name, grade, section) {
  return (name + '|' + grade + '|' + section).toUpperCase();
}

function actionRegister_(req) {
  var f = readStudentFields_(req);
  var lastName = f.lastName, firstName = f.firstName, mi = f.mi, grade = f.grade, section = f.section, adviser = f.adviser;
  var deviceId = requireId_(req.deviceId, 'Device ID');
  var fullName = f.fullName;
  var keyOf = studentKey_;
  var key = keyOf(fullName, grade, section);

  // One phone = one student, for good. A student who changes phones is reset by the organizer:
  // clear their "Device ID" cell in the Students sheet (keeps their history), then they register on the new phone.
  return withLock_(function () {
    var sheet = getSheet_('students');
    ensureHeaders_(sheet, 'students');
    var rows = readRows_(sheet, SHEETS.students.headers.length);
    var toResult = function (row) {
      return {
        studentId: String(row[0]), lastName: String(row[1]), firstName: String(row[2]), mi: String(row[3]),
        fullName: String(row[4]), adviser: String(row[5]), grade: String(row[8]), section: String(row[9]), existing: true
      };
    };

    // 1. This phone already belongs to a student: always give back that student.
    for (var d = 0; d < rows.length; d++) {
      if (String(rows[d][6]) === deviceId) return toResult(rows[d]);
    }

    // 2. This student is already registered: only allowed if the organizer has cleared their phone.
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      if (keyOf(String(row[4]), String(row[8]), String(row[9])) === key) {
        if (String(row[6]).trim()) {
          throw new AppError('ALREADY_REGISTERED',
            'You are already registered on another phone. If you changed phones, ask your organizer to reset your registration.');
        }
        sheet.getRange(r + 2, 7).setNumberFormat('@').setValue(deviceId); // bind the new phone
        return toResult(row);
      }
    }

    var studentId = Utilities.getUuid();
    appendRow_(sheet,
      [studentId, lastName, firstName, mi, fullName, adviser, deviceId, new Date(), grade, section],
      { 1: '@', 7: '@', 8: TIME_IN_FORMAT, 9: '@', 10: '@' });
    return {
      studentId: studentId, lastName: lastName, firstName: firstName, mi: mi,
      fullName: fullName, adviser: adviser, grade: grade, section: section, existing: false
    };
  });
}

/**
 * Checks shared by time-in and time-out: the QR is genuine and fresh, the event is open,
 * and the student is registered on this phone.
 */
function verifyScan_(req, kind) {
  var qr = requireString_(req.qr, 'QR code', LIMITS.qr);
  var studentId = requireId_(req.studentId, 'Student ID');
  var deviceId = requireId_(req.deviceId, 'Device ID');

  // QR signature is valid and not expired.
  var parsed = parseQr_(qr);
  if (!parsed || !safeEqual_(parsed.signature, sign_(parsed.eventId, parsed.period, parsed.kind))) {
    throw new AppError('QR_INVALID', 'Invalid QR code');
  }
  if (parsed.kind !== kind) {
    throw new AppError('QR_WRONG_KIND', kind === 'in'
      ? 'This is the Time Out QR code. Scan the Time In QR code, or go back and tap Time Out.'
      : 'This is the Time In QR code. Scan the Time Out QR code shown by your organizer.');
  }
  var nowPeriod = currentPeriod_();
  if (parsed.period !== nowPeriod && parsed.period !== nowPeriod - 1) {
    throw new AppError('QR_EXPIRED', 'QR expired - scan the screen again');
  }

  // Event exists and is active.
  var event = findEvent_(parsed.eventId);
  if (!event) throw new AppError('QR_INVALID', 'Invalid QR code');
  if (!event.active) throw new AppError('EVENT_CLOSED', 'This event is closed');

  // Student exists, and this is the phone they registered with.
  var student = findStudent_(studentId);
  if (!student) {
    throw new AppError('STUDENT_NOT_FOUND', 'We could not find your registration. Please register again.');
  }
  if (student.deviceId !== deviceId) {
    throw new AppError('WRONG_DEVICE', 'This phone is not registered to you. Use the phone you registered with, or ask your organizer.');
  }

  var now = new Date();
  return {
    event: event, student: student, studentId: studentId, deviceId: deviceId, now: now,
    today: formatManila_(now, 'yyyy-MM-dd'), hhmm: formatManila_(now, 'HH:mm')
  };
}

function actionTimeIn_(req) {
  return timeIn_(verifyScan_(req, 'in'));
}

/** Records a time-in. s: the checked event, student and time (see verifyScan_). */
function timeIn_(s) {
  var event = s.event, student = s.student, studentId = s.studentId, deviceId = s.deviceId, now = s.now;

  if (!event.timeInOpen) throw new AppError('TIME_IN_CLOSED', "Time In isn't open yet.");

  // Current Manila time is within the time-in window.
  if (s.today < event.date || (s.today === event.date && s.hhmm < event.startTime)) {
    throw new AppError('NOT_OPEN', 'Time-in has not started yet. It opens at ' + to12h_(event.startTime) + '.');
  }
  if (s.today > event.date || s.hhmm > event.endTime) {
    throw new AppError('EVENT_CLOSED', 'Time-in is closed for this event');
  }

  // Runs under the lock so two requests can't both pass the duplicate checks.
  return withLock_(function () {
    var sheet = getSheet_('attendance');
    ensureHeaders_(sheet, 'attendance');
    var found = eventRows_(sheet, event.eventId);
    var rows = found.rows;
    var existing = null;
    var deviceRow = -1;
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (String(row[4]) !== event.eventId) continue;
      if (String(row[5]) === studentId) { existing = row; break; }
      // Staff scans of a student whose phone was reset carry no device ID: nothing to compare.
      if (deviceId && String(row[6]) === deviceId) deviceRow = i;
    }
    var deviceUsedByOther = deviceRow >= 0;
    // That row's account was deleted and re-registered on this same phone: it's this student's.
    // Move the row to the new account so Time Out works, instead of blocking them.
    if (!existing && deviceUsedByOther && !findStudent_(String(rows[deviceRow][5]))) {
      sheet.getRange(found.start + deviceRow, 6).setNumberFormat('@').setValue(studentId);
      existing = rows[deviceRow];
    }

    // Already timed in: report the original time.
    if (existing) {
      throw new AppError('ALREADY_TIMED_IN', 'Already timed in at ' + shortTime_(existing[2]));
    }
    // One phone per student per event.
    if (deviceUsedByOther) {
      throw new AppError('DEVICE_USED', 'This phone was already used by another student for this event');
    }

    appendRow_(sheet,
      [student.fullName, student.adviser, now, event.name, event.eventId, studentId, deviceId, '', yearLevel_(student.grade), student.section, s.method || 'QR'],
      { 3: TIME_IN_FORMAT, 5: '@', 6: '@', 7: '@', 8: TIME_IN_FORMAT, 9: '@', 10: '@', 11: '@' });

    return {
      fullName: student.fullName,
      eventName: event.name,
      time: formatManila_(now, 'h:mm a'),
      timeFull: formatManila_(now, 'MM/dd/yyyy hh:mm:ss a')
    };
  });
}

/** Time-out: any time after the student's time-in, on the event day, while the event is active. */
function actionTimeOut_(req) {
  return timeOut_(verifyScan_(req, 'out'));
}

/** Records a time-out. s: the checked event, student and time (see verifyScan_). */
function timeOut_(s) {
  var event = s.event, student = s.student, studentId = s.studentId, now = s.now;

  if (s.today < event.date) throw new AppError('NOT_OPEN', 'This event has not started yet.');
  if (s.today > event.date) throw new AppError('EVENT_CLOSED', 'Time-out is closed for this event');
  if (!event.timeOutOpen) throw new AppError('TIME_OUT_CLOSED', "It's not yet time to time out.");

  return withLock_(function () {
    var sheet = getSheet_('attendance');
    ensureHeaders_(sheet, 'attendance');
    var found = eventRows_(sheet, event.eventId);
    var rows = found.rows;
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (String(row[4]) !== event.eventId || String(row[5]) !== studentId) continue;

      if (row[7] !== '' && row[7] !== null) {
        throw new AppError('ALREADY_TIMED_OUT', 'Already timed out at ' + shortTime_(row[7]));
      }
      sheet.getRange(found.start + i, 8).setNumberFormat(TIME_IN_FORMAT).setValue(now);
      return {
        fullName: student.fullName,
        eventName: event.name,
        time: formatManila_(now, 'h:mm a'),
        timeFull: formatManila_(now, 'MM/dd/yyyy hh:mm:ss a'),
        timeIn: shortTime_(row[2])
      };
    }
    throw new AppError('NOT_TIMED_IN', "You haven't timed in for this event yet. Tap Time In first.");
  });
}

/** "1" -> "1st Year" for the Attendance sheet. Anything else (e.g. an older grade "10") as is. */
function yearLevel_(value) {
  var n = Number(value);
  if (n >= 1 && n <= 5) return n + ['st', 'nd', 'rd', 'th', 'th'][n - 1] + ' Year';
  return String(value);
}

/** Sheets created before a column was added lack its header: (re)write the header row once. */
function ensureHeaders_(sheet, key) {
  var cache = CacheService.getScriptCache();
  var def = SHEETS[key];
  var n = def.headers.length;
  var flag = 'hdr_' + key + '_' + def.headers.join('|'); // skip the sheet read on every scan
  if (cache.get(flag)) return;
  if (String(sheet.getRange(1, n).getValue()) !== def.headers[n - 1]) {
    sheet.getRange(1, 1, 1, n).setValues([def.headers]).setFontWeight('bold').setBackground('#e8eaed');
    def.widths.forEach(function (w, i) { sheet.setColumnWidth(i + 1, w); });
  }
  cache.put(flag, '1', 21600);
}

/**
 * The student's time-ins/outs for today's events, so the phone knows whether to offer Time Out.
 * Read-only; requires the student's own phone.
 */
function actionGetStatus_(req) {
  var studentId = requireId_(req.studentId, 'Student ID');
  var deviceId = requireId_(req.deviceId, 'Device ID');
  var student = findStudent_(studentId);
  if (!student) throw new AppError('STUDENT_NOT_FOUND', 'We could not find your registration. Please register again.');
  if (student.deviceId !== deviceId) {
    throw new AppError('WRONG_DEVICE', 'This phone is not registered to you. Use the phone you registered with, or ask your organizer.');
  }

  var today = formatManila_(new Date(), 'yyyy-MM-dd');
  var todays = {};
  getEvents_().forEach(function (e) { if (e.date === today) todays[e.eventId] = e; });

  var records = [];
  var sheet = getSheet_('attendance');
  var rows = [];
  // Each read runs to the bottom of the sheet and can include later events' rows: keep only this event's.
  Object.keys(todays).forEach(function (id) {
    rows = rows.concat(eventRows_(sheet, id).rows.filter(function (row) { return String(row[4]) === id; }));
  });
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var event = todays[String(row[4])];
    if (!event || String(row[5]) !== studentId) continue;
    var hasOut = row[7] !== '' && row[7] !== null;
    records.push({
      eventId: event.eventId,
      eventName: event.name,
      active: event.active,
      timeOutOpen: event.timeOutOpen,
      timeIn: shortTime_(row[2]),
      timeOut: hasOut ? shortTime_(row[7]) : ''
    });
  }
  // Time In is offered while an event open today has no time-in from this student.
  var attended = {};
  records.forEach(function (r) { attended[r.eventId] = true; });
  // Same rules timeIn_ applies, so the button never leads to a scan that is bound to fail.
  var hhmm = formatManila_(new Date(), 'HH:mm');
  var open = Object.keys(todays).filter(function (id) {
    var e = todays[id];
    return e.active && e.timeInOpen && hhmm >= e.startTime && hhmm <= e.endTime && !attended[id];
  });
  // What to bring, for the events this student can still time in to.
  var requirements = open
    .filter(function (id) { return todays[id].requirements; })
    .map(function (id) { return { eventName: todays[id].name, text: todays[id].requirements }; });
  var openEvents = open.map(function (id) { return todays[id].name; });
  return { today: today, records: records, canTimeIn: open.length > 0, openEvents: openEvents, requirements: requirements };
}

/** Date cell -> "8:14 AM"; anything else as text. */
function shortTime_(v) {
  return v instanceof Date ? formatManila_(v, 'h:mm a') : String(v);
}

// ============================================================================
// Admin auth
// ============================================================================

function actionAdminLogin_(req) {
  var password = requireString_(req.password, 'Password', LIMITS.password, true);
  var props = PropertiesService.getScriptProperties();
  var staffPassword = props.getProperty('ADMIN_PASSWORD');
  var superPassword = props.getProperty('SUPER_ADMIN_PASSWORD');
  if (!staffPassword && !superPassword) {
    throw new AppError('NOT_CONFIGURED', 'Admin password is not set. Add ADMIN_PASSWORD in Script Properties.');
  }
  var role = null;
  if (superPassword && safeEqual_(password, superPassword)) role = 'super';
  // Until a super admin password is set, ADMIN_PASSWORD keeps full access.
  else if (staffPassword && safeEqual_(password, staffPassword)) role = superPassword ? 'staff' : 'super';
  if (!role) {
    Utilities.sleep(1500); // slows down password guessing
    throw new AppError('BAD_PASSWORD', 'Wrong password.');
  }
  var token = randomHex_(64);
  var expiresAt = Date.now() + SESSION_HOURS * 3600 * 1000;
  putSession_(token, expiresAt, role);
  return { token: token, expiresAt: expiresAt, role: role };
}

function actionAdminLogout_(req) {
  CacheService.getScriptCache().remove('sess_' + req.token);
  return null;
}

// CacheService entries live at most 6 hours, so the session is re-saved while in use
// (at most every 30 minutes) until its fixed 8-hour expiry.
function putSession_(token, expiresAt, role) {
  var ttl = Math.min(21600, Math.floor((expiresAt - Date.now()) / 1000));
  if (ttl <= 0) return;
  CacheService.getScriptCache().put('sess_' + token, expiresAt + '|' + Date.now() + '|' + role, ttl);
}

function requireSession_(token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
    throw new AppError('UNAUTHORIZED', 'Please log in again.');
  }
  var cache = CacheService.getScriptCache();
  var value = cache.get('sess_' + token);
  if (!value) throw new AppError('UNAUTHORIZED', 'Your session has expired. Please log in again.');
  var parts = value.split('|');
  var expiresAt = Number(parts[0]);
  var savedAt = Number(parts[1]);
  // Sessions from before roles existed count as staff, so they can't gain super powers.
  var role = parts[2] === 'super' ? 'super' : 'staff';
  if (!expiresAt || Date.now() >= expiresAt) {
    cache.remove('sess_' + token);
    throw new AppError('UNAUTHORIZED', 'Your session has expired. Please log in again.');
  }
  if (Date.now() - savedAt > 30 * 60 * 1000) putSession_(token, expiresAt, role);
  return role;
}

// ============================================================================
// Admin actions
// ============================================================================

function actionGetEvents_() {
  return getEvents_().slice().sort(function (a, b) {
    return a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0;
  });
}

/** Checks the editable event fields (shared by create and update). */
function readEventFields_(req) {
  var f = {
    name: cleanText_(requireString_(req.name, 'Event name', LIMITS.eventName)),
    date: requireString_(req.date, 'Date', 10),
    startTime: requireString_(req.startTime, 'Start time', 5),
    endTime: requireString_(req.endTime, 'End time', 5),
    // Shown to students when they tap Time In, e.g. "Please present your ticket and proof of enrollment".
    requirements: cleanText_(optionalString_(req.requirements, 'Requirements', LIMITS.requirements))
  };
  if (!f.name) throw new AppError('VALIDATION', 'Event name is required.');
  if (!isValidDate_(f.date)) throw new AppError('VALIDATION', 'Date must be a valid date (YYYY-MM-DD).');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(f.startTime)) throw new AppError('VALIDATION', 'Start time must be HH:mm.');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(f.endTime)) throw new AppError('VALIDATION', 'End time must be HH:mm.');
  if (f.startTime >= f.endTime) throw new AppError('VALIDATION', 'End time must be after start time.');
  return f;
}

function actionCreateEvent_(req) {
  var f = readEventFields_(req);
  var name = f.name, date = f.date, startTime = f.startTime, endTime = f.endTime, requirements = f.requirements;

  var event = {
    eventId: 'E' + randomHex_(10).toUpperCase(),
    name: name, date: date, startTime: startTime, endTime: endTime,
    active: true, createdAt: new Date().toISOString(), requirements: requirements, timeOutOpen: false, timeInOpen: false
  };
  withLock_(function () {
    var sheet = getSheet_('events');
    ensureHeaders_(sheet, 'events');
    appendRow_(sheet,
      [event.eventId, name, date, startTime, endTime, true, new Date(), requirements, false, false],
      { 1: '@', 3: '@', 4: '@', 5: '@', 7: TIME_IN_FORMAT, 8: '@' });
  });
  CacheService.getScriptCache().remove(CACHE_KEYS.events);
  return event;
}

/** Changes an event's name, date, time window and requirements. Past attendance rows keep the old name. */
function actionUpdateEvent_(req) {
  var eventId = requireEventId_(req.eventId);
  var f = readEventFields_(req);
  var found = withLock_(function () {
    var sheet = getSheet_('events');
    ensureHeaders_(sheet, 'events');
    var rows = readRows_(sheet, 1);
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === eventId) {
        sheet.getRange(i + 2, 2, 1, 4).setNumberFormat('@').setValues([[f.name, f.date, f.startTime, f.endTime].map(safeCell_)]);
        sheet.getRange(i + 2, 8).setNumberFormat('@').setValue(safeCell_(f.requirements));
        return true;
      }
    }
    return false;
  });
  if (!found) throw new AppError('EVENT_NOT_FOUND', 'Event not found.');
  CacheService.getScriptCache().remove(CACHE_KEYS.events);
  return findEvent_(eventId);
}

/** Super admin opens or closes Time Out for an event. Closed by default. */
function actionSetTimeOutOpen_(req) {
  return setEventSwitch_(req, 9);
}

/** Super admin opens or closes Time In for an event. Closed by default. */
function actionSetTimeInOpen_(req) {
  return setEventSwitch_(req, 10);
}

/** Writes req.open to the event's switch column (1-based). */
function setEventSwitch_(req, column) {
  var eventId = requireEventId_(req.eventId);
  if (typeof req.open !== 'boolean') throw new AppError('VALIDATION', 'open must be true or false.');
  var found = withLock_(function () {
    var sheet = getSheet_('events');
    ensureHeaders_(sheet, 'events');
    var rows = readRows_(sheet, 1);
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === eventId) { sheet.getRange(i + 2, column).setValue(req.open); return true; }
    }
    return false;
  });
  if (!found) throw new AppError('EVENT_NOT_FOUND', 'Event not found.');
  CacheService.getScriptCache().remove(CACHE_KEYS.events);
  return findEvent_(eventId);
}

function actionSetEventActive_(req) {
  var eventId = requireEventId_(req.eventId);
  if (typeof req.active !== 'boolean') throw new AppError('VALIDATION', 'active must be true or false.');
  var found = withLock_(function () {
    var sheet = getSheet_('events');
    var rows = readRows_(sheet, 1);
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === eventId) {
        sheet.getRange(i + 2, 6).setValue(req.active);
        return true;
      }
    }
    return false;
  });
  if (!found) throw new AppError('EVENT_NOT_FOUND', 'Event not found.');
  CacheService.getScriptCache().remove(CACHE_KEYS.events);
  return findEvent_(eventId);
}

/** Deletes the event's row. Its attendance rows stay in the Attendance sheet. */
function actionDeleteEvent_(req) {
  var eventId = requireEventId_(req.eventId);
  withLock_(function () {
    var sheet = getSheet_('events');
    var rows = readRows_(sheet, 1);
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === eventId) { sheet.deleteRow(i + 2); return; }
    }
    throw new AppError('EVENT_NOT_FOUND', 'That event was already deleted.');
  });
  CacheService.getScriptCache().remove(CACHE_KEYS.events);
  return null;
}

function actionGetQrToken_(req) {
  var eventId = requireEventId_(req.eventId);
  var event = findEvent_(eventId);
  if (!event) throw new AppError('EVENT_NOT_FOUND', 'Event not found.');

  var kind = requireKind_(req.kind);
  // Switch not opened yet: no codes, but the event details still go to the screen.
  var maintenance = maintenanceOn_();
  var withCodes = !maintenance && (kind === 'in' ? event.timeInOpen : event.timeOutOpen);
  var nowMs = Date.now();
  var nowSeconds = Math.floor(nowMs / 1000);
  var period = Math.floor(nowSeconds / PERIOD_SECONDS);
  var counts = countAttendance_(eventId);
  return {
    qr: withCodes ? buildQr_(eventId, period, kind) : '',
    // Sent early so every screen can switch at the same instant; scans reject it until its period starts.
    nextQr: withCodes ? buildQr_(eventId, period + 1, kind) : '',
    timeOutOpen: event.timeOutOpen,
    timeInOpen: event.timeInOpen,
    maintenance: maintenance,
    serverTime: nowMs,
    kind: kind,
    period: period,
    secondsLeft: PERIOD_SECONDS - (nowSeconds % PERIOD_SECONDS),
    periodSeconds: PERIOD_SECONDS,
    eventName: event.name,
    active: event.active,
    date: event.date,
    startTime: event.startTime,
    endTime: event.endTime,
    count: counts.timedIn,
    outCount: counts.timedOut
  };
}

function actionGetSheetUrl_() {
  return SpreadsheetApp.getActiveSpreadsheet().getUrl();
}

function actionGetStudents_() {
  var rows = readRows_(getSheet_('students'), SHEETS.students.headers.length);
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    if (!row[0]) continue;
    list.push({
      studentId: String(row[0]),
      fullName: String(row[4]),
      grade: String(row[8]),
      section: String(row[9]),
      adviser: String(row[5]),
      registeredAt: row[7] instanceof Date ? formatManila_(row[7], 'MM/dd/yyyy h:mm a') : String(row[7]),
      hasPhone: !!String(row[6]).trim()
    });
  }
  list.sort(function (a, b) { return a.fullName.localeCompare(b.fullName); });
  return list;
}

/** Deletes the student's row so they can register again. Their attendance rows are kept. */
function actionDeleteStudent_(req) {
  var studentId = requireId_(req.studentId, 'Student ID');
  withLock_(function () {
    var sheet = getSheet_('students');
    var rows = readRows_(sheet, 1);
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === studentId) { sheet.deleteRow(i + 2); return; }
    }
    throw new AppError('STUDENT_NOT_FOUND', 'That student was already deleted.');
  });
  return actionGetStudents_();
}

// ---------- Staff scanning (backup lane for students whose camera fails) ----------

/** The student's own rotating QR, shown to staff. Only for the phone they registered with. */
function actionGetMyQr_(req) {
  var studentId = requireId_(req.studentId, 'Student ID');
  var deviceId = requireId_(req.deviceId, 'Device ID');
  var student = findStudent_(studentId);
  if (!student) throw new AppError('STUDENT_NOT_FOUND', 'We could not find your registration. Please register again.');
  if (student.deviceId !== deviceId) {
    throw new AppError('WRONG_DEVICE', 'This phone is not registered to you. Use the phone you registered with, or ask your organizer.');
  }
  var nowSeconds = Math.floor(Date.now() / 1000);
  var period = Math.floor(nowSeconds / PERIOD_SECONDS);
  return {
    qr: buildStudentQr_(studentId, period),
    secondsLeft: PERIOD_SECONDS - (nowSeconds % PERIOD_SECONDS),
    periodSeconds: PERIOD_SECONDS
  };
}

/** Staff scanned a student's QR: time them in or out of the event, with the same rules as a self-scan. */
function actionStaffScan_(req) {
  var eventId = requireEventId_(req.eventId);
  var kind = requireKind_(req.kind);
  var qr = requireString_(req.studentQr, 'QR code', LIMITS.qr);

  var parsed = parseStudentQr_(qr);
  if (!parsed || !safeEqual_(parsed.signature, signStudent_(parsed.studentId, parsed.period))) {
    throw new AppError('QR_INVALID', "That's not a student QR code.");
  }
  var nowPeriod = currentPeriod_();
  if (parsed.period !== nowPeriod && parsed.period !== nowPeriod - 1) {
    throw new AppError('QR_EXPIRED', 'Student QR expired. Ask them to show the code again (it changes every 30 seconds).');
  }

  var event = findEvent_(eventId);
  if (!event) throw new AppError('EVENT_NOT_FOUND', 'Event not found.');
  if (!event.active) throw new AppError('EVENT_CLOSED', 'This event is closed');

  requireNoMaintenance_();
  var student = findStudent_(parsed.studentId);
  if (!student) throw new AppError('STUDENT_NOT_FOUND', 'Student not found. They need to register again.');

  var now = new Date();
  var s = {
    event: event, student: student, studentId: parsed.studentId, deviceId: student.deviceId, now: now,
    today: formatManila_(now, 'yyyy-MM-dd'), hhmm: formatManila_(now, 'HH:mm'), method: 'Staff scan'
  };
  var result = kind === 'out' ? timeOut_(s) : timeIn_(s);
  result.yearLevel = yearLevel_(student.grade);
  result.section = student.section;
  return result;
}

// ---------- Walk-in (students without a phone at the event; staff fill in their details) ----------

/** The event, checked for staff actions that record attendance. */
function walkInEvent_(eventId) {
  var event = findEvent_(requireEventId_(eventId));
  if (!event) throw new AppError('EVENT_NOT_FOUND', 'Event not found.');
  if (!event.active) throw new AppError('EVENT_CLOSED', 'This event is closed');
  requireNoMaintenance_();
  return event;
}

function walkInScan_(event, student, method) {
  var now = new Date();
  return {
    event: event, student: student, studentId: student.studentId, deviceId: '', now: now,
    today: formatManila_(now, 'yyyy-MM-dd'), hhmm: formatManila_(now, 'HH:mm'), method: method || 'Walk-in'
  };
}

/**
 * Staff time in a student who has no phone. An existing account (same name, year level and section)
 * is reused, e.g. a registered student who forgot their phone; otherwise one is made with no phone linked.
 */
function actionWalkInTimeIn_(req) {
  var event = walkInEvent_(req.eventId);
  var f = readStudentFields_(req);
  var key = studentKey_(f.fullName, f.grade, f.section);
  // Own lock, released before timeIn_ takes its own (the two must not nest).
  var student = withLock_(function () {
    var sheet = getSheet_('students');
    ensureHeaders_(sheet, 'students');
    var rows = readRows_(sheet, SHEETS.students.headers.length);
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r[0] && studentKey_(String(r[4]), String(r[8]), String(r[9])) === key) {
        return { studentId: String(r[0]), fullName: String(r[4]), adviser: String(r[5]), grade: String(r[8]), section: String(r[9]), existing: true };
      }
    }
    var id = Utilities.getUuid();
    appendRow_(sheet,
      [id, f.lastName, f.firstName, f.mi, f.fullName, f.adviser, '', new Date(), f.grade, f.section],
      { 1: '@', 7: '@', 8: TIME_IN_FORMAT, 9: '@', 10: '@' });
    return { studentId: id, fullName: f.fullName, adviser: f.adviser, grade: f.grade, section: f.section, existing: false };
  });
  var result = timeIn_(walkInScan_(event, student));
  result.studentId = student.studentId;
  result.yearLevel = yearLevel_(student.grade);
  result.section = student.section;
  result.existing = student.existing;
  return result;
}

/** Walk-ins of this event still timed in, for the Time Out list. */
function actionGetWalkIns_(req) {
  var eventId = requireEventId_(req.eventId);
  var rows = eventRows_(getSheet_('attendance'), eventId).rows;
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (String(r[4]) !== eventId || String(r[10]) !== 'Walk-in') continue;
    if (r[7] !== '' && r[7] !== null) continue;
    list.push({ studentId: String(r[5]), fullName: String(r[0]), yearLevel: String(r[8]), section: String(r[9]), timeIn: shortTime_(r[2]) });
  }
  list.sort(function (a, b) { return a.fullName.localeCompare(b.fullName); });
  return list;
}

// ---------- Attendance desk (v2: staff find the student by name; no scanning) ----------

/** Every registered student with their time-in/out for this event, so the desk can search as staff type. */
function actionGetDeskRoster_(req) {
  var eventId = requireEventId_(req.eventId);
  var att = {};
  eventRows_(getSheet_('attendance'), eventId).rows.forEach(function (r) {
    if (String(r[4]) !== eventId) return;
    att[String(r[5])] = { timeIn: shortTime_(r[2]), timeOut: r[7] !== '' && r[7] !== null ? shortTime_(r[7]) : '' };
  });
  var list = [];
  readRows_(getSheet_('students'), SHEETS.students.headers.length).forEach(function (r) {
    if (!r[0]) return;
    var a = att[String(r[0])] || { timeIn: '', timeOut: '' };
    list.push({
      studentId: String(r[0]), fullName: String(r[4]), yearLevel: yearLevel_(String(r[8])), section: String(r[9]),
      timeIn: a.timeIn, timeOut: a.timeOut
    });
  });
  list.sort(function (a, b) { return a.fullName.localeCompare(b.fullName); });
  return list;
}

/** Staff time in a registered student they found at the desk. */
function actionDeskTimeIn_(req) {
  var event = walkInEvent_(req.eventId);
  var student = findStudent_(requireId_(req.studentId, 'Student ID'));
  if (!student) throw new AppError('STUDENT_NOT_FOUND', 'Student not found. They may have been deleted.');
  var result = timeIn_(walkInScan_(event, student, 'Desk'));
  result.yearLevel = yearLevel_(student.grade);
  result.section = student.section;
  return result;
}

function actionWalkInTimeOut_(req) {
  var event = walkInEvent_(req.eventId);
  var student = findStudent_(requireId_(req.studentId, 'Student ID'));
  if (!student) throw new AppError('STUDENT_NOT_FOUND', 'Student not found.');
  var result = timeOut_(walkInScan_(event, student));
  result.yearLevel = yearLevel_(student.grade);
  result.section = student.section;
  return result;
}

// "S." keeps these payloads apart from event QR payloads (event IDs never contain a dot).
function signStudent_(studentId, period) {
  return sign_('S.' + studentId, period, 'in');
}

function buildStudentQr_(studentId, period) {
  return 'STU|' + studentId + '|' + period + '|' + signStudent_(studentId, period);
}

function parseStudentQr_(qr) {
  var m = /^STU\|([A-Za-z0-9-]{8,64})\|(\d{1,12})\|([A-Za-z0-9_-]{16})$/.exec(qr);
  return m ? { studentId: m[1], period: Number(m[2]), signature: m[3] } : null;
}

// ============================================================================
// Data helpers
// ============================================================================

function getEvents_() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get(CACHE_KEYS.events);
  if (cached) return JSON.parse(cached);

  var rows = readRows_(getSheet_('events'), SHEETS.events.headers.length);
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    if (!row[0]) continue;
    list.push({
      eventId: String(row[0]),
      name: String(row[1]),
      date: row[2] instanceof Date ? formatManila_(row[2], 'yyyy-MM-dd') : String(row[2]).trim(),
      startTime: normalizeTime_(row[3]),
      endTime: normalizeTime_(row[4]),
      active: isTrue_(row[5]),
      createdAt: row[6] instanceof Date ? row[6].toISOString() : String(row[6]),
      requirements: String(row[7] || '').trim(),
      timeOutOpen: isTrue_(row[8]),
      // Blank = an event made before this switch existed: keep it open so running events don't stop.
      timeInOpen: row[9] === '' || row[9] == null || isTrue_(row[9])
    });
  }
  var serialized = JSON.stringify(list);
  if (serialized.length < 90000) cache.put(CACHE_KEYS.events, serialized, CACHE_SECONDS);
  return list;
}

function findEvent_(eventId) {
  var events = getEvents_();
  for (var i = 0; i < events.length; i++) if (events[i].eventId === eventId) return events[i];
  return null;
}

function findStudent_(studentId) {
  var rows = readRows_(getSheet_('students'), SHEETS.students.headers.length);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]) === studentId) {
      var r = rows[i];
      return {
        studentId: studentId, fullName: String(r[4]), adviser: String(r[5]), deviceId: String(r[6]).trim(),
        grade: String(r[8]), section: String(r[9])
      };
    }
  }
  return null;
}

/** { timedIn, timedOut } for one event. */
function countAttendance_(eventId) {
  var rows = eventRows_(getSheet_('attendance'), eventId).rows;
  var timedIn = 0, timedOut = 0;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][4]) !== eventId) continue;
    timedIn++;
    if (rows[i][7] !== '' && rows[i][7] !== null) timedOut++;
  }
  return { timedIn: timedIn, timedOut: timedOut };
}

function getSheet_(key) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS[key].name);
  if (!sheet) throw new AppError('NOT_CONFIGURED', 'The spreadsheet is not set up yet. Run setup() in Apps Script.');
  return sheet;
}

/**
 * Attendance rows from the event's first row to the bottom; start is the sheet row of rows[0].
 * An event's rows sit together near the end, so this skips past events without reading them.
 * Rows of other events can be mixed in: callers still check the Event ID column.
 */
function eventRows_(sheet, eventId) {
  var last = sheet.getLastRow();
  if (last < 2) return { start: 2, rows: [] };
  var first = sheet.getRange(2, 5, last - 1, 1)
    .createTextFinder(eventId).matchEntireCell(true).matchCase(true).findNext();
  if (!first) return { start: last + 1, rows: [] };
  var start = first.getRow();
  return { start: start, rows: sheet.getRange(start, 1, last - start + 1, SHEETS.attendance.headers.length).getValues() };
}

function readRows_(sheet, numCols) {
  var last = sheet.getLastRow();
  if (last < 2) return [];
  return sheet.getRange(2, 1, last - 1, numCols).getValues();
}

/** Appends a row. formats: { columnNumber: numberFormat } applied before writing. */
function appendRow_(sheet, values, formats) {
  var row = sheet.getLastRow() + 1;
  if (row > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 500);
  if (formats) {
    Object.keys(formats).forEach(function (col) { sheet.getRange(row, Number(col)).setNumberFormat(formats[col]); });
  }
  sheet.getRange(row, 1, 1, values.length).setValues([values.map(safeCell_)]);
  return row;
}

// ---------- Maintenance mode ----------
// Stored in Script Properties; cached because property reads have a daily quota and every student request checks it.

var MAINTENANCE_CACHE = 'maintenance_v1';

function maintenanceOn_() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get(MAINTENANCE_CACHE);
  if (cached !== null) return cached === '1';
  var on = PropertiesService.getScriptProperties().getProperty('MAINTENANCE') === '1';
  cache.put(MAINTENANCE_CACHE, on ? '1' : '0', 300);
  return on;
}

function requireNoMaintenance_() {
  if (maintenanceOn_()) {
    throw new AppError('MAINTENANCE', "We're updating the app. Please try again in a few minutes.");
  }
}

/** Super admin turns maintenance mode on or off. Students see a maintenance page while it's on. */
function actionSetMaintenance_(req) {
  if (typeof req.on !== 'boolean') throw new AppError('VALIDATION', 'on must be true or false.');
  PropertiesService.getScriptProperties().setProperty('MAINTENANCE', req.on ? '1' : '0');
  CacheService.getScriptCache().put(MAINTENANCE_CACHE, req.on ? '1' : '0', 300);
  return req.on;
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_WAIT_MS)) {
    throw new AppError('BUSY', 'The server is busy. Please try again in a few seconds.');
  }
  try {
    return fn();
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

function clearCaches_() {
  CacheService.getScriptCache().removeAll([CACHE_KEYS.events]);
}

// ============================================================================
// QR signing
// ============================================================================

var qrSecretMemo_ = null;
function getQrSecret_() {
  if (qrSecretMemo_) return qrSecretMemo_;
  var secret = PropertiesService.getScriptProperties().getProperty('QR_SECRET');
  if (!secret) throw new AppError('NOT_CONFIGURED', 'QR_SECRET is missing. Run setup() in Apps Script.');
  qrSecretMemo_ = secret;
  return secret;
}

function currentPeriod_() {
  return Math.floor(Date.now() / 1000 / PERIOD_SECONDS);
}

/** QR prefix for each kind. Time-in keeps the original "ATT" format. */
var QR_PREFIX = { 'in': 'ATT', out: 'OUT' };

/**
 * HMAC-SHA256, base64url, first 16 characters. Time-in signs "eventId|period" (original format);
 * time-out signs "eventId|period|OUT", so one can never be turned into the other.
 */
function sign_(eventId, period, kind) {
  var payload = eventId + '|' + period + (kind === 'out' ? '|OUT' : '');
  var bytes = Utilities.computeHmacSha256Signature(payload, getQrSecret_(), Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '').substring(0, 16);
}

function buildQr_(eventId, period, kind) {
  return QR_PREFIX[kind] + '|' + eventId + '|' + period + '|' + sign_(eventId, period, kind);
}

/** "ATT|..." (time-in) or "OUT|..." (time-out) -> object, or null if malformed. */
function parseQr_(qr) {
  var m = /^(ATT|OUT)\|([A-Za-z0-9_-]{1,40})\|(\d{1,12})\|([A-Za-z0-9_-]{16})$/.exec(qr);
  if (!m) return null;
  return { kind: m[1] === 'OUT' ? 'out' : 'in', eventId: m[2], period: Number(m[3]), signature: m[4] };
}

function requireKind_(value) {
  if (value === undefined || value === null || value === '') return 'in';
  if (value !== 'in' && value !== 'out') throw new AppError('VALIDATION', 'kind must be "in" or "out".');
  return value;
}

// ============================================================================
// Validation & sanitizing
// ============================================================================

function AppError(code, message) {
  this.code = code;
  this.message = message;
}
AppError.prototype = Object.create(Error.prototype);
AppError.prototype.constructor = AppError;

function requireString_(value, field, maxLen, keepWhitespace) {
  if (value === null || value === undefined) value = '';
  if (typeof value !== 'string' && typeof value !== 'number') throw new AppError('VALIDATION', field + ' is invalid.');
  var s = String(value);
  if (!keepWhitespace) s = s.trim();
  if (!s) throw new AppError('VALIDATION', field + ' is required.');
  if (s.length > maxLen) throw new AppError('VALIDATION', field + ' is too long (max ' + maxLen + ' characters).');
  return s;
}

function optionalString_(value, field, maxLen) {
  if (value === null || value === undefined || value === '') return '';
  return requireString_(value, field, maxLen);
}

function requireId_(value, field) {
  var s = requireString_(value, field, 64);
  if (!/^[A-Za-z0-9-]{8,64}$/.test(s)) throw new AppError('VALIDATION', field + ' is invalid.');
  return s;
}

function requireEventId_(value) {
  var s = requireString_(value, 'Event ID', 40);
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(s)) throw new AppError('VALIDATION', 'Event ID is invalid.');
  return s;
}

/** Collapse whitespace and drop control characters. */
function cleanText_(s) {
  return String(s).replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
}

/** Prevent formula injection: values starting with = + - @ (or tab/CR) are stored as text. */
function safeCell_(value) {
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(value)) return "'" + value;
  return value;
}

function isTrue_(v) {
  return v === true || String(v).toUpperCase() === 'TRUE';
}

function isValidDate_(s) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  var d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

function normalizeTime_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), 'HH:mm');
  var m = /^(\d{1,2}):(\d{2})/.exec(String(v).trim());
  return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : String(v);
}

// ---- Names (keep in sync with src/lib/name.ts) ----

function cleanName_(s) {
  return String(s)
    .replace(/[^A-Za-zÀ-ÖØ-öø-ÿ\s.'-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.'\-\s]+/, '')
    .replace(/[\s'-]+$/, '');
}

function properCase_(s) {
  return cleanName_(s)
    .toLowerCase()
    .replace(/(^|[\s\-'.])([a-zà-öø-ÿ])/g, function (m, sep, ch) { return sep + ch.toUpperCase(); });
}

function cleanInitial_(s) {
  return cleanName_(s).replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '').substring(0, 1).toUpperCase();
}

/** "DELA CRUZ, Juan D." */
function buildFullName_(lastName, firstName, mi) {
  return lastName.toUpperCase() + ', ' + firstName + (mi ? ' ' + mi + '.' : '');
}

// ============================================================================
// Small utilities
// ============================================================================

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function formatManila_(date, pattern) {
  return Utilities.formatDate(date, TZ, pattern);
}

function to12h_(hhmm) {
  var m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return hhmm;
  var h = Number(m[1]);
  return (h % 12 === 0 ? 12 : h % 12) + ':' + m[2] + ' ' + (h < 12 ? 'AM' : 'PM');
}

/** Constant-time string comparison. */
function safeEqual_(a, b) {
  a = String(a);
  b = String(b);
  var diff = a.length ^ b.length;
  for (var i = 0; i < Math.max(a.length, b.length); i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/** Cryptographically random hex string (from Apps Script UUIDs, which use a secure RNG). */
function randomHex_(length) {
  var out = '';
  while (out.length < length) out += Utilities.getUuid().replace(/-/g, '');
  return out.substring(0, length).toLowerCase();
}
