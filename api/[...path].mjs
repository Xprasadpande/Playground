import fs from "fs";
import os from "os";
import path from "path";
import { createHmac, randomUUID } from "crypto";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { analyzeExam, gradeAnswer } = require("../lib/grader.js");

const SESSION_COOKIE = "examiner_sid";
const SESSION_TTL_MS = 1000 * 60 * 60 * 12;
const SESSION_TTL_S = SESSION_TTL_MS / 1000;
const SESSION_SECRET = process.env.SESSION_SECRET || "examiner-demo-secret";
const DATA_FILE = process.env.VERCEL
  ? path.join(os.tmpdir(), "examiner-store.json")
  : path.join(process.cwd(), "data", "store.json");

export const runtime = "nodejs";

function nowIso() {
  return new Date().toISOString();
}

function average(values) {
  if (!values.length) {
    return 0;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function signValue(value) {
  return createHmac("sha256", SESSION_SECRET).update(value).digest("base64url");
}

function createSessionToken(userId) {
  const payload = Buffer.from(
    JSON.stringify({
      userId,
      exp: Date.now() + SESSION_TTL_MS
    }),
    "utf8"
  ).toString("base64url");

  return `${payload}.${signValue(payload)}`;
}

function parseSessionToken(token) {
  if (!token || !token.includes(".")) {
    return null;
  }

  const [payload, signature] = token.split(".");
  if (signValue(payload) !== signature) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch (error) {
    return null;
  }
}

function parseCookies(cookieHeader) {
  return String(cookieHeader || "")
    .split(";")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .reduce((all, entry) => {
      const index = entry.indexOf("=");
      if (index === -1) {
        return all;
      }
      all[entry.slice(0, index)] = decodeURIComponent(entry.slice(index + 1));
      return all;
    }, {});
}

function buildEnhancedResult(assignment, answerText) {
  const result = gradeAnswer({
    question: assignment.question,
    modelAnswer: assignment.modelAnswer,
    rubricText: assignment.rubric,
    studentAnswer: answerText
  });

  const confidenceAverage = Number(
    average(result.claims.map((claim) => claim.confidence || 0)).toFixed(2)
  );

  const correctionIdeas = [
    ...result.feedback.improvements,
    ...result.feedback.misses
  ];

  const needsReview =
    result.relevance.flagged ||
    confidenceAverage < 0.62 ||
    result.percentage < 55;

  let reviewReason = "Auto-graded successfully.";
  if (result.relevance.flagged) {
    reviewReason = "Flagged because the answer may be off-topic.";
  } else if (confidenceAverage < 0.62) {
    reviewReason = "Flagged because the semantic match confidence is low.";
  } else if (result.percentage < 55) {
    reviewReason = "Flagged because the score is low and may need human review.";
  }

  return {
    ...result,
    confidenceAverage,
    needsReview,
    reviewReason,
    correctionIdeas: correctionIdeas.length
      ? correctionIdeas
      : ["Strong answer overall. Add one more precise supporting point to make it examiner-ready."]
  };
}

function buildSeedStore() {
  const classroomId = "classroom-grade-10-a";
  const teacherId = "teacher-ananya";
  const aaravId = "student-aarav";
  const riyaId = "student-riya";
  const assignmentOneId = "assignment-photosynthesis";
  const assignmentTwoId = "assignment-water-cycle";

  const assignments = [
    {
      id: assignmentOneId,
      title: "Photosynthesis descriptive answer",
      classroomId,
      teacherId,
      status: "ACTIVE",
      deadline: "2026-03-20T17:00:00.000Z",
      question: "Explain the process of photosynthesis in plants.",
      modelAnswer:
        "Photosynthesis occurs in chloroplasts. Chlorophyll absorbs sunlight energy. Plants use carbon dioxide and water to produce glucose. Oxygen is released as a by-product.",
      rubric:
        "Location in chloroplasts = 2\nRole of chlorophyll and sunlight = 2\nUses carbon dioxide and water = 2\nProduces glucose = 2\nReleases oxygen = 2",
      sampleStudentAnswer:
        "Photosynthesis happens inside chlorophyll-containing plastids. The chlorophyll captures sunlight, and the plant uses carbon dioxide plus water to make glucose. Oxygen is given out in the process.",
      createdAt: "2026-03-14T09:00:00.000Z",
      updatedAt: "2026-03-14T09:00:00.000Z"
    },
    {
      id: assignmentTwoId,
      title: "Water cycle and rainfall answer",
      classroomId,
      teacherId,
      status: "ACTIVE",
      deadline: "2026-03-24T17:00:00.000Z",
      question: "Describe the main stages of the water cycle and explain how rainfall occurs.",
      modelAnswer:
        "The water cycle begins with evaporation, where the sun heats water in rivers, lakes, and oceans and turns it into water vapour. Transpiration from plants also adds water vapour to the air. As moist air rises it cools, causing condensation and the formation of clouds. When water droplets in the clouds become heavy enough, precipitation occurs in the form of rain.",
      rubric:
        "Evaporation from water bodies = 2\nTranspiration from plants = 2\nCondensation forms clouds = 2\nCooling of rising moist air = 2\nPrecipitation or rainfall = 2",
      sampleStudentAnswer:
        "The sun causes water to evaporate from lakes and seas. Water also comes from plants. This vapour rises, cools, and forms clouds. When the droplets become heavy, rain falls to the ground.",
      createdAt: "2026-03-14T09:15:00.000Z",
      updatedAt: "2026-03-14T09:15:00.000Z"
    }
  ];

  const riyaAnswer =
    "The sun causes water to evaporate from lakes and seas. Water also comes from plants. This vapour rises and forms clouds. Later rain falls when droplets become heavy.";
  const riyaResult = buildEnhancedResult(assignments[1], riyaAnswer);

  return {
    meta: {
      version: 2,
      createdAt: nowIso()
    },
    classrooms: [
      {
        id: classroomId,
        name: "Grade 10 A",
        subject: "General Science",
        teacherId
      }
    ],
    users: [
      {
        id: teacherId,
        name: "Ananya Rao",
        email: "teacher@examiner.ai",
        password: "demo123",
        role: "teacher",
        classroomId
      },
      {
        id: aaravId,
        name: "Aarav Mehta",
        email: "aarav@student.ai",
        password: "demo123",
        role: "student",
        classroomId
      },
      {
        id: riyaId,
        name: "Riya Sharma",
        email: "riya@student.ai",
        password: "demo123",
        role: "student",
        classroomId
      }
    ],
    assignments,
    submissions: [
      {
        id: "submission-riya-water-cycle",
        assignmentId: assignmentTwoId,
        studentId: riyaId,
        answerText: riyaAnswer,
        submittedAt: "2026-03-14T09:45:00.000Z",
        updatedAt: "2026-03-14T09:45:00.000Z",
        autoResult: riyaResult,
        review: null
      }
    ]
  };
}

function ensureDirectory() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
}

function normalizeStore(store) {
  if (
    store &&
    store.meta &&
    store.meta.version === 2 &&
    Array.isArray(store.users) &&
    Array.isArray(store.classrooms) &&
    Array.isArray(store.assignments) &&
    Array.isArray(store.submissions)
  ) {
    return { store, changed: false };
  }

  return { store: buildSeedStore(), changed: true };
}

function readStore() {
  ensureDirectory();

  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(buildSeedStore(), null, 2));
  }

  try {
    const rawText = fs.readFileSync(DATA_FILE, "utf8");
    const raw = JSON.parse(rawText);
    const normalized = normalizeStore(raw);
    if (normalized.changed) {
      fs.writeFileSync(DATA_FILE, JSON.stringify(normalized.store, null, 2));
    }
    return normalized.store;
  } catch (error) {
    const rebuilt = buildSeedStore();
    fs.writeFileSync(DATA_FILE, JSON.stringify(rebuilt, null, 2));
    return rebuilt;
  }
}

