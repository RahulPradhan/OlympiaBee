import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATA = path.join(__dirname, 'data');
const DATA = path.resolve(process.env.DATA_DIR || DEFAULT_DATA);
const QUESTIONS_FILE = path.join(DATA, 'questions.xlsx');
const USERS_FILE = path.join(DATA, 'users.json');
const RESULTS_FILE = path.join(DATA, 'results.xlsx');
const ACCOUNTS_FILE = path.join(DATA, 'accounts.xlsx');
const ACCOUNT_SHEETS = {
  Registrations: ['StudentId','FullName','Email','Mobile','RegisteredAt'],
  LoginHistory: ['StudentId','FullName','Email','Mobile','LoggedInAt']
};
fs.mkdirSync(DATA, { recursive:true });
if (DATA !== DEFAULT_DATA) {
  for (const fileName of ['accounts.xlsx', 'questions.xlsx', 'results.xlsx', 'users.json']) {
    const source = path.join(DEFAULT_DATA, fileName);
    const destination = path.join(DATA, fileName);
    if (!fs.existsSync(destination) && fs.existsSync(source)) fs.copyFileSync(source, destination);
  }
}
// const PORT = 3001;
const PORT = process.env.PORT || 3001;
const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, '[]');
const sessions = new Map();
const otpSessions = new Map();

