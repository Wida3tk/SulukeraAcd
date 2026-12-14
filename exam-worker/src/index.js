import {whatsappProjectStudents} from './whatsapp-project-students.js';
import {beginStaffAudit} from './staff-audit.js';
import { evaluationMonthCutoff, evaluationCutoffWhere } from './evaluation-month.js';
import { handleProfessionalRecordings, handleProfessionalRecordingMedia } from "./professional-recordings.js";
import { handleGraduationProject } from "./graduation-projects.js";
import {syncAcademicExamGrades} from './exam-grade-sync.js';
import {unlimitedExam,remainingAttempts,attemptExpiry} from './exam-attempt-policy.js';
import {syncProfessionalExamResults} from './professional-exam-results.js';
import {processProductivityAudit} from './productivity-audit.js';
import {finalizeAutomaticCoursework} from './coursework-auto-grades.js';
import { readGraduationDirectory } from "./graduation-directory.js";
import { handleRevenue } from "./revenue.js";
import {handleZoomDrivePilot} from './zoom-drive-pilot.js';
import {handleAcademicRecordingMedia} from './academic-recording-media.js';
import {runAttendanceSync,attendanceSchema,approveAttendanceAlias,attendanceEligibleStudents,savedAttendanceNames} from './zoom-attendance-sync.js';
import {discoverNightlyRecordings,processNightlyRecordingQueue,nightlyRecordingSchema} from './nightly-recording-sync.js';
import { handleLecturerSurvey } from "./lecturer-survey.js";
import {handleEthraa} from './ethraa.js';
import {handleStudentPreview} from './student-preview.js';
import {handleEmailCampaigns} from './email-campaigns.js';
import {handleLetters,verifyLetter} from './letters.js';
import {handleInquiries} from './inquiries.js';
import {handleFollowup} from './followup.js';
import "../../academic-policy.js";
import "../../student-account-policy.js";
import "../../professional-model.js";
import { handleCoursework, retryPendingCoursework } from "./coursework.js";
import {syncExamScheduleMirror} from './exam-schedule-mirror.js';
const PROJECT_ID = "sulukeraacd";
const FIREBASE_DB = "https://sulukeraacd-default-rtdb.firebaseio.com";
const ALLOWED_ORIGINS = new Set([
  "https://acd.sulukera.com",
  "http://localhost",
  "http://127.0.0.1",
]);

function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const allowed =
    ALLOWED_ORIGINS.has(origin) ||
    origin.startsWith("http://localhost:") ||
    origin.startsWith("http://127.0.0.1:");
  return {
    "Access-Control-Allow-Origin": allowed
      ? origin
      : "https://acd.sulukera.com",
    "Access-Control-Allow-Headers":
      "Authorization, Content-Type, X-File-Name, X-Group-Id",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    Vary: "Origin",
  };
}
function reply(request, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json;charset=UTF-8",
      ...corsHeaders(request),
    },
  });
}
function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}
function base64UrlBytes(value) {
  const normalized = value
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Uint8Array.from(atob(normalized), (c) => c.charCodeAt(0));
}
function decodePart(value) {
  return JSON.parse(new TextDecoder().decode(base64UrlBytes(value)));
}