function writeStore(store) {
  ensureDirectory();
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
}

function getClassroom(store, classroomId) {
  return store.classrooms.find((entry) => entry.id === classroomId) || null;
}

function getAssignment(store, assignmentId) {
  return store.assignments.find((entry) => entry.id === assignmentId) || null;
}

function getUser(store, userId) {
  return store.users.find((entry) => entry.id === userId) || null;
}

function getSubmissionById(store, submissionId) {
  return store.submissions.find((entry) => entry.id === submissionId) || null;
}

function publicUser(user, store) {
  const classroom = getClassroom(store, user.classroomId);
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    classroomId: user.classroomId,
    classroomName: classroom ? classroom.name : null
  };
}

function resultForSubmission(submission) {
  return submission.review ? submission.review.finalResult : submission.autoResult;
}

function submissionState(submission) {
  if (submission.review) {
    return "reviewed";
  }

  if (submission.autoResult.needsReview) {
    return "flagged";
  }

  return "graded";
}

function assignmentAnalysis(assignment) {
  return analyzeExam(assignment.question, assignment.modelAnswer, assignment.rubric);
}

function assignmentSummary(assignment, store) {
  const submissions = store.submissions.filter((entry) => entry.assignmentId === assignment.id);
  const results = submissions.map(resultForSubmission);
  const reviewCount = submissions.filter((entry) => submissionState(entry) === "flagged").length;
  const classroom = getClassroom(store, assignment.classroomId);

  return {
    id: assignment.id,
    title: assignment.title,
    status: assignment.status,
    classroomName: classroom ? classroom.name : "Unassigned classroom",
    deadline: assignment.deadline,
    createdAt: assignment.createdAt,
    totalMarks: assignmentAnalysis(assignment).totalMarks,
    submissionsCount: submissions.length,
    averagePercentage: results.length
      ? Number(average(results.map((entry) => entry.percentage)).toFixed(1))
      : 0,
    flaggedCount: reviewCount
  };
}