function readUsers() { return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8')); }
function writeUsers(users) { fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2)); }
function indiaTimestamp(date = new Date()) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone:'Asia/Kolkata',
    year:'numeric',
    month:'2-digit',
    day:'2-digit',
    hour:'2-digit',
    minute:'2-digit',
    second:'2-digit',
    hour12:true
  }).format(date);
}
function readResults() {
  if (!fs.existsSync(RESULTS_FILE)) return [];
  const wb = XLSX.readFile(RESULTS_FILE);
  const sheet = wb.Sheets[wb.SheetNames[0]];
  return sheet ? XLSX.utils.sheet_to_json(sheet, { defval: '' }) : [];
}
function loadAccountsWorkbook() {
  const exists = fs.existsSync(ACCOUNTS_FILE);
  const workbook = exists ? XLSX.readFile(ACCOUNTS_FILE) : XLSX.utils.book_new();
  let changed = !exists;
  for (const [sheetName, headers] of Object.entries(ACCOUNT_SHEETS)) {
    if (!workbook.Sheets[sheetName]) {
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([headers]), sheetName);
      changed = true;
      continue;
    }
    const worksheet = workbook.Sheets[sheetName];
    const headerRow = XLSX.utils.sheet_to_json(worksheet, { header:1, defval:'' })[0] || [];
    let appendAt = headerRow.reduce((last, header, index) => header ? index + 1 : last, 0);
    for (const header of headers) {
      if (headerRow.includes(header)) continue;
      XLSX.utils.sheet_add_aoa(worksheet, [[header]], { origin:{ r:0, c:appendAt } });
      headerRow[appendAt] = header;
      appendAt++;
      changed = true;
    }
  }
  return { workbook, changed };
}
function appendAccountRecord(sheetName, record) {
  const { workbook } = loadAccountsWorkbook();
  const worksheet = workbook.Sheets[sheetName];
  const headers = (XLSX.utils.sheet_to_json(worksheet, { header:1, defval:'' })[0] || []).filter(Boolean);
  XLSX.utils.sheet_add_json(worksheet, [record], {
    header:headers,
    skipHeader:true,
    origin:-1
  });
  XLSX.writeFile(workbook, ACCOUNTS_FILE);
}
function localizeExistingAccountTimestamps(worksheet, timestampHeader) {
  const rows = XLSX.utils.sheet_to_json(worksheet, { header:1, defval:'' });
  const headers = rows[0] || [];
  const timestampColumn = headers.indexOf(timestampHeader);
  const mobileColumn = headers.indexOf('Mobile');
  if (timestampColumn < 0 || mobileColumn < 0) return false;
  let changed = false;
  rows.slice(1).forEach((row, index) => {
    const timestamp = row[timestampColumn];
    const mobile = row[mobileColumn];
    const timestampAddress = XLSX.utils.encode_cell({ r:index + 1, c:timestampColumn });
    const mobileAddress = XLSX.utils.encode_cell({ r:index + 1, c:mobileColumn });
    const timestampText = typeof timestamp === 'string' ? timestamp : '';
    const isoTimestamp = /^\d{4}-\d{2}-\d{2}T.*Z$/.test(timestampText);
    const mobileDigits = String(timestamp ?? '').replace(/\D/g, '');
    const mobileWasSavedAsTimestamp = /^\d{10}$/.test(mobileDigits) &&
      typeof mobile === 'string' &&
      (/^\d{4}-\d{2}-\d{2}T.*Z$/.test(mobile) || /^\d{2}\/\d{2}\/\d{4}, \d{2}:\d{2}:\d{2} [ap]m$/i.test(mobile));

    if (mobileWasSavedAsTimestamp) {
      const date = /^\d{4}-\d{2}-\d{2}T.*Z$/.test(mobile) ? new Date(mobile) : null;
      worksheet[timestampAddress] = {
        t:'s',
        v:date && !Number.isNaN(date.getTime()) ? indiaTimestamp(date) : mobile
      };
      worksheet[mobileAddress] = { t:'s', v:mobileDigits };
      changed = true;
    } else if (isoTimestamp) {
      const date = new Date(timestampText);
      if (Number.isNaN(date.getTime())) return;
      worksheet[timestampAddress] = { t:'s', v:indiaTimestamp(date) };
      changed = true;
    }
  });
  return changed;
}
function initializeAccountsWorkbook() {
  const { workbook, changed:created } = loadAccountsWorkbook();
  const worksheet = workbook.Sheets.Registrations;
  const registeredIds = new Set(XLSX.utils.sheet_to_json(worksheet, { defval:'' }).map(row => String(row.StudentId)));
  let changed = created;
  if (localizeExistingAccountTimestamps(worksheet, 'RegisteredAt')) changed = true;
  if (localizeExistingAccountTimestamps(workbook.Sheets.LoginHistory, 'LoggedInAt')) changed = true;
  readUsers().forEach(student => {
    if (registeredIds.has(student.id)) return;
    XLSX.utils.sheet_add_json(worksheet, [{
      StudentId:student.id,
      FullName:student.name,
      Email:student.email,
      Mobile:student.mobile || '',
      RegisteredAt:student.registeredAt ? indiaTimestamp(new Date(student.registeredAt)) : ''
    }], { header:ACCOUNT_SHEETS.Registrations, skipHeader:true, origin:-1 });
    registeredIds.add(student.id);
    changed = true;
  });
  if (changed) XLSX.writeFile(workbook, ACCOUNTS_FILE);
}
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
function verifyPassword(password, stored) {
  const [salt, original] = stored.split(':');
  const actual = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(actual, Buffer.from(original, 'hex'));
}
function normalizeMobile(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  return /^\d{10}$/.test(digits) ? digits : '';
}
async function sendSms(mobile, message) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  if (sid && token && from) {
    const body = new URLSearchParams({ To:`+91${mobile}`, From:from, Body:message });
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method:'POST',
      headers:{
        Authorization:`Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
        'Content-Type':'application/x-www-form-urlencoded'
      },
      body
    });
    if (!response.ok) throw new Error(`SMS provider rejected the request (${response.status})`);
  }
}
function parseClass(value) {
  const parsed = Number(String(value ?? '').trim().replace(/^class\s*/i, ''));
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 10 ? parsed : null;
}
function readQuestions() {
  if (!fs.existsSync(QUESTIONS_FILE)) throw new Error('Question bank missing. Put questions.xlsx inside server/data/.');
  const wb = XLSX.readFile(QUESTIONS_FILE);
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  const required = ['Class','Subject','Question','Option A','Option B','Option C','Option D','Answer'];
  if (!rows.length) return [];
  const missing = required.filter(k => !(k in rows[0]));
  if (missing.length) throw new Error(`Question Excel is missing columns: ${missing.join(', ')}`);
  return rows.map((r, i) => {
    const classNumber = parseClass(r.Class);
    if (classNumber === null) throw new Error(`Invalid class in Excel row ${i + 2}; use a number from 1 to 10.`);
    const answer = String(r.Answer).trim().toUpperCase();
    if (!['A','B','C','D'].includes(answer)) throw new Error(`Invalid answer in Excel row ${i + 2}; use A, B, C or D.`);
    return {
      id: String(i + 1),
      classNumber,
      subject: String(r.Subject).trim(),
      question: String(r.Question).trim(),
      options: { A:String(r['Option A']), B:String(r['Option B']), C:String(r['Option C']), D:String(r['Option D']) },
      answer,
      marks: Number(r.Marks || 1)
    };
  });
}
function auth(req,res,next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i,'');
  const userId = sessions.get(token);
  if (!userId) return res.status(401).json({ error:'Please login again.' });
  const student = readUsers().find(u => u.id === userId);
  if (!student) return res.status(401).json({ error:'Student account not found.' });
  req.student = student; next();
}
function gradeFor(percent) {
  if (percent >= 90) return 'A+';
  if (percent >= 80) return 'A';
  if (percent >= 70) return 'B+';
  if (percent >= 60) return 'B';
  if (percent >= 50) return 'C';
  if (percent >= 40) return 'D';
  return 'Needs improvement';
}
function appendResult(row) {
  const wb = fs.existsSync(RESULTS_FILE) ? XLSX.readFile(RESULTS_FILE) : XLSX.utils.book_new();
  const rows = readResults();
  rows.push(row);
  const ws = XLSX.utils.json_to_sheet(rows);
  if (wb.SheetNames.length) wb.Sheets[wb.SheetNames[0]] = ws;
  else XLSX.utils.book_append_sheet(wb, ws, 'Results');
  let lastError;
  for (let attempt = 1; attempt <= 10; attempt++) {
    try {
      XLSX.writeFile(wb, RESULTS_FILE);
      return;
    } catch(e) {
      lastError = e;
      if (e.code !== 'EBUSY' || attempt === 10) break;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300);
    }
  }
  throw new Error(`Could not save result because ${path.basename(RESULTS_FILE)} is open or locked. Close the Excel file and try submitting again. (${lastError?.code || lastError?.message || 'EBUSY'})`);
}

initializeAccountsWorkbook();

app.post('/api/auth/register', (req,res) => {
  const { name, email, password, mobile } = req.body || {};
  const normalizedMobile = normalizeMobile(mobile);
  if (!name?.trim() || !email?.trim() || !password || password.length < 6 || !normalizedMobile)
    return res.status(400).json({ error:'Enter your name, valid 10-digit mobile number, email and a password of at least 6 characters.' });
  const users = readUsers();
  if (users.some(u => u.email.toLowerCase() === email.trim().toLowerCase()))
    return res.status(409).json({ error:'An account with this email already exists. Please login.' });
  if (users.some(u => normalizeMobile(u.mobile) === normalizedMobile))
    return res.status(409).json({ error:'An account with this mobile number already exists. Please login.' });
  const student = {
    id:crypto.randomUUID(),
    name:name.trim(),
    email:email.trim().toLowerCase(),
    mobile:normalizedMobile,
    passwordHash:hashPassword(password),
    registeredAt:new Date().toISOString()
  };
  const previousUsers = fs.readFileSync(USERS_FILE, 'utf8');
  users.push(student);
  try {
    writeUsers(users);
    appendAccountRecord('Registrations', {
      StudentId:student.id,
      FullName:student.name,
      Email:student.email,
      Mobile:student.mobile,
      RegisteredAt:indiaTimestamp(new Date(student.registeredAt))
    });
  } catch(e) {
    try {
      fs.writeFileSync(USERS_FILE, previousUsers);
    } catch(rollbackError) {
      return res.status(500).json({ error:`Could not save registration data (${e.message}); account rollback failed (${rollbackError.message}).` });
    }
    return res.status(500).json({ error:`Could not save registration data: ${e.message}` });
  }
  const token = crypto.randomBytes(32).toString('hex'); sessions.set(token, student.id);
  res.json({ token, student:{ id:student.id, name:student.name, email:student.email, mobile:student.mobile } });
});
app.post('/api/auth/login', (req,res) => {
  const { email, password } = req.body || {};
  const student = readUsers().find(u => u.email === String(email || '').trim().toLowerCase());
  if (!student || !verifyPassword(String(password || ''), student.passwordHash))
    return res.status(401).json({ error:'Incorrect email or password.' });
  try {
    appendAccountRecord('LoginHistory', {
      StudentId:student.id,
      FullName:student.name,
      Email:student.email,
      Mobile:student.mobile || '',
      LoggedInAt:indiaTimestamp()
    });
  } catch(e) {
    return res.status(500).json({ error:`Could not save login history: ${e.message}` });
  }
  const token = crypto.randomBytes(32).toString('hex'); sessions.set(token, student.id);
  res.json({ token, student:{ id:student.id, name:student.name, email:student.email, mobile:student.mobile } });
});
app.post('/api/auth/otp/send', async (req,res) => {
  const mobile = normalizeMobile(req.body?.mobile);
  if (!mobile) return res.status(400).json({ error:'Enter a valid 10-digit mobile number.' });
  const student = readUsers().find(u => normalizeMobile(u.mobile) === mobile);
  if (!student) return res.status(404).json({ error:'No account found with this mobile number. Please register first.' });
  const existing = otpSessions.get(mobile);
  if (existing && existing.expiresAt > Date.now() - 30000)
    return res.status(429).json({ error:'Please wait before requesting another OTP.' });
  const code = String(crypto.randomInt(100000, 1000000));
  otpSessions.set(mobile, { code, expiresAt:Date.now() + 5*60*1000, attempts:0, studentId:student.id });
  try {
    await sendSms(mobile, `Your OlympiaBee login OTP is ${code}. It expires in 5 minutes.`);
  } catch(e) {
    otpSessions.delete(mobile);
    return res.status(502).json({ error:`Could not send SMS: ${e.message}` });
  }
  const response = { message:`OTP sent to +91 ${mobile.slice(0,2)}******${mobile.slice(-2)}.` };
  if (!process.env.TWILIO_ACCOUNT_SID) response.demoOtp = code;
  res.json(response);
});
app.post('/api/auth/otp/verify', (req,res) => {
  const mobile = normalizeMobile(req.body?.mobile);
  const otp = String(req.body?.otp || '').trim();
  const pending = otpSessions.get(mobile);
  if (!pending) return res.status(400).json({ error:'Request a new OTP first.' });
  if (Date.now() > pending.expiresAt) {
    otpSessions.delete(mobile);
    return res.status(400).json({ error:'OTP expired. Please request a new one.' });
  }
  pending.attempts += 1;
  if (pending.attempts > 5) {
    otpSessions.delete(mobile);
    return res.status(429).json({ error:'Too many incorrect attempts. Request a new OTP.' });
  }
  if (!/^\d{6}$/.test(otp) || otp !== pending.code)
    return res.status(401).json({ error:'Incorrect OTP.' });
  const student = readUsers().find(u => u.id === pending.studentId);
  otpSessions.delete(mobile);
  if (!student) return res.status(404).json({ error:'Student account not found.' });
  try {
    appendAccountRecord('LoginHistory', {
      StudentId:student.id,
      FullName:student.name,
      Email:student.email,
      Mobile:student.mobile || '',
      LoggedInAt:indiaTimestamp()
    });
  } catch(e) {
    return res.status(500).json({ error:`Could not save login history: ${e.message}` });
  }
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, student.id);
  res.json({ token, student:{ id:student.id, name:student.name, email:student.email, mobile:student.mobile } });
});
app.get('/api/me', auth, (req,res) => res.json({ student:{ id:req.student.id, name:req.student.name, email:req.student.email, mobile:req.student.mobile } }));
app.get('/api/classes', (req,res) => {
  try {
    const classes = [...new Set(readQuestions().map(q => q.classNumber))].sort((a,b) => a-b);
    res.json({ classes });
  } catch(e) { res.status(500).json({ error:e.message }); }
});
app.get('/api/subjects', (req,res) => {
  try {
    const classNumber = parseClass(req.query.class);
    if (classNumber === null) return res.status(400).json({ error:'Select a class from 1 to 10.' });
    const qs = readQuestions().filter(q => q.classNumber === classNumber);
    const counts = {};
    qs.forEach(q => { counts[q.subject] = (counts[q.subject] || 0) + 1; });
    res.json({ subjects:Object.entries(counts).map(([subject,count]) => ({ subject,count })) });
  } catch(e) { res.status(500).json({ error:e.message }); }
});
app.get('/api/public/exam/:subject', (req,res) => {
  try {
    const classNumber = parseClass(req.query.class);
    if (classNumber === null) return res.status(400).json({ error:'Select a class from 1 to 10.' });
    const subject = decodeURIComponent(req.params.subject).trim();
    const qs = readQuestions().filter(q =>
      q.classNumber === classNumber &&
      q.subject.toLowerCase() === subject.toLowerCase()
    );
    if (!qs.length) return res.status(404).json({ error:'No questions are available for this selection.' });
    const shuffled = [...qs].sort(() => Math.random() - 0.5);
    res.json({ durationMinutes:5, questions:shuffled.map(({answer,...q}) => q) });
  } catch(e) {
    res.status(500).json({ error:e.message });
  }
});
app.post('/api/public/exam/submit', (req,res) => {
  try {
    const { subject, answers } = req.body || {};
    const classNumber = parseClass(req.body?.class);
    if (!subject || !Array.isArray(answers) || classNumber === null)
      return res.status(400).json({ error:'Invalid guest exam submission.' });
    const submitted = answers.map(answer => {
      const question = readQuestions().find(q =>
        q.id === String(answer.questionId) &&
        q.classNumber === classNumber &&
        q.subject.toLowerCase() === String(subject).toLowerCase()
      );
      return question ? { q:question, selected:String(answer.selected || '').toUpperCase() } : null;
    }).filter(Boolean);
    if (!submitted.length) return res.status(400).json({ error:'No valid answers received.' });
    const totalMarks = submitted.reduce((sum,item) => sum + item.q.marks, 0);
    const marksObtained = submitted.reduce((sum,item) => sum + (item.selected === item.q.answer ? item.q.marks : 0), 0);
    const correct = submitted.filter(item => item.selected === item.q.answer).length;
    const attempted = submitted.filter(item => ['A','B','C','D'].includes(item.selected)).length;
    const percentage = totalMarks ? Number((marksObtained / totalMarks * 100).toFixed(2)) : 0;
    const result = { marksObtained, totalMarks, percentage, grade:gradeFor(percentage), correct, attempted };
    const review = submitted
      .filter(item => item.selected !== item.q.answer)
      .map(item => ({
        question:item.q.question,
        yourAnswer:['A','B','C','D'].includes(item.selected) ? `${item.selected}. ${item.q.options[item.selected]}` : 'Not answered',
        correctAnswer:`${item.q.answer}. ${item.q.options[item.q.answer]}`
      }));
    res.json({ result, review });
  } catch(e) {
    res.status(500).json({ error:e.message || 'Could not calculate the guest result.' });
  }
});
app.get('/api/dashboard', auth, (req,res) => {
  try {
    const classNumber = parseClass(req.query.class);
    if (classNumber === null) return res.status(400).json({ error:'Select a class from 1 to 10.' });
    const pointsBySubject = new Map();
    readResults().forEach(row => {
      if (String(row.StudentId) !== req.student.id) return;
      if (parseClass(row.Class) !== classNumber) return;
      const subject = String(row.Subject || '').trim();
      if (!subject) return;
      const points = Number(row.Points ?? row.MarksObtained ?? 0);
      const totalPoints = Number(row.TotalPoints ?? row.TotalMarks ?? 0);
      if (!Number.isFinite(points) || !Number.isFinite(totalPoints)) return;
      const totals = pointsBySubject.get(subject) || { subject, points:0, totalPoints:0, exams:0 };
      totals.points += points;
      totals.totalPoints += totalPoints;
      totals.exams += 1;
      pointsBySubject.set(subject, totals);
    });
    res.json({ subjects:Array.from(pointsBySubject.values()) });
  } catch(e) { res.status(500).json({ error:e.message || 'Could not load dashboard.' }); }
});
app.get('/api/exam/:subject', auth, (req,res) => {
  try {
    const classNumber = parseClass(req.query.class);
    if (classNumber === null) return res.status(400).json({ error:'Select a class from 1 to 10.' });
    const qs = readQuestions().filter(q => q.classNumber === classNumber && q.subject.toLowerCase() === decodeURIComponent(req.params.subject).toLowerCase());
    const shuffled = [...qs].sort(() => Math.random() - 0.5);
    // The answer key stays on the server; students only receive question text and options.
    res.json({ durationMinutes:5, questions:shuffled.map(({answer,...q}) => q) });
  } catch(e) { res.status(500).json({ error:e.message }); }
});
app.post('/api/exam/submit', auth, (req,res) => {
  try {
    const { subject, answers } = req.body || {};
    const classNumber = parseClass(req.body?.class);
    if (!subject || !Array.isArray(answers)) return res.status(400).json({ error:'Invalid submission.' });
    if (classNumber === null) return res.status(400).json({ error:'Select a class from 1 to 10.' });
    const all = readQuestions();
    const submitted = answers.map(a => {
      const q = all.find(item => item.id === String(a.questionId) && item.classNumber === classNumber && item.subject.toLowerCase() === subject.toLowerCase());
      return q ? { q, selected:String(a.selected || '').toUpperCase() } : null;
    }).filter(Boolean);
    if (!submitted.length) return res.status(400).json({ error:'No valid answers received.' });
    const totalMarks = submitted.reduce((s,x)=>s+x.q.marks,0);
    const marksObtained = submitted.reduce((s,x)=>s+(x.selected===x.q.answer?x.q.marks:0),0);
    const correct = submitted.filter(x=>x.selected===x.q.answer).length;
    const attempted = submitted.filter(x=>['A','B','C','D'].includes(x.selected)).length;
    const percentage = totalMarks ? Number((marksObtained/totalMarks*100).toFixed(2)) : 0;
    const result = { marksObtained,totalMarks,percentage,grade:gradeFor(percentage),correct,attempted };
    const review = submitted
      .filter(({q, selected}) => selected !== q.answer)
      .map(({q, selected}) => ({
        question:q.question,
        yourAnswer:['A','B','C','D'].includes(selected) ? `${selected}. ${q.options[selected]}` : 'Not answered',
        correctAnswer:`${q.answer}. ${q.options[q.answer]}`
      }));
    appendResult({
      SubmittedAt:new Date().toISOString(), StudentName:req.student.name, StudentEmail:req.student.email,
      StudentId:req.student.id, Class:classNumber, Subject:subject, Questions:submitted.length, Attempted:attempted,
      Correct:correct, Points:marksObtained, TotalPoints:totalMarks,
      MarksObtained:marksObtained, TotalMarks:totalMarks, Percentage:percentage, Grade:result.grade
    });
    res.json({ result, review });
  } catch(e) { res.status(500).json({ error:e.message || 'Could not save result.' }); }
});

app.get('/api/admin/download/:filename', (req, res) => {
  const allowedFiles = ['accounts.xlsx', 'results.xlsx', 'questions.xlsx'];
  const fileName = req.params.filename;

  if (!allowedFiles.includes(fileName)) {
    return res.status(400).json({ error: 'Invalid file name' });
  }

  const filePath = path.join(DATA, fileName);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File not found yet' });
  }

  res.download(filePath);
});

app.listen(PORT, () => console.log(`Examly API running at http://localhost:${PORT}`));