let cachedJwks = { expires: 0, keys: [] };
async function verifyFirebaseToken(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) fail("UNAUTHENTICATED", 401);
  const header = decodePart(parts[0]),
    payload = decodePart(parts[1]);
  const now = Math.floor(Date.now() / 1000);
  if (
    header.alg !== "RS256" ||
    !header.kid ||
    payload.aud !== PROJECT_ID ||
    payload.iss !== `https://securetoken.google.com/${PROJECT_ID}` ||
    !payload.sub ||
    payload.exp <= now
  )
    fail("INVALID_TOKEN", 401);
  if (cachedJwks.expires < Date.now()) {
    const response = await fetch(
      "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
    );
    if (!response.ok) fail("AUTH_KEYS_UNAVAILABLE", 503);
    cachedJwks = {
      keys: (await response.json()).keys || [],
      expires: Date.now() + 60 * 60 * 1000,
    };
  }
  const jwk = cachedJwks.keys.find((key) => key.kid === header.kid);
  if (!jwk) fail("UNKNOWN_SIGNING_KEY", 401);
  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    base64UrlBytes(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  if (!valid) fail("INVALID_SIGNATURE", 401);
  return payload;
}
async function firebaseRead(path, token) {
  const response = await fetch(
    `${FIREBASE_DB}/${path}.json?auth=${encodeURIComponent(token)}`,
  );
  if (!response.ok) fail("PROFILE_ACCESS_DENIED", 403);
  return response.json();
}
async function firebaseStudentEnrollments(studentKey, token) {
  const response = await fetch(
    `${FIREBASE_DB}/enrollments.json?auth=${encodeURIComponent(token)}&orderBy=%22studentKey%22&equalTo=${encodeURIComponent(JSON.stringify(studentKey))}`,
  );
  if (!response.ok) fail("ENROLLMENT_ACCESS_DENIED", 403);
  return response.json();
}
async function firebaseStudentGrades(studentKey,token){
  const response=await fetch(`${FIREBASE_DB}/grades.json?auth=${encodeURIComponent(token)}&orderBy=%22studentKey%22&equalTo=${encodeURIComponent(JSON.stringify(studentKey))}`);
  if(!response.ok)fail('GRADE_ACCESS_DENIED',403);
  return response.json();
}
function isProfessionalSubject(subjectKey) {
  return String(subjectKey || "").startsWith("professional_");
}
async function firebaseProfessionalEnrollment(studentKey, token) {
  return firebaseRead(
    `professionalEnrollments/${studentKey}/organizational_behavior`,
    token,
  );
}
async function eligibleStudentKeys(subjectKey, batch, token) {
  if (isProfessionalSubject(subjectKey)) {
    const [enrollments, students] = await Promise.all([
        firebaseRead("professionalEnrollments", token),
        firebaseRead("students", token),
      ]),
      keys = new Set();
    for (const [studentKey, programs] of Object.entries(enrollments || {})) {
      const enrollment = programs?.organizational_behavior,
        student = students?.[studentKey];
      if (
        enrollment?.status === "active" &&
        student && SulukeraStudentAccount.isActive(student) &&
        SulukeraPro.idFor(enrollment, student) === SulukeraPro.idOfBatch(batch)
      )
        keys.add(studentKey);
    }
    return keys;
  }
  const [enrollments, students] = await Promise.all([
    firebaseRead("enrollments", token),
    firebaseRead("students", token),
  ]);
  const keys = new Set();
  for (const enrollment of Object.values(enrollments || {})) {
    if (enrollment?.subjectKey !== subjectKey || !enrollment.studentKey)
      continue;
    const student = students?.[enrollment.studentKey];
    if (!student || !SulukeraStudentAccount.isActive(student)) continue;
    if (
      batch &&
      String(student.batch || "")
        .trim()
        .toLowerCase() !== String(batch).trim().toLowerCase()
    )
      continue;
    keys.add(enrollment.studentKey);
  }
  return keys;
}
async function authenticate(request) {
  const authorization = request.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) fail("UNAUTHENTICATED", 401);
  const token = authorization.slice(7);
  const jwt = await verifyFirebaseToken(token);
  const profile = await firebaseRead(`users/${jwt.sub}`, token);
  if (!profile?.role) fail("ACCOUNT_NOT_REGISTERED", 403);
  if(profile.role==='student'){
    if(!profile.studentKey)fail('STUDENT_LINK_MISSING',403);
    const [student,professional]=await Promise.all([firebaseRead(`students/${profile.studentKey}`,token),firebaseProfessionalEnrollment(profile.studentKey,token)]);
    if(!student||SulukeraStudentAccount.resolve(student,{professional},[profile])!=='active')fail('ACCOUNT_INACTIVE',403);
  }
  return { uid: jwt.sub, token, profile };
}
function requireRole(auth, ...roles) {
  if (!roles.includes(auth.profile.role)) fail("FORBIDDEN", 403);
}
function iso(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) fail("INVALID_DATE");
  return date.toISOString();
}
function answerIndex(value) {
  if (Number.isInteger(value) && value >= 0 && value <= 3) return value;
  const normalized = String(value || "")
    .trim()
    .toUpperCase();
  return (
    { A: 0, أ: 0, ا: 0, B: 1, ب: 1, C: 2, ج: 2, D: 3, د: 3 }[normalized] ?? -1
  );
}
async function bodyJson(request) {
  try {
    return await request.json();
  } catch {
    fail("INVALID_JSON");
  }
}
function base64Url(value) {
  return btoa(
    String.fromCharCode(
      ...(value instanceof Uint8Array
        ? value
        : new TextEncoder().encode(value)),
    ),
  )
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
let serviceTokenCache = { token: "", expires: 0 };
async function firebaseAdminToken(env) {
  if (serviceTokenCache.expires > Date.now() + 60000)
    return serviceTokenCache.token;
  let account;
  try {
    account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  } catch {
    fail("ADMIN_CREDENTIAL_UNAVAILABLE", 503);
  }
  const pem = account.private_key
    .replace(/-----[^-]+-----/g, "")
    .replace(/\s/g, "");
  const key = await crypto.subtle.importKey(
    "pkcs8",
    Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const now = Math.floor(Date.now() / 1000),
    header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" })),
    payload = base64Url(
      JSON.stringify({
        iss: account.client_email,
        scope: "https://www.googleapis.com/auth/identitytoolkit https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email",
        aud: "https://oauth2.googleapis.com/token",
        iat: now,
        exp: now + 3600,
      }),
    );
  const signature = base64Url(
    new Uint8Array(
      await crypto.subtle.sign(
        "RSASSA-PKCS1-v1_5",
        key,
        new TextEncoder().encode(`${header}.${payload}`),
      ),
    ),
  );
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${header}.${payload}.${signature}`,
    }),
  });
  if (!response.ok) fail("ADMIN_TOKEN_FAILED", 503);
  const data = await response.json();
  serviceTokenCache = {
    token: data.access_token,
    expires: Date.now() + Number(data.expires_in || 3600) * 1000,
  };
  return data.access_token;
}
async function adminChangeStudentPassword(request, env, auth) {
  requireRole(auth, "admin", "academic_admin");
  const body = await bodyJson(request),
    username = String(body.username || "")
      .trim()
      .toLowerCase(),
    password = String(body.password || "");
  if (!/^sul-\d+$/i.test(username) || password.length < 8)
    fail("INVALID_PASSWORD_REQUEST");
  const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(username),
    ),
    email = `${Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("")}@login.sulukera.invalid`,
    token = await firebaseAdminToken(env),
    headers = {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
  const lookup = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${PROJECT_ID}/accounts:lookup`,
    { method: "POST", headers, body: JSON.stringify({ email: [email] }) },
  );
  const found = await lookup.json();
  if (!lookup.ok || !found.users?.[0]?.localId)
    fail("STUDENT_AUTH_NOT_FOUND", 404);
  const update = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${PROJECT_ID}/accounts:update`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        localId: found.users[0].localId,
        password,
        emailVerified: true,
      }),
    },
  );
  if (!update.ok) fail("PASSWORD_UPDATE_FAILED", 502);
  return { updated: true };
}
async function adminSetStaffPassword(request, env, auth) {
  requireRole(auth, "admin");
  if (auth.profile.adminProfile && auth.profile.adminProfile !== "full")
    fail("FORBIDDEN", 403);
  const body = await bodyJson(request),
    username = String(body.username || "")
      .trim()
      .toLowerCase(),
    password = String(body.password || "");
  if (!username || /^sul-\d+$/i.test(username) || password.length < 8)
    fail("INVALID_PASSWORD_REQUEST");
  const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(username),
    ),
    email = `${Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("")}@login.sulukera.invalid`,
    token = await firebaseAdminToken(env),
    headers = {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
  const lookup = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${PROJECT_ID}/accounts:lookup`,
    { method: "POST", headers, body: JSON.stringify({ email: [email] }) },
  );
  const found = lookup.ok ? await lookup.json() : {};
  const existingUid = found.users?.[0]?.localId;
  if (!existingUid) {
    const create = await fetch(
      `https://identitytoolkit.googleapis.com/v1/projects/${PROJECT_ID}/accounts`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ email, password, emailVerified: true }),
      },
    );
    const created = await create.json().catch(() => ({}));
    if (!create.ok || !created.localId) fail("STAFF_AUTH_CREATE_FAILED", 502);
    return { uid: created.localId, created: true, updated: true };
  }
  const update = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${PROJECT_ID}/accounts:update`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({ localId: existingUid, password, emailVerified: true }),
    },
  );
  if (!update.ok) fail("PASSWORD_UPDATE_FAILED", 502);
  return { uid: existingUid, created: false, updated: true };
}
async function adminLookupAuthAccount(request, env, auth) {
  requireRole(auth, "admin", "academic_admin");
  const body = await bodyJson(request),
    username = String(body.username || "")
      .trim()
      .toLowerCase();
  if (!username) fail("INVALID_USERNAME");
  const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(username),
    ),
    email = `${Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("")}@login.sulukera.invalid`,
    token = await firebaseAdminToken(env),
    headers = {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
  const lookup = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${PROJECT_ID}/accounts:lookup`,
    { method: "POST", headers, body: JSON.stringify({ email: [email] }) },
  );
  const found = await lookup.json();
  if (!lookup.ok || !found.users?.[0]?.localId)
    fail("AUTH_ACCOUNT_NOT_FOUND", 404);
  return { uid: found.users[0].localId };
}