function serializeTeacherSubmission(submission, store) {
  const student = getUser(store, submission.studentId);
  const finalResult = resultForSubmission(submission);

  return {
    id: submission.id,
    assignmentId: submission.assignmentId,
    student: publicUser(student, store),
    answerText: submission.answerText,
    submittedAt: submission.submittedAt,
    updatedAt: submission.updatedAt,
    state: submissionState(submission),
    autoResult: submission.autoResult,
    finalResult,
    review: submission.review
  };
}

function serializeStudentSubmission(submission) {
  return {
    id: submission.id,
    answerText: submission.answerText,
    submittedAt: submission.submittedAt,
    updatedAt: submission.updatedAt,
    state: submissionState(submission),
    result: resultForSubmission(submission),
    review: submission.review
      ? {
          reviewedAt: submission.review.reviewedAt,
          notes: submission.review.notes
        }
      : null
  };
}

function teacherDashboard(user, store) {
  const assignments = store.assignments
    .filter((entry) => entry.teacherId === user.id)
    .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt));

  const assignmentIds = new Set(assignments.map((entry) => entry.id));
  const submissions = store.submissions.filter((entry) => assignmentIds.has(entry.assignmentId));
  const recentSubmissions = submissions
    .slice()
    .sort((left, right) => new Date(right.submittedAt) - new Date(left.submittedAt))
    .slice(0, 6)
    .map((entry) => serializeTeacherSubmission(entry, store));

  const classroomOptions = store.classrooms
    .filter((entry) => entry.teacherId === user.id)
    .map((entry) => ({
      id: entry.id,
      name: entry.name,
      subject: entry.subject
    }));

  return {
    stats: {
      assignments: assignments.length,
      submissions: submissions.length,
      flagged: submissions.filter((entry) => submissionState(entry) === "flagged").length,
      averagePercentage: submissions.length
        ? Number(
            average(submissions.map((entry) => resultForSubmission(entry).percentage)).toFixed(1)
          )
        : 0
    },
    classrooms: classroomOptions,
    assignments: assignments.map((entry) => assignmentSummary(entry, store)),
    recentSubmissions
  };
}