async function saveExam(request, env, auth) {
  requireRole(auth, "admin");
  const body = await bodyJson(request),
    questions = Array.isArray(body.questions) ? body.questions : [];
  if (
    !body.scheduleKey ||
    !body.batch ||
    !body.subjectKey ||
    !body.subjectName ||
    !questions.length
  )
    fail("MISSING_EXAM_FIELDS");
  const normalized = questions.map((question, index) => {
    const choices = [
      question.choiceA,
      question.choiceB,
      question.choiceC,
      question.choiceD,
    ].map((value) => String(value || "").trim());
    while(choices.length&&choices[choices.length-1]==='')choices.pop();
    const correct = answerIndex(question.answer),
      points = Number(question.points);
    if (
      !String(question.text || "").trim() ||
      choices.some((value) => !value) ||
      choices.length<2 || correct < 0 || correct>=choices.length ||
      !(points > 0)
    )
      fail(`INVALID_QUESTION_${index + 1}`);
    return {
      id: crypto.randomUUID(),
      position: index + 1,
      prompt: String(question.text).trim(),
      choices,
      correct,
      points,
    };
  });
  const total = normalized.reduce((sum, question) => sum + question.points, 0);
  if (Math.abs(total - 20) > 0.001) fail("TOTAL_MUST_EQUAL_20");
  const existing = await env.DB.prepare(
    "SELECT id, created_at FROM exams WHERE schedule_key=?",
  )
    .bind(body.scheduleKey)
    .first();
  const id = existing?.id || crypto.randomUUID(),
    now = new Date().toISOString();
  const opensAt = iso(body.opensAt),
    closesAt = iso(body.closesAt);
  if (closesAt <= opensAt) fail("INVALID_EXAM_WINDOW");
  const statements = [
    env.DB.prepare(
      `INSERT INTO exams (id,schedule_key,batch,subject_key,subject_name,opens_at,closes_at,duration_minutes,max_attempts,status,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(schedule_key) DO UPDATE SET batch=excluded.batch,subject_key=excluded.subject_key,subject_name=excluded.subject_name,opens_at=excluded.opens_at,closes_at=excluded.closes_at,duration_minutes=excluded.duration_minutes,max_attempts=excluded.max_attempts,status=excluded.status,updated_at=excluded.updated_at`,
    ).bind(
      id,
      body.scheduleKey,
      body.batch,
      body.subjectKey,
      body.subjectName,
      opensAt,
      closesAt,
      Number(body.durationMinutes) || 120,
      body.maxAttempts===0?0:(Number(body.maxAttempts)||2),
      body.status === "published" ? "published" : "draft",
      auth.uid,
      existing?.created_at || now,
      now,
    ),
    env.DB.prepare("DELETE FROM questions WHERE exam_id=?").bind(id),
    ...normalized.map((question) =>
      env.DB.prepare(
        "INSERT INTO questions (id,exam_id,position,prompt,choices_json,correct_index,points) VALUES (?,?,?,?,?,?,?)",
      ).bind(
        question.id,
        id,
        question.position,
        question.prompt,
        JSON.stringify(question.choices),
        question.correct,
        question.points,
      ),
    ),
  ];
  await env.DB.batch(statements);
  return {
    id,
    status: body.status === "published" ? "published" : "draft",
    questionCount: normalized.length,
    total,
  };
}
async function adminExams(env, auth) {
  requireRole(auth, "admin");
  return (
    await env.DB.prepare(
      "SELECT e.*, (SELECT COUNT(*) FROM questions q WHERE q.exam_id=e.id) question_count FROM exams e ORDER BY opens_at DESC",
    ).all()
  ).results;
}
async function adminResults(env, auth) {
  requireRole(auth, "admin");
  return (
    await env.DB.prepare(
      `SELECT e.id exam_id,e.subject_key,e.subject_name,e.batch,a.student_key,COUNT(a.id) attempt_count,MAX(CASE WHEN a.status='submitted' THEN a.score END) best_score,MAX(CASE WHEN a.status='submitted' THEN a.wrong_count END) last_wrong_count,MAX(a.submitted_at) last_submitted_at,CASE WHEN v.student_key IS NULL THEN 0 ELSE 1 END evaluated FROM exams e JOIN attempts a ON a.exam_id=e.id LEFT JOIN evaluations v ON v.exam_id=e.id AND v.student_key=a.student_key GROUP BY e.id,a.student_key ORDER BY e.opens_at DESC,a.student_key`,
    ).all()
  ).results;
}
async function adminExamDashboard(env, auth, examId) {
  requireRole(auth, "admin");
  const exam = await env.DB.prepare(
    "SELECT e.*, (SELECT COUNT(*) FROM questions q WHERE q.exam_id=e.id) question_count FROM exams e WHERE e.id=?",
  )
    .bind(examId)
    .first();
  if (!exam) fail("EXAM_NOT_FOUND", 404);
  const [eligible, attemptRows, exceptionRows, evaluationRow] =
    await Promise.all([
      eligibleStudentKeys(exam.subject_key, exam.batch, auth.token),
      env.DB.prepare(
        "SELECT student_key,attempt_no,status,score,submitted_at FROM attempts WHERE exam_id=? ORDER BY student_key,attempt_no",
      )
        .bind(examId)
        .all(),
      env.DB.prepare(
        "SELECT student_key FROM exam_exceptions WHERE exam_id=? AND active=1",
      )
        .bind(examId)
        .all(),
      env.DB.prepare(
        "SELECT COUNT(*) response_count FROM evaluations WHERE exam_id=?",
      )
        .bind(examId)
        .first(),
    ]);
  const exceptions = new Set(
    (exceptionRows.results || []).map((row) => row.student_key),
  );
  const byStudent = new Map(
    Array.from(eligible, (key) => [
      key,
      {
        studentKey: key,
        attemptCount: 0,
        submittedCount: 0,
        activeCount: 0,
        bestScore: null,
        lastSubmittedAt: null,
        hasException: exceptions.has(key),
      },
    ]),
  );
  const attemptScores = { 1: [], 2: [] };
  for (const attempt of attemptRows.results || []) {
    if (!byStudent.has(attempt.student_key)) continue;
    const row = byStudent.get(attempt.student_key);
    row.attemptCount++;
    if (attempt.status === "in_progress") row.activeCount++;
    if (attempt.status === "submitted") {
      row.submittedCount++;
      const score = Number(attempt.score);
      if (Number.isFinite(score)) {
        row.bestScore =
          row.bestScore === null ? score : Math.max(row.bestScore, score);
        if (attemptScores[attempt.attempt_no])
          attemptScores[attempt.attempt_no].push(score);
      }
      if (
        attempt.submitted_at &&
        (!row.lastSubmittedAt || attempt.submitted_at > row.lastSubmittedAt)
      )
        row.lastSubmittedAt = attempt.submitted_at;
    }
  }
  const students = Array.from(byStudent.values()),
    submitted = students.filter((row) => row.submittedCount > 0),
    passed = submitted.filter((row) => row.bestScore >= 16);
  const bands = [
    { label: "18–20", min: 18, max: 20, count: 0 },
    { label: "16–<18", min: 16, max: 18, count: 0 },
    { label: "12–<16", min: 12, max: 16, count: 0 },
    { label: "أقل من 12", min: 0, max: 12, count: 0 },
  ];
  for (const row of submitted) {
    const band = bands.find(
      (item) =>
        row.bestScore >= item.min &&
        (item.max === 20
          ? row.bestScore <= item.max
          : row.bestScore < item.max),
    );
    if (band) band.count++;
  }
  const average = (values) =>
    values.length
      ? Math.round(
          (values.reduce((sum, value) => sum + value, 0) / values.length) * 10,
        ) / 10
      : null;
  return {
    exam,
    metrics: {
      eligible: students.length,
      submitted: submitted.length,
      absent: Math.max(0, students.length - submitted.length),
      passed: passed.length,
      successRate: submitted.length
        ? Math.round((passed.length / submitted.length) * 1000) / 10
        : 0,
      averageScore: submitted.length
        ? average(submitted.map((row) => row.bestScore))
        : null,
      responseCount: Number(evaluationRow?.response_count) || 0,
    },
    bands,
    attemptAverages: {
      first: average(attemptScores[1]),
      second: average(attemptScores[2]),
    },
    students,
  };
}
async function evaluationAnalytics(env, cutoff = "") {
  const rows = (
    await env.DB.prepare(
      `SELECT e.id exam_id,e.subject_key,e.subject_name,e.batch,v.student_key,v.responses_json,v.submitted_at,COALESCE(p.status,'draft') publication_status,COALESCE(p.show_comments,0) show_comments,p.approved_at FROM evaluations v JOIN exams e ON e.id=v.exam_id LEFT JOIN evaluation_publications p ON p.exam_id=e.id ${evaluationCutoffWhere} ORDER BY e.opens_at DESC,v.submitted_at DESC`,
    ).bind(cutoff,cutoff).all()
  ).results;
  const groups = new Map();
  for (const row of rows) {
    let responses = {};
    try {
      responses = JSON.parse(row.responses_json || "{}");
    } catch {}
    if (!groups.has(row.exam_id))
      groups.set(row.exam_id, {
        examId: row.exam_id,
        subjectKey: row.subject_key,
        subjectName: row.subject_name,
        batch: row.batch,
        responseCount: 0,
        publicationStatus: row.publication_status,
        showComments: Boolean(row.show_comments),
        approvedAt: row.approved_at,
        questions: Object.fromEntries(
          Array.from({ length: 11 }, (_, index) => [
            `q${index + 5}`,
            { sum: 0, count: 0, distribution: [0, 0, 0, 0, 0] },
          ]),
        ),
        comments: {
          improvements: [],
          lecturerMessages: [],
          additionalNotes: [],
        },
      });
    const group = groups.get(row.exam_id);
    group.responseCount++;
    for (let number = 5; number <= 15; number++) {
      const value = Number(responses[`q${number}`]);
      if (value >= 1 && value <= 5) {
        group.questions[`q${number}`].sum += value;
        group.questions[`q${number}`].count++;
        group.questions[`q${number}`].distribution[value - 1]++;
      }
    }
    const addComment = (field, target) => {
      const text = String(responses[field] || "").trim();
      if (text)
        group.comments[target].push({ text, submittedAt: row.submitted_at });
    };
    addComment("improvement", "improvements");
    addComment("lecturerMessage", "lecturerMessages");
    addComment("additionalNotes", "additionalNotes");
  }
  return Array.from(groups.values()).map((group) => ({
    ...group,
    questions: Object.fromEntries(
      Object.entries(group.questions).map(([key, value]) => [
        key,
        {
          count: value.count,
          average: value.count
            ? Math.round((value.sum / value.count) * 100) / 100
            : 0,
          percent: value.count
            ? Math.round((value.sum / value.count / 5) * 1000) / 10
            : 0,
          distribution: value.distribution,
        },
      ]),
    ),
  }));
}
async function adminEvaluations(env, auth, cutoff = "") {
  requireRole(auth, "admin");
  const groups = await evaluationAnalytics(env, cutoff);
  return Promise.all(
    groups.map(async (group) => {
      const eligible = await eligibleStudentKeys(
        group.subjectKey,
        group.batch,
        auth.token,
      );
      return {
        ...group,
        eligibleCount: eligible.size,
        responseRate: eligible.size
          ? Math.round((group.responseCount / eligible.size) * 1000) / 10
          : 0,
      };
    }),
  );
}
async function saveEvaluationPublication(request, env, auth) {
  requireRole(auth, "admin");
  const body = await bodyJson(request);
  if (!body.examId) fail("MISSING_EXAM_ID");
  const status = body.status === "published" ? "published" : "draft",
    showComments = body.showComments === true ? 1 : 0,
    now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO evaluation_publications (exam_id,status,show_comments,approved_by,approved_at,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(exam_id) DO UPDATE SET status=excluded.status,show_comments=excluded.show_comments,approved_by=excluded.approved_by,approved_at=excluded.approved_at,updated_at=excluded.updated_at`,
  )
    .bind(
      body.examId,
      status,
      showComments,
      status === "published" ? auth.uid : null,
      status === "published" ? now : null,
      now,
    )
    .run();
  return {
    saved: true,
    status,
    showComments: Boolean(showComments),
    approvedAt: status === "published" ? now : null,
  };
}
async function professionalLecturerSubjects(auth) {
  const program = await firebaseRead(
      "professionalPrograms/organizational_behavior",
      auth.token,
    ),
    ids = new Set(
      [auth.uid, auth.profile.username, auth.profile.id, auth.profile.userId]
        .filter(Boolean)
        .map((value) => String(value).trim().toLowerCase()),
    ),
    allowed = new Set();
  // Cohorts this lecturer teaches; results of other cohorts stay out of reach.
  allowed.cohorts = new Set();
  for (const cohort of SulukeraPro.views(program))
    for (const track of Object.values(cohort.program?.tracks || {}))
      for (const unit of Object.values(track?.units || {}))
        if (
          ids.has(
            String(unit?.lecturerUserId || "")
              .trim()
              .toLowerCase(),
          )
        ) {
          allowed.add("professional_organizational_behavior_final");
          allowed.cohorts.add(cohort.id);
        }
  return allowed;
}
const inLecturerCohort = (professional, subjectKey, batch) =>
  !isProfessionalSubject(subjectKey) ||
  professional.cohorts.has(SulukeraPro.idOfBatch(batch));
async function lecturerEvaluations(env, auth) {
  requireRole(auth, "lecturer");
  const subjectRecords = await firebaseRead("subjects", auth.token);
  const identifiers = new Set(
    [auth.uid, auth.profile.username, auth.profile.id, auth.profile.userId]
      .filter(Boolean)
      .map((value) => String(value).trim().toLowerCase()),
  );
  const professional = await professionalLecturerSubjects(auth);
  const allowed = new Set([
    ...Object.entries(subjectRecords || {})
      .filter(([, subject]) =>
        identifiers.has(
          String(subject?.lecturerUserId || "")
            .trim()
            .toLowerCase(),
        ),
      )
      .map(([key]) => key),
    ...professional,
  ]);
  if (!allowed.size) return [];
  return (await evaluationAnalytics(env))
    .filter(
      (group) =>
        allowed.has(group.subjectKey) &&
        inLecturerCohort(professional, group.subjectKey, group.batch) &&
        group.publicationStatus === "published" &&
        group.responseCount >= 3,
    )
    .map((group) => ({
      ...group,
      comments: group.showComments
        ? group.comments
        : { improvements: [], lecturerMessages: [], additionalNotes: [] },
    }));
}
async function lecturerResults(env, auth) {
  requireRole(auth, "lecturer");
  const subjectRecords = await firebaseRead("subjects", auth.token);
  const identifiers = new Set(
    [auth.uid, auth.profile.username, auth.profile.id, auth.profile.userId]
      .filter(Boolean)
      .map((value) => String(value).trim().toLowerCase()),
  );
  const professional = await professionalLecturerSubjects(auth);
  const allowedSubjectKeys = new Set([
    ...Object.entries(subjectRecords || {})
      .filter(([, subject]) =>
        identifiers.has(
          String(subject?.lecturerUserId || "")
            .trim()
            .toLowerCase(),
        ),
      )
      .map(([key]) => key),
    ...professional,
  ]);
  if (!allowedSubjectKeys.size) return [];
  const rows = (
    await env.DB.prepare(
      `SELECT e.id exam_id,e.subject_key,e.subject_name,e.batch,a.student_key,COUNT(a.id) attempt_count,SUM(CASE WHEN a.status='submitted' THEN 1 ELSE 0 END) submitted_count,SUM(CASE WHEN a.status='in_progress' THEN 1 ELSE 0 END) active_count,MAX(CASE WHEN a.status='submitted' THEN a.score END) best_score,MAX(CASE WHEN a.status='submitted' THEN a.wrong_count END) last_wrong_count,MAX(a.submitted_at) last_submitted_at,CASE WHEN v.student_key IS NULL THEN 0 ELSE 1 END evaluated FROM exams e JOIN attempts a ON a.exam_id=e.id LEFT JOIN evaluations v ON v.exam_id=e.id AND v.student_key=a.student_key GROUP BY e.id,a.student_key ORDER BY e.opens_at DESC,a.student_key`,
    ).all()
  ).results;
  return rows.filter(
    (row) =>
      allowedSubjectKeys.has(row.subject_key) &&
      inLecturerCohort(professional, row.subject_key, row.batch),
  );
}
async function saveException(request, env, auth) {
  requireRole(auth, "admin");
  const body = await bodyJson(request);
  if (!body.examId || !body.studentKey) fail("MISSING_EXCEPTION_FIELDS");
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO exam_exceptions (exam_id,student_key,opens_at,closes_at,duration_minutes,extra_attempts,active,reason,updated_by,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(exam_id,student_key) DO UPDATE SET opens_at=excluded.opens_at,closes_at=excluded.closes_at,duration_minutes=excluded.duration_minutes,extra_attempts=excluded.extra_attempts,active=excluded.active,reason=excluded.reason,updated_by=excluded.updated_by,updated_at=excluded.updated_at`,
  )
    .bind(
      body.examId,
      body.studentKey,
      body.opensAt ? iso(body.opensAt) : null,
      body.closesAt ? iso(body.closesAt) : null,
      body.durationMinutes || null,
      Number(body.extraAttempts) || 0,
      body.active === false ? 0 : 1,
      String(body.reason || ""),
      auth.uid,
      now,
    )
    .run();
  return { saved: true };
}
async function studentContext(auth) {
  requireRole(auth, "student");
  if (!auth.profile.studentKey) fail("STUDENT_LINK_MISSING", 403);
  const student = await firebaseRead(
    `students/${auth.profile.studentKey}`,
    auth.token,
  );
  if (!student) fail("STUDENT_NOT_FOUND", 404);
  if(!SulukeraStudentAccount.isActive(student))fail('ACCOUNT_INACTIVE',403);
  const [enrollments, professional] = await Promise.all([
      firebaseStudentEnrollments(auth.profile.studentKey, auth.token),
      firebaseProfessionalEnrollment(auth.profile.studentKey, auth.token),
    ]),
    subjectKeys = new Set(
      Object.values(enrollments || {})
        .map((enrollment) => enrollment.subjectKey)
        .filter(Boolean),
    );
  if (professional?.status === "active")
    subjectKeys.add("professional_organizational_behavior_final");
  const academicSubjects = await firebaseRead("subjects", auth.token);
  const academicPackages = await firebaseRead("packages", auth.token);
  for(const subjectKey of subjectKeys) {
    if(!globalThis.SulukeraAcademicPolicy.subjectAllowed(student,academicSubjects?.[subjectKey],academicPackages||{})) subjectKeys.delete(subjectKey);
  }
  return { studentKey: auth.profile.studentKey, student, subjectKeys, cohortId: SulukeraPro.idFor(professional, student) };
 
}
export async function studentExams(env, auth, previewContext=null) {
  const { studentKey, student, subjectKeys, cohortId = SulukeraPro.idFor(null, student) } = previewContext||await studentContext(auth);
  const exams = (
    await env.DB.prepare(
      `SELECT e.*, x.opens_at exception_opens_at,x.closes_at exception_closes_at,x.duration_minutes exception_duration,x.extra_attempts,x.active exception_active FROM exams e LEFT JOIN exam_exceptions x ON x.exam_id=e.id AND x.student_key=? WHERE e.status='published' ORDER BY e.opens_at`,
    )
      .bind(studentKey)
      .all()
  ).results.filter(
    (exam) =>
      subjectKeys.has(exam.subject_key) &&
      (isProfessionalSubject(exam.subject_key)
        ? SulukeraPro.idOfBatch(exam.batch) === cohortId
        : String(exam.batch).trim().toLowerCase() ===
          String(student.batch || "")
            .trim()
            .toLowerCase()) &&
      !(
        exam.exception_active &&
        !exam.exception_opens_at &&
        !exam.exception_closes_at
      ),
  );
  const attempts = (
    await env.DB.prepare(
      "SELECT exam_id,attempt_no,status,wrong_count,score FROM attempts WHERE student_key=? ORDER BY exam_id,attempt_no",
    )
      .bind(studentKey)
      .all()
  ).results;
  const evaluations = (
    await env.DB.prepare("SELECT exam_id FROM evaluations WHERE student_key=?")
      .bind(studentKey)
      .all()
  ).results;
  return exams.map((exam) => {
    const mine = attempts.filter((attempt) => attempt.exam_id === exam.id),
      evaluated = evaluations.some((row) => row.exam_id === exam.id);
    return {
      id: exam.id,
      subjectKey: exam.subject_key,
      subjectName: exam.subject_name,
      opensAt: exam.exception_active
        ? exam.exception_opens_at || exam.opens_at
        : exam.opens_at,
      closesAt: exam.exception_active
        ? exam.exception_closes_at || exam.closes_at
        : exam.closes_at,
      durationMinutes: exam.exception_active
        ? exam.exception_duration || exam.duration_minutes
        : exam.duration_minutes,
      maxAttempts:unlimitedExam(exam)?null:exam.max_attempts+(exam.exception_active?exam.extra_attempts||0:0),
      unlimitedAttempts:unlimitedExam(exam),
      attempts: mine.map((attempt) => ({
        attemptNo: attempt.attempt_no,
        status: attempt.status,
        wrongCount: attempt.wrong_count,
        score: attempt.score,
      })),
      evaluated,
    };
  });
}
async function startAttempt(request, env, auth, examId) {
  const { studentKey, student, subjectKeys, cohortId } = await studentContext(auth);
  const exam = await env.DB.prepare(
    `SELECT e.*,x.opens_at exception_opens_at,x.closes_at exception_closes_at,x.duration_minutes exception_duration,x.extra_attempts,x.active exception_active FROM exams e LEFT JOIN exam_exceptions x ON x.exam_id=e.id AND x.student_key=? WHERE e.id=? AND e.status='published'`,
  )
    .bind(studentKey, examId)
    .first();
  if (
    !exam ||
    !subjectKeys.has(exam.subject_key) ||
    (isProfessionalSubject(exam.subject_key)
      ? SulukeraPro.idOfBatch(exam.batch) !== cohortId
      : String(exam.batch).trim().toLowerCase() !==
        String(student.batch || "")
          .trim()
          .toLowerCase())
  )
    fail("EXAM_NOT_FOUND", 404);
  if (
    exam.exception_active &&
    !exam.exception_opens_at &&
    !exam.exception_closes_at
  )
    fail("EXAM_NOT_AVAILABLE", 403);
  const now = new Date(),
    opens = new Date(
      exam.exception_active
        ? exam.exception_opens_at || exam.opens_at
        : exam.opens_at,
    ),
    closes = new Date(
      exam.exception_active
        ? exam.exception_closes_at || exam.closes_at
        : exam.closes_at,
    );
  if (now < opens || now > closes) fail("EXAM_NOT_AVAILABLE", 403);
  const active = await env.DB.prepare(
    "SELECT * FROM attempts WHERE exam_id=? AND student_key=? AND status='in_progress' ORDER BY attempt_no DESC LIMIT 1",
  )
    .bind(examId, studentKey)
    .first();
  let attempt = active && new Date(active.expires_at) > now ? active : null;
  if (!attempt) {
    const count = await env.DB.prepare(
      "SELECT COUNT(*) count FROM attempts WHERE exam_id=? AND student_key=?",
    )
      .bind(examId, studentKey)
      .first();
    const max =
      exam.max_attempts +
      (exam.exception_active ? exam.extra_attempts || 0 : 0);
    if (!unlimitedExam(exam)&&count.count >= max) fail("NO_ATTEMPTS_REMAINING", 403);
    const duration = exam.exception_active
        ? exam.exception_duration || exam.duration_minutes
        : exam.duration_minutes,
      expires = attemptExpiry(now,closes,duration);
    attempt = {
      id: crypto.randomUUID(),
      attempt_no: count.count + 1,
      started_at: now.toISOString(),
      expires_at: expires.toISOString(),
    };
    await env.DB.prepare(
      "INSERT INTO attempts (id,exam_id,student_key,attempt_no,started_at,expires_at,status) VALUES (?,?,?,?,?,?,?)",
    )
      .bind(
        attempt.id,
        examId,
        studentKey,
        attempt.attempt_no,
        attempt.started_at,
        attempt.expires_at,
        "in_progress",
      )
      .run();
  }
  const questions = (
    await env.DB.prepare(
      "SELECT id,position,prompt,choices_json,points FROM questions WHERE exam_id=? ORDER BY position",
    )
      .bind(examId)
      .all()
  ).results.map((question) => ({
    ...question,
    choices: JSON.parse(question.choices_json),
    choices_json: undefined,
  }));
  return {
    attemptId: attempt.id,
    subjectKey:exam.subject_key,
    durationMinutes:exam.exception_active?exam.exception_duration||exam.duration_minutes:exam.duration_minutes,
    unlimitedAttempts:unlimitedExam(exam),
    attemptNo: attempt.attempt_no,
    expiresAt: attempt.expires_at,
    questions,
  };
}
async function submitAttempt(request, env, auth, attemptId) {
  const { studentKey } = await studentContext(auth);
  const attempt = await env.DB.prepare(
    "SELECT * FROM attempts WHERE id=? AND student_key=?",
  )
    .bind(attemptId, studentKey)
    .first();
  if (!attempt) fail("ATTEMPT_NOT_FOUND", 404);
  if (attempt.status !== "in_progress") fail("ATTEMPT_ALREADY_SUBMITTED", 409);
  if (Date.now() > new Date(attempt.expires_at).getTime() + 60000)
    fail("ATTEMPT_EXPIRED", 409);
  const body = await bodyJson(request),
    answers =
      body.answers && typeof body.answers === "object" ? body.answers : {};
  const questions = (
    await env.DB.prepare(
      "SELECT id,correct_index,points FROM questions WHERE exam_id=?",
    )
      .bind(attempt.exam_id)
      .all()
  ).results;
  let score = 0,
    wrong = 0;
  for (const question of questions) {
    if (answerIndex(answers[question.id]) === question.correct_index)
      score += question.points;
    else wrong++;
  }
  await env.DB.prepare(
    "UPDATE attempts SET status='submitted',submitted_at=?,score=?,wrong_count=?,answers_json=? WHERE id=?",
  )
    .bind(
      new Date().toISOString(),
      score,
      wrong,
      JSON.stringify(answers),
      attemptId,
    )
    .run();
  const exam = await env.DB.prepare("SELECT max_attempts,subject_key FROM exams WHERE id=?")
      .bind(attempt.exam_id)
      .first(),
    exception = await env.DB.prepare(
      "SELECT extra_attempts FROM exam_exceptions WHERE exam_id=? AND student_key=? AND active=1",
    )
      .bind(attempt.exam_id, studentKey)
      .first(),
    count = await env.DB.prepare(
      "SELECT COUNT(*) count FROM attempts WHERE exam_id=? AND student_key=?",
    )
      .bind(attempt.exam_id, studentKey)
      .first();
  if(exam.subject_key==='professional_organizational_behavior_final')await syncProfessionalExamResults(env,firebaseAdminToken,{studentKey,examId:attempt.exam_id}).catch(error=>console.error('professional_result_retry_pending',error.message));
  return {
    submitted: true,
    score,
    wrongCount: wrong,
    perfect: wrong === 0,
    attemptsRemaining:remainingAttempts(exam,count.count,exception?.extra_attempts),
    unlimitedAttempts:unlimitedExam(exam),
  };
}
async function submitEvaluation(request, env, auth, examId) {
  const { studentKey } = await studentContext(auth);
  const body = await bodyJson(request),
    responses = body.responses;
  if (!responses || typeof responses !== "object") fail("EVALUATION_REQUIRED");
  for (let number = 5; number <= 15; number++) {
    const rating = Number(responses[`q${number}`]);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5)
      fail("EVALUATION_INCOMPLETE", 400);
  }
  if (
    typeof responses.improvement !== "string" ||
    !responses.improvement.trim()
  )
    fail("EVALUATION_INCOMPLETE", 400);
  const submitted = await env.DB.prepare(
    "SELECT COUNT(*) count FROM attempts WHERE exam_id=? AND student_key=? AND status='submitted'",
  )
    .bind(examId, studentKey)
    .first();
  if (!submitted.count) fail("NO_SUBMITTED_ATTEMPT", 409);
  await env.DB.prepare(
    "INSERT INTO evaluations (exam_id,student_key,responses_json,submitted_at) VALUES (?,?,?,?) ON CONFLICT(exam_id,student_key) DO UPDATE SET responses_json=excluded.responses_json,submitted_at=excluded.submitted_at",
  )
    .bind(
      examId,
      studentKey,
      JSON.stringify(responses),
      new Date().toISOString(),
    )
    .run();
  const best = await env.DB.prepare(
    "SELECT MAX(score) score FROM attempts WHERE exam_id=? AND student_key=? AND status='submitted'",
  )
    .bind(examId, studentKey)
    .first();
  const exam = await env.DB.prepare("SELECT subject_key FROM exams WHERE id=?").bind(examId).first();
  if(exam?.subject_key==='professional_organizational_behavior_final')
    await syncProfessionalExamResults(env,firebaseAdminToken,{studentKey,examId}).catch(error=>console.error('professional_result_retry_pending',error.message));
  else
    await syncAcademicExamGrades(env,firebaseAdminToken,{studentKey}).catch(error=>console.error('academic_result_retry_pending',error.message));
  return { evaluated: true, bestScore: best.score };
}