function teacherAssignmentDetail(user, assignment, store) {
  if (assignment.teacherId !== user.id) {
    return null;
  }

  const submissions = store.submissions
    .filter((entry) => entry.assignmentId === assignment.id)
    .sort((left, right) => new Date(right.submittedAt) - new Date(left.submittedAt))
    .map((entry) => serializeTeacherSubmission(entry, store));

  const classroom = getClassroom(store, assignment.classroomId);

  return {
    ...assignment,
    classroomName: classroom ? classroom.name : null,
    analysis: assignmentAnalysis(assignment),
    summary: assignmentSummary(assignment, store),
    submissions
  };
}

function reviewQueue(user, store) {
  const assignments = store.assignments.filter((entry) => entry.teacherId === user.id);
  const assignmentIds = new Set(assignments.map((entry) => entry.id));

  return store.submissions
    .filter((entry) => assignmentIds.has(entry.assignmentId) && submissionState(entry) === "flagged")
    .sort((left, right) => new Date(right.submittedAt) - new Date(left.submittedAt))
    .map((entry) => {
      const assignment = getAssignment(store, entry.assignmentId);
      return {
        ...serializeTeacherSubmission(entry, store),
        assignmentTitle: assignment ? assignment.title : "Assignment"
      };
    });
}

function studentDashboard(user, store) {
  const assignments = store.assignments
    .filter((entry) => entry.classroomId === user.classroomId && entry.status === "ACTIVE")
    .sort((left, right) => new Date(left.deadline) - new Date(right.deadline));

  const submissions = store.submissions.filter((entry) => entry.studentId === user.id);

  return {
    stats: {
      assignments: assignments.length,
      submitted: submissions.length,
      pending: Math.max(assignments.length - submissions.length, 0),
      averagePercentage: submissions.length
        ? Number(
            average(submissions.map((entry) => resultForSubmission(entry).percentage)).toFixed(1)
          )
        : 0
    },
    assignments: assignments.map((entry) => {
      const submission = submissions.find((item) => item.assignmentId === entry.id);
      const result = submission ? resultForSubmission(submission) : null;
      return {
        id: entry.id,
        title: entry.title,
        deadline: entry.deadline,
        status: entry.status,
        questionPreview: entry.question,
        submitted: Boolean(submission),
        state: submission ? submissionState(submission) : "not-submitted",
        percentage: result ? result.percentage : null
      };
    })
  };
}

function studentAssignmentDetail(user, assignment, store) {
  if (assignment.classroomId !== user.classroomId) {
    return null;
  }

  const submission = store.submissions.find(
    (entry) => entry.assignmentId === assignment.id && entry.studentId === user.id
  );
  const classroom = getClassroom(store, assignment.classroomId);
  const totalMarks = assignmentAnalysis(assignment).totalMarks;

  return {
    id: assignment.id,
    title: assignment.title,
    question: assignment.question,
    deadline: assignment.deadline,
    classroomName: classroom ? classroom.name : null,
    totalMarks,
    sampleStudentAnswer: assignment.sampleStudentAnswer || "",
    submission: submission ? serializeStudentSubmission(submission) : null
  };
}

function validateAssignmentInput(payload, store, teacherId) {
  const title = String(payload.title || "").trim();
  const classroomId = String(payload.classroomId || "").trim();
  const question = String(payload.question || "").trim();
  const modelAnswer = String(payload.modelAnswer || "").trim();
  const rubric = String(payload.rubric || "").trim();
  const deadline = String(payload.deadline || "").trim();
  const sampleStudentAnswer = String(payload.sampleStudentAnswer || "").trim();

  if (!title || !classroomId || !question || !modelAnswer || !rubric || !deadline) {
    return { valid: false, message: "Title, classroom, question, model answer, rubric, and deadline are required." };
  }

  const classroom = getClassroom(store, classroomId);
  if (!classroom || classroom.teacherId !== teacherId) {
    return { valid: false, message: "Please choose a valid classroom." };
  }

  return {
    valid: true,
    assignment: {
      id: randomUUID(),
      title,
      classroomId,
      teacherId,
      status: "ACTIVE",
      deadline,
      question,
      modelAnswer,
      rubric,
      sampleStudentAnswer,
      createdAt: nowIso(),
      updatedAt: nowIso()
    }
  };
}

function getCurrentUser(request, store) {
  const cookies = parseCookies(request.headers.get("cookie"));
  const token = cookies[SESSION_COOKIE];
  const session = parseSessionToken(token);
  if (!session) {
    return null;
  }

  return getUser(store, session.userId);
}

function json(payload, status = 200, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers
    }
  });
}

function notFound() {
  return json({ error: "Not found" }, 404);
}

function unauthorized() {
  return json({ error: "Authentication required." }, 401);
}

function forbidden() {
  return json({ error: "You do not have permission for this action." }, 403);
}

async function parseBody(request) {
  const text = await request.text();
  if (!text) {
    return {};
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error("Invalid JSON body");
  }
}

export default async function handler(request) {
  try {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const pathParts = pathname.split("/").filter(Boolean);
    const store = readStore();
    const user = getCurrentUser(request, store);

    if (request.method === "GET" && pathname === "/api/health") {
      return json({ status: "ok", timestamp: nowIso() });
    }

    if (request.method === "POST" && pathname === "/api/login") {
      const payload = await parseBody(request);
      const email = String(payload.email || "").trim().toLowerCase();
      const password = String(payload.password || "").trim();
      const matchedUser = store.users.find(
        (entry) => entry.email.toLowerCase() === email && entry.password === password
      );

      if (!matchedUser) {
        return json({ error: "Invalid email or password." }, 401);
      }

      const token = createSessionToken(matchedUser.id);
      return json(
        { user: publicUser(matchedUser, store) },
        200,
        {
          "set-cookie": `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_S}`
        }
      );
    }

    if (request.method === "POST" && pathname === "/api/logout") {
      return json(
        { ok: true },
        200,
        {
          "set-cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
        }
      );
    }

    if (request.method === "GET" && pathname === "/api/session") {
      return json({ user: user ? publicUser(user, store) : null });
    }

    if (request.method === "GET" && pathname === "/api/demo-credentials") {
      return json({
        teacher: {
          email: "teacher@examiner.ai",
          password: "demo123"
        },
        students: [
          {
            email: "aarav@student.ai",
            password: "demo123"
          },
          {
            email: "riya@student.ai",
            password: "demo123"
          }
        ]
      });
    }

    if (request.method === "GET" && pathname === "/api/teacher/dashboard") {
      if (!user) {
        return unauthorized();
      }
      if (user.role !== "teacher") {
        return forbidden();
      }
      return json(teacherDashboard(user, store));
    }

    if (request.method === "GET" && pathname === "/api/teacher/review-queue") {
      if (!user) {
        return unauthorized();
      }
      if (user.role !== "teacher") {
        return forbidden();
      }
      return json({ submissions: reviewQueue(user, store) });
    }

    if (request.method === "POST" && pathname === "/api/teacher/assignments") {
      if (!user) {
        return unauthorized();
      }
      if (user.role !== "teacher") {
        return forbidden();
      }

      const payload = await parseBody(request);
      const validation = validateAssignmentInput(payload, store, user.id);
      if (!validation.valid) {
        return json({ error: validation.message }, 400);
      }

      store.assignments.unshift(validation.assignment);
      writeStore(store);
      return json({ assignment: teacherAssignmentDetail(user, validation.assignment, store) }, 201);
    }

    if (
      request.method === "GET" &&
      pathParts.length === 4 &&
      pathParts[0] === "api" &&
      pathParts[1] === "teacher" &&
      pathParts[2] === "assignments"
    ) {
      if (!user) {
        return unauthorized();
      }
      if (user.role !== "teacher") {
        return forbidden();
      }

      const assignment = getAssignment(store, pathParts[3]);
      if (!assignment) {
        return notFound();
      }

      const detail = teacherAssignmentDetail(user, assignment, store);
      if (!detail) {
        return forbidden();
      }

      return json({ assignment: detail });
    }

    if (
      request.method === "POST" &&
      pathParts.length === 5 &&
      pathParts[0] === "api" &&
      pathParts[1] === "teacher" &&
      pathParts[2] === "submissions" &&
      pathParts[4] === "review"
    ) {
      if (!user) {
        return unauthorized();
      }
      if (user.role !== "teacher") {
        return forbidden();
      }

      const submission = getSubmissionById(store, pathParts[3]);
      if (!submission) {
        return notFound();
      }

      const assignment = getAssignment(store, submission.assignmentId);
      if (!assignment || assignment.teacherId !== user.id) {
        return forbidden();
      }

      const payload = await parseBody(request);
      const finalScore = Number(payload.finalScore);
      const notes = String(payload.notes || "").trim();
      const autoResult = submission.autoResult;

      if (!Number.isFinite(finalScore) || finalScore < 0 || finalScore > autoResult.maxScore) {
        return json({ error: `Final score must be between 0 and ${autoResult.maxScore}.` }, 400);
      }

      const finalResult = {
        ...autoResult,
        score: Number(finalScore.toFixed(2)),
        percentage: autoResult.maxScore
          ? Math.round((finalScore / autoResult.maxScore) * 100)
          : 0,
        needsReview: false,
        reviewReason: "Reviewed and finalized by the teacher."
      };

      submission.review = {
        reviewedBy: user.id,
        reviewedAt: nowIso(),
        notes,
        finalResult
      };
      submission.updatedAt = nowIso();

      writeStore(store);
      return json({ submission: serializeTeacherSubmission(submission, store) });
    }

    if (request.method === "GET" && pathname === "/api/student/dashboard") {
      if (!user) {
        return unauthorized();
      }
      if (user.role !== "student") {
        return forbidden();
      }
      return json(studentDashboard(user, store));
    }

    if (
      request.method === "GET" &&
      pathParts.length === 4 &&
      pathParts[0] === "api" &&
      pathParts[1] === "student" &&
      pathParts[2] === "assignments"
    ) {
      if (!user) {
        return unauthorized();
      }
      if (user.role !== "student") {
        return forbidden();
      }

      const assignment = getAssignment(store, pathParts[3]);
      if (!assignment) {
        return notFound();
      }

      const detail = studentAssignmentDetail(user, assignment, store);
      if (!detail) {
        return forbidden();
      }

      return json({ assignment: detail });
    }

    if (
      request.method === "POST" &&
      pathParts.length === 5 &&
      pathParts[0] === "api" &&
      pathParts[1] === "student" &&
      pathParts[2] === "assignments" &&
      pathParts[4] === "submissions"
    ) {
      if (!user) {
        return unauthorized();
      }
      if (user.role !== "student") {
        return forbidden();
      }

      const assignment = getAssignment(store, pathParts[3]);
      if (!assignment) {
        return notFound();
      }

      if (assignment.classroomId !== user.classroomId) {
        return forbidden();
      }

      const payload = await parseBody(request);
      const answerText = String(payload.answerText || "").trim();
      if (!answerText) {
        return json({ error: "Please enter or upload an answer before submitting." }, 400);
      }

      const enhancedResult = buildEnhancedResult(assignment, answerText);
      let submission = store.submissions.find(
        (entry) => entry.assignmentId === assignment.id && entry.studentId === user.id
      );

      if (!submission) {
        submission = {
          id: randomUUID(),
          assignmentId: assignment.id,
          studentId: user.id,
          answerText,
          submittedAt: nowIso(),
          updatedAt: nowIso(),
          autoResult: enhancedResult,
          review: null
        };
        store.submissions.push(submission);
      } else {
        submission.answerText = answerText;
        submission.updatedAt = nowIso();
        submission.autoResult = enhancedResult;
        submission.review = null;
      }

      writeStore(store);
      return json(
        {
          assignment: studentAssignmentDetail(user, assignment, store),
          dashboard: studentDashboard(user, store)
        },
        201
      );
    }

    return notFound();
  } catch (error) {
    return json({ error: error.message || "Unexpected server error" }, 500);
  }
}