export default {
  scheduled(event,env,ctx){
    ctx.waitUntil(syncExamScheduleMirror(env,firebaseAdminToken).catch(error=>console.error('exam_schedule_mirror',error.message)));
    if(event.cron==='* * * * *')ctx.waitUntil(processProductivityAudit(env).catch(error=>console.error('productivity_audit',error.message)));
    if(event.cron==='0 20 * * *'){if(env.ZOOM_RECORDINGS_AUTO==='true')ctx.waitUntil(discoverNightlyRecordings(env,{firebaseAdminToken}).catch(error=>console.error('nightly_recording_discovery',error.message)));return;}
    if(event.cron==='*/2 * * * *'){if(env.ZOOM_RECORDINGS_AUTO==='true')ctx.waitUntil(processNightlyRecordingQueue(env,{firebaseAdminToken}).catch(error=>console.error('nightly_recording_queue',error.message)));return;}
    if(env.ZOOM_ATTENDANCE_AUTO==='true'&&Math.floor(event.scheduledTime/60000)%5===0){ctx.waitUntil(runAttendanceSync(env,{firebaseAdminToken}).catch(error=>console.error('zoom_attendance_sync',error.message)));return;}
    ctx.waitUntil(finalizeAutomaticCoursework(env,firebaseAdminToken));
    ctx.waitUntil(syncProfessionalExamResults(env,firebaseAdminToken));
    ctx.waitUntil(syncAcademicExamGrades(env,firebaseAdminToken,{limit:20}));
    ctx.waitUntil(retryPendingCoursework(env,{firebaseAdminToken}).then(result=>{if(result.attempted)console.log("coursework_sync_retry",result);}));
  },
  async fetch(request, env) {
    let completeAudit=null;
    const response=await (async()=>{
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    try {
      const url = new URL(request.url),
        path = url.pathname.replace(/\/+$/, "") || "/";
      if (path === "/health")
        return reply(request, { ok: true, service: "sulukera-exams" });
      if(path==='/letters/verify'&&request.method==='GET'){const response=reply(request,await verifyLetter(env,url.searchParams.get('code')));response.headers.set('Cache-Control','private, no-store');return response;}
      const pilot=await handleZoomDrivePilot(request,env,path,{firebaseAdminToken});
      if(pilot)return reply(request,pilot.data);
      const academicMedia=await handleAcademicRecordingMedia(request,env,path,corsHeaders);
      if(academicMedia)return academicMedia;
      const media = await handleProfessionalRecordingMedia(request,env,path,{corsHeaders});
      if(media)return media;
      const auth = await authenticate(request);
      if(path==='/admin/whatsapp/project-students'&&request.method==='GET')return reply(request,await whatsappProjectStudents(env,auth));
      completeAudit=await beginStaffAudit(request,auth,async(key,entry)=>{
        const token=await firebaseAdminToken(env);
        const saved=await fetch(`${FIREBASE_DB}/staffActivityLogs/${key}.json`,{method:'PUT',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(entry)});
        if(!saved.ok)fail('AUDIT_STORAGE_UNAVAILABLE',503);
      });
      if(path==='/admin/recording-sync'&&request.method==='GET'){requireRole(auth,'admin');await nightlyRecordingSchema(env);return reply(request,{automatic:env.ZOOM_RECORDINGS_AUTO==='true',timeSaudi:'23:00',runs:(await env.DB.prepare('SELECT * FROM nightly_recording_runs ORDER BY day DESC LIMIT 7').all()).results,jobs:(await env.DB.prepare('SELECT source_id,topic,state,reason,attempts,updated_at FROM nightly_recording_jobs ORDER BY updated_at DESC LIMIT 100').all()).results});}
      if(path==='/admin/zoom-attendance'&&request.method==='GET'){
        requireRole(auth,'admin');await attendanceSchema(env);
        const paths=['students','subjects','enrollments','packages','professionalEnrollments'],values=await Promise.all(paths.map(p=>firebaseRead(p,auth.token))),root=Object.fromEntries(paths.map((p,i)=>[p,values[i]||{}]));
        const lessons=(await env.DB.prepare('SELECT id,subject_key,week FROM course_lessons').all()).results,reports=(await env.DB.prepare('SELECT id,host,meeting_id,topic,starts_at,ends_at,state,result_json,updated_at FROM zoom_attendance_reports ORDER BY starts_at DESC LIMIT 100').all()).results;
        const scopeLabels=Object.fromEntries(lessons.map(l=>[l.id,(root.subjects[l.subject_key]?.name||l.subject_key)+' — '+(root.subjects[l.subject_key]?.batch||'')+' — المحاضرة '+l.week]));
        const scopes=[...new Set(reports.flatMap(r=>JSON.parse(r.result_json||'{}').targets||[]))],scopeRosters=Object.fromEntries(scopes.map(key=>[key,attendanceEligibleStudents(key,root,lessons).map(s=>s.key)]));
        const aliases=(await env.DB.prepare('SELECT * FROM zoom_attendance_aliases').all()).results;
        const annotatedReports=reports.map(r=>({...r,approvedNames:savedAttendanceNames(r,aliases,root,lessons)}));
        return reply(request,{scopeLabels,scopeRosters,automatic:env.ZOOM_ATTENDANCE_AUTO==='true',students:Object.entries(root.students).filter(([,s])=>SulukeraStudentAccount.isActive(s)).map(([key,s])=>({key,id:s.id,batch:s.batch||'',name:s.name||[s.firstName,s.midName,s.lastName].filter(Boolean).join(' ')})),reports:annotatedReports});
      }
      if(path==='/admin/zoom-attendance/alias'&&request.method==='POST'){requireRole(auth,'admin');return reply(request,await approveAttendanceAlias(env,{firebaseAdminToken},await request.json(),auth.uid));}
      if(path==='/admin/zoom-attendance/process'&&request.method==='POST'){requireRole(auth,'admin');const b=await request.json();if(!/^[a-f0-9]{64}$/.test(b.reportId||''))throw Object.assign(new Error('INVALID_REPORT_ID'),{status:400});return reply(request,await runAttendanceSync(env,{firebaseAdminToken},{reportId:b.reportId,processOnly:true}));}
      if(path==='/admin/zoom-attendance/retry'&&request.method==='POST'){requireRole(auth,'admin');const b=await request.json();if(!/^[a-f0-9]{64}$/.test(b.reportId||''))throw Object.assign(new Error('INVALID_REPORT_ID'),{status:400});await env.DB.prepare("UPDATE zoom_attendance_reports SET state='fetched' WHERE id=?").bind(b.reportId).run();return reply(request,{queued:true});}
      const recording = await handleProfessionalRecordings(request,env,auth,path,{firebaseRead});
      if(recording)return reply(request,recording.data);
      if(path==='/admin/lecturer-performance' && request.method==='GET'){
        requireRole(auth,'admin');
        const profiles=await firebaseRead('users',auth.token);
        const lecturers=Object.entries(profiles||{}).filter(([,u])=>u.role==='lecturer');
        const ids=lecturers.map(([key,u])=>u.authUid||key);
        let logins={},loginAvailable=true;
        try{
          const token=await firebaseAdminToken(env);
          for(let offset=0;offset<ids.length;offset+=100){
            const response=await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${PROJECT_ID}/accounts:lookup`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({localId:ids.slice(offset,offset+100)})});
            if(!response.ok)throw Error('AUTH_LOOKUP_FAILED');
            for(const user of (await response.json()).users||[])if(Number(user.lastLoginAt)>0)logins[user.localId]=new Date(Number(user.lastLoginAt)).toISOString();
          }
        }catch{loginAvailable=false;}
        const lessons=(await env.DB.prepare('SELECT id,subject_key,week,opens_at,closes_at,status FROM course_lessons').all()).results;
        const reviews=(await env.DB.prepare("SELECT d.lesson_id,d.student_key,d.reviewed_by,d.reviewed_at,d.score,'discussion' AS kind,l.subject_key,l.week FROM academic_discussions d JOIN course_lessons l ON l.id=d.lesson_id WHERE d.reviewed_at IS NOT NULL UNION ALL SELECT r.lesson_id,r.student_key,r.reviewed_by,r.reviewed_at,r.score,'reflection' AS kind,l.subject_key,l.week FROM attendance_reflections r JOIN course_lessons l ON l.id=r.lesson_id WHERE r.reviewed_at IS NOT NULL ORDER BY reviewed_at DESC").all()).results;
        const response=reply(request,{logins,loginAvailable,lessons,reviews});response.headers.set('Cache-Control','private, no-store');return response;
      }
      const ethraa=await handleEthraa(request,env,auth,path,{firebaseRead});
      if(ethraa){const response=reply(request,ethraa.data);response.headers.set('Cache-Control','private, no-store');return response;}
      const lecturerSurvey=await handleLecturerSurvey(request,env,auth,path,{firebaseRead});
      if(lecturerSurvey){const response=reply(request,lecturerSurvey.data);response.headers.set('Cache-Control','private, no-store');return response;}
      const emailCampaign=await handleEmailCampaigns(request,env,auth,path,{firebaseRead});
      if(emailCampaign){const response=reply(request,emailCampaign.data);response.headers.set('Cache-Control','private, no-store');return response;}
      const letters=await handleLetters(request,env,auth,path,{firebaseRead,firebaseAdminToken});
      if(letters){const response=reply(request,letters.data);response.headers.set('Cache-Control','private, no-store');return response;}
      const inquiries=await handleInquiries(request,env,auth,path,{firebaseRead,studentContext});
      if(inquiries){const response=reply(request,inquiries.data);response.headers.set('Cache-Control','private, no-store');return response;}
      const followup=await handleFollowup(request,env,auth,path,{firebaseRead});
      if(followup){const response=reply(request,followup.data);response.headers.set('Cache-Control','private, no-store');return response;}
      const revenue=await handleRevenue(request,env,auth,path);
      if(revenue){const response=reply(request,revenue.data);response.headers.set('Cache-Control','private, no-store');return response;}
      const preview=await handleStudentPreview(request,env,auth,path,{firebaseRead,firebaseStudentGrades,studentExams,professionalPreview:async body=>{
        const result=await handleProfessionalRecordings(new Request('https://preview/admin/professional-recordings/preview',{method:'POST',body:JSON.stringify(body)}),env,auth,'/admin/professional-recordings/preview',{firebaseRead});return result.data;
      }});
      if(preview){const response=reply(request,preview.data);response.headers.set('Cache-Control','private, no-store');return response;}
      const coursework = await handleCoursework(request, env, auth, path, {
        firebaseRead, firebaseAdminToken, studentContext, firebaseStudentGrades,
      });
      if (coursework) return reply(request, coursework.data);
      const graduation = await handleGraduationProject(request, env, auth, path, {
        firebaseRead,
        firebaseAdminToken,
        firebaseAdminRead:async path=>readGraduationDirectory(FIREBASE_DB,path,await firebaseAdminToken(env)),
        corsHeaders,
      });
      if (graduation)
        return graduation.response || reply(request, graduation.data);
      if (path === "/admin/student-password" && request.method === "POST")
        return reply(
          request,
          await adminChangeStudentPassword(request, env, auth),
        );
      if (path === "/admin/staff-password" && request.method === "POST")
        return reply(request, await adminSetStaffPassword(request, env, auth));
      if (path === "/admin/auth-account-lookup" && request.method === "POST")
        return reply(request, await adminLookupAuthAccount(request, env, auth));
      if (path === "/admin/exams" && request.method === "GET")
        return reply(request, { exams: await adminExams(env, auth) });
      let match = path.match(/^\/admin\/exams\/([^/]+)\/dashboard$/);
      if (match && request.method === "GET")
        return reply(request, await adminExamDashboard(env, auth, match[1]));
      if (path === "/admin/results" && request.method === "GET")
        return reply(request, { results: await adminResults(env, auth) });
      if (path === "/admin/evaluations" && request.method === "GET")
        return reply(request, {
          evaluations: await adminEvaluations(env, auth, evaluationMonthCutoff(new URL(request.url).searchParams.get('throughMonth'))),
          throughMonth: new URL(request.url).searchParams.get('throughMonth') || null,
        });
      if (
        path === "/admin/evaluations/publication" &&
        request.method === "POST"
      )
        return reply(
          request,
          await saveEvaluationPublication(request, env, auth),
        );
      if (path === "/lecturer/results" && request.method === "GET")
        return reply(request, { results: await lecturerResults(env, auth) });
      if (path === "/lecturer/evaluations" && request.method === "GET")
        return reply(request, {
          evaluations: await lecturerEvaluations(env, auth),
        });
      if (path === "/admin/exams" && request.method === "POST")
        return reply(request, await saveExam(request, env, auth));
      if (path === "/admin/exceptions" && request.method === "POST")
        return reply(request, await saveException(request, env, auth));
      if (path === "/student/exams" && request.method === "GET")
        return reply(request, { exams: await studentExams(env, auth) });
      match = path.match(/^\/student\/exams\/([^/]+)\/start$/);
      if (match && request.method === "POST")
        return reply(request, await startAttempt(request, env, auth, match[1]));
      match = path.match(/^\/student\/attempts\/([^/]+)\/submit$/);
      if (match && request.method === "POST")
        return reply(
          request,
          await submitAttempt(request, env, auth, match[1]),
        );
      match = path.match(/^\/student\/exams\/([^/]+)\/evaluation$/);
      if (match && request.method === "POST")
        return reply(
          request,
          await submitEvaluation(request, env, auth, match[1]),
        );
      return reply(request, { error: "NOT_FOUND" }, 404);
    } catch (error) {
      console.error(error);
      return reply(
        request,
        { error: error.message || "INTERNAL_ERROR" },
        error.status || 500,
      );
    }
    })();
    if(completeAudit) await completeAudit(response);
    return response;
  },
};
