const state = {
  session: null,
  credentials: null,
  teacherDashboard: null,
  teacherAssignment: null,
  reviewQueue: [],
  studentDashboard: null,
  studentAssignment: null,
  selectedTeacherAssignmentId: null,
  selectedStudentAssignmentId: null,
  selectedReviewId: null,
  messages: {
    auth: { text: "", tone: "muted" },
    teacherCreate: { text: "", tone: "muted" },
    teacherReview: { text: "", tone: "muted" },
    studentSubmit: { text: "", tone: "muted" }
  }
};

const refs = {
  userBar: document.getElementById("user-bar"),
  authView: document.getElementById("auth-view"),
  appView: document.getElementById("app-view")
};

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json"
    },
    ...options
  });

  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || "Request failed.");
  }

  return payload;
}

function setMessage(key, text, tone = "muted") {
  state.messages[key] = { text, tone };
}

function resetMessage(key) {
  state.messages[key] = { text: "", tone: "muted" };
}

function formatDate(isoString) {
  if (!isoString) {
    return "Not available";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(isoString));
}

function formatDeadline(isoString) {
  if (!isoString) {
    return "No deadline";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(isoString));
}

function toLocalDatetimeValue(isoString) {
  const date = isoString ? new Date(isoString) : new Date(Date.now() + 1000 * 60 * 60 * 24 * 7);
  const pad = (value) => String(value).padStart(2, "0");

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function statusMarkup(message) {
  if (!message.text) {
    return `<p class="inline-status">&nbsp;</p>`;
  }

  return `<p class="inline-status tone-${escapeHtml(message.tone)}">${escapeHtml(message.text)}</p>`;
}

function verdictTitle(percentage) {
  if (percentage >= 85) {
    return "Excellent coverage";
  }
  if (percentage >= 65) {
    return "Strong response";
  }
  if (percentage >= 40) {
    return "Developing answer";
  }
  return "Needs intervention";
}

function stateBadge(stateValue) {
  const tone =
    stateValue === "reviewed"
      ? "good"
      : stateValue === "flagged"
        ? "warn"
        : stateValue === "graded"
          ? "good"
          : "neutral";

  return `<span class="pill tone-${tone}">${escapeHtml(stateValue.replace("-", " "))}</span>`;
}

function renderTopbar() {
  if (!state.session) {
    refs.userBar.innerHTML = `<div class="pill tone-neutral">No active session</div>`;
    return;
  }

  refs.userBar.innerHTML = `
    <div class="user-card">
      <div>
        <strong>${escapeHtml(state.session.name)}</strong>
        <p>${escapeHtml(state.session.role)} · ${escapeHtml(state.session.classroomName || "Faculty account")}</p>
      </div>
      <button type="button" class="ghost-button" data-action="logout">Logout</button>
    </div>
  `;
}

function renderAuth() {
  const teacher = state.credentials?.teacher;
  const students = state.credentials?.students || [];

  refs.authView.innerHTML = `
    <section class="auth-hero card">
      <div class="auth-copy">
        <p class="section-tag">What this build supports</p>
        <h2>Teacher admin panel, student portal, automated grading, and human review</h2>
        <p class="muted">
          Teachers upload the question, manual answer, and rubric once. Students submit inside the
          platform. The engine grades instantly, highlights missed concepts, and sends low-confidence
          answers to faculty review.
        </p>
        <div class="chip-row">
          <span class="pill tone-neutral">Assignment management</span>
          <span class="pill tone-neutral">Semantic grading</span>
          <span class="pill tone-neutral">Correction ideas</span>
          <span class="pill tone-neutral">Manual override</span>
        </div>
      </div>

      <div class="auth-panel">
        <form id="login-form" class="stack">
          <label class="field">
            <span>Email</span>
            <input id="login-email" name="email" type="email" placeholder="teacher@examiner.ai" required />
          </label>
          <label class="field">
            <span>Password</span>
            <input id="login-password" name="password" type="password" placeholder="demo123" required />
          </label>
          <button class="primary-button" type="submit">Log in</button>
          ${statusMarkup(state.messages.auth)}
        </form>
      </div>
    </section>

    <section class="credentials-grid">
      <article class="card credential-card">
        <p class="section-tag">Teacher demo</p>
        <h3>Faculty admin</h3>
        <p class="muted">${escapeHtml(teacher?.email || "teacher@examiner.ai")}</p>
        <p class="muted">Password: ${escapeHtml(teacher?.password || "demo123")}</p>
        <button
          type="button"
          class="ghost-button"
          data-action="fill-login"
          data-email="${escapeHtml(teacher?.email || "teacher@examiner.ai")}"
          data-password="${escapeHtml(teacher?.password || "demo123")}"
        >
          Use teacher login
        </button>
      </article>

      ${students
        .map(
          (student, index) => `
            <article class="card credential-card">
              <p class="section-tag">Student demo ${index + 1}</p>
              <h3>${escapeHtml(index === 0 ? "Aarav" : "Riya")}</h3>
              <p class="muted">${escapeHtml(student.email)}</p>
              <p class="muted">Password: ${escapeHtml(student.password)}</p>
              <button
                type="button"
                class="ghost-button"
                data-action="fill-login"
                data-email="${escapeHtml(student.email)}"
                data-password="${escapeHtml(student.password)}"
              >
                Use student login
              </button>
            </article>
          `
        )
        .join("")}
    </section>
  `;
}

function teacherReviewTarget() {
  if (!state.selectedReviewId) {
    return null;
  }

  const fromDetail = state.teacherAssignment?.submissions?.find(
    (submission) => submission.id === state.selectedReviewId
  );
  if (fromDetail) {
    return fromDetail;
  }

  return state.reviewQueue.find((submission) => submission.id === state.selectedReviewId) || null;
}

function renderTeacherView() {
  const dashboard = state.teacherDashboard;
  const assignment = state.teacherAssignment;
  const reviewTarget = teacherReviewTarget();
  const classroomOptions = dashboard.classrooms
    .map(
      (classroom) =>
        `<option value="${escapeHtml(classroom.id)}">${escapeHtml(classroom.name)} · ${escapeHtml(
          classroom.subject
        )}</option>`
    )
    .join("");

  refs.appView.innerHTML = `
    <section class="hero-panel card">
      <div>
        <p class="section-tag">Teacher admin panel</p>
        <h2>Grade faster, review smarter</h2>
        <p class="muted">
          Upload your official answer key once, monitor live submissions, and only step in when the
          engine flags uncertainty.
        </p>
      </div>
      <div class="stat-grid">
        <article class="stat-card">
          <span>Assignments</span>
          <strong>${escapeHtml(String(dashboard.stats.assignments))}</strong>
        </article>
        <article class="stat-card">
          <span>Submissions</span>
          <strong>${escapeHtml(String(dashboard.stats.submissions))}</strong>
        </article>
        <article class="stat-card">
          <span>Flagged review</span>
          <strong>${escapeHtml(String(dashboard.stats.flagged))}</strong>
        </article>
        <article class="stat-card">
          <span>Average score</span>
          <strong>${escapeHtml(String(dashboard.stats.averagePercentage))}%</strong>
        </article>
      </div>
    </section>

    <section class="content-grid">
      <article class="card form-card">
        <div class="section-head">
          <div>
            <p class="section-tag">New assignment</p>
            <h3>Upload question and manual answer</h3>
          </div>
          <span class="pill tone-neutral">Students receive instant grading after submission</span>
        </div>
        <form id="teacher-create-form" class="stack">
          <label class="field">
            <span>Assignment title</span>
            <input name="title" type="text" placeholder="e.g. Respiration 10-mark answer" required />
          </label>
          <label class="field">
            <span>Classroom</span>
            <select name="classroomId" required>
              <option value="">Choose classroom</option>
              ${classroomOptions}
            </select>
          </label>
          <label class="field">
            <span>Deadline</span>
            <input name="deadline" type="datetime-local" value="${escapeHtml(
              toLocalDatetimeValue()
            )}" required />
          </label>
          <label class="field">
            <span>Question</span>
            <textarea name="question" rows="4" placeholder="Paste the exam or assignment question" required></textarea>
          </label>
          <label class="field">
            <span>Manual / reference answer</span>
            <textarea id="teacher-model-answer" name="modelAnswer" rows="6" placeholder="Paste the official answer key" required></textarea>
          </label>
          <div class="utility-row">
            <button type="button" class="ghost-button" data-action="open-upload" data-target="teacher-model-file">Upload answer text file</button>
            <input id="teacher-model-file" class="hidden-file" type="file" accept=".txt" data-upload-target="teacher-model-answer" />
          </div>
          <label class="field">
            <span>Rubric</span>
            <textarea id="teacher-rubric" name="rubric" rows="5" placeholder="Definition = 2&#10;Process = 3&#10;Example = 1" required></textarea>
          </label>
          <div class="utility-row">
            <button type="button" class="ghost-button" data-action="open-upload" data-target="teacher-rubric-file">Upload rubric text file</button>
            <input id="teacher-rubric-file" class="hidden-file" type="file" accept=".txt" data-upload-target="teacher-rubric" />
          </div>
          <label class="field">
            <span>Sample student answer for demos</span>
            <textarea name="sampleStudentAnswer" rows="4" placeholder="Optional sample answer that students can load in demos"></textarea>
          </label>
          <button class="primary-button" type="submit">Create assignment</button>
          ${statusMarkup(state.messages.teacherCreate)}
        </form>
      </article>

      <article class="card list-card">
        <div class="section-head">
          <div>
            <p class="section-tag">Assignments</p>
            <h3>Active grading workspace</h3>
          </div>
        </div>
        <div class="list-stack">
          ${dashboard.assignments
            .map(
              (item) => `
                <button
                  type="button"
                  class="list-item ${state.selectedTeacherAssignmentId === item.id ? "active" : ""}"
                  data-action="select-teacher-assignment"
                  data-id="${escapeHtml(item.id)}"
                >
                  <div>
                    <strong>${escapeHtml(item.title)}</strong>
                    <p>${escapeHtml(item.classroomName)} · due ${escapeHtml(formatDeadline(item.deadline))}</p>
                  </div>
                  <div class="meta-group">
                    <span>${escapeHtml(String(item.submissionsCount))} submissions</span>
                    <span>${escapeHtml(String(item.averagePercentage))}% avg</span>
                    <span>${escapeHtml(String(item.flaggedCount))} flagged</span>
                  </div>
                </button>
              `
            )
            .join("")}
        </div>
      </article>
    </section>
  `;

  refs.appView.innerHTML += `
    <section class="content-grid">
      <article class="card detail-card">
        ${
          assignment
            ? `
              <div class="section-head">
                <div>
                  <p class="section-tag">Assignment detail</p>
                  <h3>${escapeHtml(assignment.title)}</h3>
                </div>
                <div class="chip-row">
                  <span class="pill tone-neutral">${escapeHtml(assignment.classroomName || "")}</span>
                  <span class="pill tone-neutral">${escapeHtml(String(assignment.summary.totalMarks))} marks</span>
                  <span class="pill tone-neutral">Due ${escapeHtml(formatDeadline(assignment.deadline))}</span>
                </div>
              </div>

              <div class="detail-block">
                <h4>Question</h4>
                <p>${escapeHtml(assignment.question)}</p>
              </div>

              <div class="detail-block">
                <h4>Reference answer</h4>
                <p>${escapeHtml(assignment.modelAnswer)}</p>
              </div>

              <div class="detail-block">
                <h4>Rubric</h4>
                <pre class="preformatted">${escapeHtml(assignment.rubric)}</pre>
              </div>

              <div class="detail-block">
                <h4>Atomic claims</h4>
                <div class="claims-grid">
                  ${assignment.analysis.claims
                    .map(
                      (claim) => `
                        <article class="mini-card">
                          <strong>${escapeHtml(claim.text)}</strong>
                          <p>${escapeHtml(claim.rubricLabel)} · ${escapeHtml(String(claim.weight))} marks</p>
                        </article>
                      `
                    )
                    .join("")}
                </div>
              </div>

              <div class="detail-block">
                <div class="section-head">
                  <h4>Student submissions</h4>
                  <span class="pill tone-neutral">${escapeHtml(String(assignment.submissions.length))} total</span>
                </div>
                <div class="submission-grid">
                  ${
                    assignment.submissions.length
                      ? assignment.submissions
                          .map(
                            (submission) => `
                              <article class="submission-card">
                                <header>
                                  <div>
                                    <strong>${escapeHtml(submission.student.name)}</strong>
                                    <p>${escapeHtml(formatDate(submission.submittedAt))}</p>
                                  </div>
                                  <div class="meta-group">
                                    ${stateBadge(submission.state)}
                                    <span class="pill tone-neutral">${escapeHtml(
                                      `${submission.finalResult.score} / ${submission.finalResult.maxScore}`
                                    )}</span>
                                  </div>
                                </header>
                                <p>${escapeHtml(submission.answerText)}</p>
                                <div class="chip-row">
                                  <span class="pill tone-neutral">${escapeHtml(
                                    verdictTitle(submission.finalResult.percentage)
                                  )}</span>
                                  <span class="pill tone-neutral">Confidence ${escapeHtml(
                                    String(submission.autoResult.confidenceAverage)
                                  )}</span>
                                </div>
                                <div class="utility-row">
                                  <button
                                    type="button"
                                    class="ghost-button"
                                    data-action="select-review"
                                    data-id="${escapeHtml(submission.id)}"
                                  >
                                    ${submission.review ? "View review" : "Review submission"}
                                  </button>
                                </div>
                              </article>
                            `
                          )
                          .join("")
                      : `<div class="empty-state">No student submissions yet for this assignment.</div>`
                  }
                </div>
              </div>
            `
            : `
              <div class="empty-state">Select an assignment to inspect the answer key, claim extraction, and submissions.</div>
            `
        }
      </article>

      <article class="card review-card">
        <div class="section-head">
          <div>
            <p class="section-tag">Review queue</p>
            <h3>Human oversight</h3>
          </div>
          <span class="pill tone-neutral">${escapeHtml(String(state.reviewQueue.length))} flagged answers</span>
        </div>

        <div class="list-stack">
          ${
            state.reviewQueue.length
              ? state.reviewQueue
                  .map(
                    (submission) => `
                      <button
                        type="button"
                        class="list-item ${state.selectedReviewId === submission.id ? "active" : ""}"
                        data-action="select-review"
                        data-id="${escapeHtml(submission.id)}"
                      >
                        <div>
                          <strong>${escapeHtml(submission.student.name)}</strong>
                          <p>${escapeHtml(submission.assignmentTitle)} · ${escapeHtml(
                            submission.autoResult.reviewReason
                          )}</p>
                        </div>
                        <div class="meta-group">
                          <span>${escapeHtml(String(submission.autoResult.percentage))}%</span>
                          <span>Confidence ${escapeHtml(String(submission.autoResult.confidenceAverage))}</span>
                        </div>
                      </button>
                    `
                  )
                  .join("")
              : `<div class="empty-state">No answers are currently waiting for teacher review.</div>`
          }
        </div>

        ${
          reviewTarget
            ? `
              <div class="review-editor">
                <div class="section-head">
                  <div>
                    <p class="section-tag">Manual review</p>
                    <h3>${escapeHtml(reviewTarget.student.name)}</h3>
                  </div>
                  ${stateBadge(reviewTarget.state)}
                </div>
                <p class="muted">${escapeHtml(reviewTarget.autoResult.reviewReason)}</p>
                <p>${escapeHtml(reviewTarget.answerText)}</p>

                <div class="chip-row">
                  <span class="pill tone-neutral">Auto score ${escapeHtml(
                    `${reviewTarget.autoResult.score} / ${reviewTarget.autoResult.maxScore}`
                  )}</span>
                  <span class="pill tone-neutral">Confidence ${escapeHtml(
                    String(reviewTarget.autoResult.confidenceAverage)
                  )}</span>
                </div>

                <form id="teacher-review-form" class="stack">
                  <label class="field">
                    <span>Final score</span>
                    <input
                      name="finalScore"
                      type="number"
                      min="0"
                      max="${escapeHtml(String(reviewTarget.autoResult.maxScore))}"
                      step="0.5"
                      value="${escapeHtml(String(reviewTarget.finalResult.score))}"
                      required
                    />
                  </label>
                  <label class="field">
                    <span>Teacher notes</span>
                    <textarea name="notes" rows="4" placeholder="Explain corrections or why you changed the mark">${escapeHtml(
                      reviewTarget.review?.notes || ""
                    )}</textarea>
                  </label>
                  <button class="primary-button" type="submit">Save teacher review</button>
                  ${statusMarkup(state.messages.teacherReview)}
                </form>
              </div>
            `
            : ""
        }
      </article>
    </section>
  `;
}

function renderStudentView() {
  const dashboard = state.studentDashboard;
  const assignment = state.studentAssignment;
  const submission = assignment?.submission;
  const result = submission?.result;

  refs.appView.innerHTML = `
    <section class="hero-panel card">
      <div>
        <p class="section-tag">Student portal</p>
        <h2>Submit once, get marks and corrections instantly</h2>
        <p class="muted">
          Students can type or upload their answers, receive feedback immediately, and see if the
          faculty later updated the grade.
        </p>
      </div>
      <div class="stat-grid">
        <article class="stat-card">
          <span>Assignments</span>
          <strong>${escapeHtml(String(dashboard.stats.assignments))}</strong>
        </article>
        <article class="stat-card">
          <span>Submitted</span>
          <strong>${escapeHtml(String(dashboard.stats.submitted))}</strong>
        </article>
        <article class="stat-card">
          <span>Pending</span>
          <strong>${escapeHtml(String(dashboard.stats.pending))}</strong>
        </article>
        <article class="stat-card">
          <span>Average score</span>
          <strong>${escapeHtml(String(dashboard.stats.averagePercentage))}%</strong>
        </article>
      </div>
    </section>
  `;

  refs.appView.innerHTML += `
    <section class="content-grid student-layout">
      <article class="card list-card">
        <div class="section-head">
          <div>
            <p class="section-tag">My assignments</p>
            <h3>Open work</h3>
          </div>
        </div>
        <div class="list-stack">
          ${dashboard.assignments
            .map(
              (item) => `
                <button
                  type="button"
                  class="list-item ${state.selectedStudentAssignmentId === item.id ? "active" : ""}"
                  data-action="select-student-assignment"
                  data-id="${escapeHtml(item.id)}"
                >
                  <div>
                    <strong>${escapeHtml(item.title)}</strong>
                    <p>${escapeHtml(item.questionPreview)}</p>
                  </div>
                  <div class="meta-group">
                    ${stateBadge(item.state)}
                    <span>${escapeHtml(formatDeadline(item.deadline))}</span>
                  </div>
                </button>
              `
            )
            .join("")}
        </div>
      </article>

      <article class="card detail-card">
        ${
          assignment
            ? `
              <div class="section-head">
                <div>
                  <p class="section-tag">Assignment detail</p>
                  <h3>${escapeHtml(assignment.title)}</h3>
                </div>
                <div class="chip-row">
                  <span class="pill tone-neutral">${escapeHtml(assignment.classroomName || "")}</span>
                  <span class="pill tone-neutral">${escapeHtml(String(assignment.totalMarks))} marks</span>
                  <span class="pill tone-neutral">Due ${escapeHtml(formatDeadline(assignment.deadline))}</span>
                </div>
              </div>

              <div class="detail-block">
                <h4>Question</h4>
                <p>${escapeHtml(assignment.question)}</p>
              </div>

              <div class="detail-block">
                <h4>Submit your answer</h4>
                <form id="student-submission-form" class="stack">
                  <label class="field">
                    <span>Answer text</span>
                    <textarea id="student-answer-text" name="answerText" rows="8" placeholder="Type your descriptive answer here" required>${escapeHtml(
                      submission?.answerText || ""
                    )}</textarea>
                  </label>
                  <div class="utility-row">
                    <button type="button" class="ghost-button" data-action="open-upload" data-target="student-answer-file">Upload answer text file</button>
                    <input id="student-answer-file" class="hidden-file" type="file" accept=".txt" data-upload-target="student-answer-text" />
                    ${
                      assignment.sampleStudentAnswer
                        ? `<button type="button" class="ghost-button" data-action="load-sample-answer">Load sample answer</button>`
                        : ""
                    }
                  </div>
                  <button class="primary-button" type="submit">${submission ? "Resubmit answer" : "Submit answer"}</button>
                  ${statusMarkup(state.messages.studentSubmit)}
                </form>
              </div>

              ${
                result
                  ? `
                    <div class="detail-block">
                      <div class="section-head">
                        <div>
                          <p class="section-tag">Result</p>
                          <h4>${escapeHtml(verdictTitle(result.percentage))}</h4>
                        </div>
                        ${stateBadge(submission.state)}
                      </div>

                      <div class="result-summary">
                        <article class="score-panel highlight">
                          <span>Score</span>
                          <strong>${escapeHtml(`${result.score} / ${result.maxScore}`)}</strong>
                          <p>${escapeHtml(String(result.percentage))}%</p>
                        </article>
                        <article class="score-panel">
                          <span>Relevance</span>
                          <strong>${escapeHtml(result.relevance.label)}</strong>
                          <p>Confidence ${escapeHtml(String(result.confidenceAverage))}</p>
                        </article>
                        <article class="score-panel">
                          <span>Summary</span>
                          <strong>${escapeHtml(verdictTitle(result.percentage))}</strong>
                          <p>${escapeHtml(result.feedback.overallComment)}</p>
                        </article>
                      </div>

                      <div class="feedback-grid">
                        <article class="mini-card">
                          <h4>Strengths</h4>
                          <ul class="plain-list">
                            ${(result.feedback.strengths.length
                              ? result.feedback.strengths
                              : ["No major strengths detected yet."])
                              .map((item) => `<li>${escapeHtml(item)}</li>`)
                              .join("")}
                          </ul>
                        </article>
                        <article class="mini-card">
                          <h4>Correction ideas</h4>
                          <ul class="plain-list">
                            ${result.correctionIdeas
                              .map((item) => `<li>${escapeHtml(item)}</li>`)
                              .join("")}
                          </ul>
                        </article>
                      </div>

                      ${
                        submission.review?.notes
                          ? `
                            <div class="detail-block review-note">
                              <h4>Teacher note</h4>
                              <p>${escapeHtml(submission.review.notes)}</p>
                              <p class="muted">Reviewed on ${escapeHtml(formatDate(submission.review.reviewedAt))}</p>
                            </div>
                          `
                          : ""
                      }
                    </div>
                  `
                  : ""
              }
            `
            : `
              <div class="empty-state">Choose an assignment from the left to submit your answer.</div>
            `
        }
      </article>
    </section>
  `;
}

function render() {
  renderTopbar();

  if (!state.session) {
    refs.authView.classList.remove("hidden");
    refs.appView.classList.add("hidden");
    renderAuth();
    return;
  }

  refs.authView.classList.add("hidden");
  refs.appView.classList.remove("hidden");

  if (state.session.role === "teacher") {
    renderTeacherView();
    return;
  }

  renderStudentView();
}

async function loadTeacherData() {
  const [dashboardPayload, reviewPayload] = await Promise.all([
    fetchJson("/api/teacher/dashboard"),
    fetchJson("/api/teacher/review-queue")
  ]);

  state.teacherDashboard = dashboardPayload;
  state.reviewQueue = reviewPayload.submissions;

  const selectedId =
    state.selectedTeacherAssignmentId ||
    dashboardPayload.assignments[0]?.id ||
    null;

  state.selectedTeacherAssignmentId = selectedId;
  state.selectedReviewId = state.selectedReviewId || state.reviewQueue[0]?.id || null;

  if (selectedId) {
    const detailPayload = await fetchJson(`/api/teacher/assignments/${selectedId}`);
    state.teacherAssignment = detailPayload.assignment;
  } else {
    state.teacherAssignment = null;
  }
}

async function loadStudentData() {
  const dashboardPayload = await fetchJson("/api/student/dashboard");
  state.studentDashboard = dashboardPayload;

  const selectedId =
    state.selectedStudentAssignmentId ||
    dashboardPayload.assignments[0]?.id ||
    null;

  state.selectedStudentAssignmentId = selectedId;

  if (selectedId) {
    const detailPayload = await fetchJson(`/api/student/assignments/${selectedId}`);
    state.studentAssignment = detailPayload.assignment;
  } else {
    state.studentAssignment = null;
  }
}

async function hydrateSession() {
  state.credentials = await fetchJson("/api/demo-credentials");
  const sessionPayload = await fetchJson("/api/session");
  state.session = sessionPayload.user;

  if (!state.session) {
    render();
    return;
  }

  if (state.session.role === "teacher") {
    await loadTeacherData();
  } else {
    await loadStudentData();
  }

  render();
}

document.addEventListener("submit", async (event) => {
  const form = event.target;

  if (form.id === "login-form") {
    event.preventDefault();
    resetMessage("auth");

    const payload = Object.fromEntries(new FormData(form).entries());

    try {
      const response = await fetchJson("/api/login", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      state.session = response.user;
      resetMessage("auth");

      if (state.session.role === "teacher") {
        await loadTeacherData();
      } else {
        await loadStudentData();
      }

      render();
    } catch (error) {
      setMessage("auth", error.message, "error");
      render();
    }

    return;
  }

  if (form.id === "teacher-create-form") {
    event.preventDefault();
    resetMessage("teacherCreate");

    const payload = Object.fromEntries(new FormData(form).entries());
    payload.deadline = new Date(payload.deadline).toISOString();

    try {
      const response = await fetchJson("/api/teacher/assignments", {
        method: "POST",
        body: JSON.stringify(payload)
      });

      state.selectedTeacherAssignmentId = response.assignment.id;
      setMessage("teacherCreate", "Assignment created successfully.", "success");
      await loadTeacherData();
      render();
    } catch (error) {
      setMessage("teacherCreate", error.message, "error");
      render();
    }

    return;
  }

  if (form.id === "teacher-review-form") {
    event.preventDefault();
    resetMessage("teacherReview");

    const payload = Object.fromEntries(new FormData(form).entries());

    try {
      await fetchJson(`/api/teacher/submissions/${state.selectedReviewId}/review`, {
        method: "POST",
        body: JSON.stringify(payload)
      });

      setMessage("teacherReview", "Teacher review saved.", "success");
      await loadTeacherData();
      render();
    } catch (error) {
      setMessage("teacherReview", error.message, "error");
      render();
    }

    return;
  }

  if (form.id === "student-submission-form") {
    event.preventDefault();
    resetMessage("studentSubmit");

    const payload = Object.fromEntries(new FormData(form).entries());

    try {
      const response = await fetchJson(
        `/api/student/assignments/${state.selectedStudentAssignmentId}/submissions`,
        {
          method: "POST",
          body: JSON.stringify(payload)
        }
      );

      state.studentDashboard = response.dashboard;
      state.studentAssignment = response.assignment;
      setMessage("studentSubmit", "Answer submitted and graded.", "success");
      render();
    } catch (error) {
      setMessage("studentSubmit", error.message, "error");
      render();
    }
  }
});

document.addEventListener("click", async (event) => {
  const trigger = event.target.closest("[data-action]");
  if (!trigger) {
    return;
  }

  const action = trigger.dataset.action;

  if (action === "fill-login") {
    const emailInput = document.getElementById("login-email");
    const passwordInput = document.getElementById("login-password");
    if (emailInput && passwordInput) {
      emailInput.value = trigger.dataset.email || "";
      passwordInput.value = trigger.dataset.password || "";
    }
    return;
  }

  if (action === "logout") {
    await fetchJson("/api/logout", { method: "POST" });
    state.session = null;
    state.teacherDashboard = null;
    state.teacherAssignment = null;
    state.reviewQueue = [];
    state.studentDashboard = null;
    state.studentAssignment = null;
    state.selectedTeacherAssignmentId = null;
    state.selectedStudentAssignmentId = null;
    state.selectedReviewId = null;
    render();
    return;
  }

  if (action === "select-teacher-assignment") {
    state.selectedTeacherAssignmentId = trigger.dataset.id;
    await loadTeacherData();
    render();
    return;
  }

  if (action === "select-review") {
    state.selectedReviewId = trigger.dataset.id;
    render();
    return;
  }

  if (action === "select-student-assignment") {
    state.selectedStudentAssignmentId = trigger.dataset.id;
    await loadStudentData();
    render();
    return;
  }

  if (action === "open-upload") {
    const input = document.getElementById(trigger.dataset.target);
    if (input) {
      input.click();
    }
    return;
  }

  if (action === "load-sample-answer") {
    const textarea = document.getElementById("student-answer-text");
    if (textarea && state.studentAssignment?.sampleStudentAnswer) {
      textarea.value = state.studentAssignment.sampleStudentAnswer;
    }
  }
});

document.addEventListener("change", async (event) => {
  const input = event.target;
  if (!input.matches("[data-upload-target]")) {
    return;
  }

  const file = input.files?.[0];
  const target = document.getElementById(input.dataset.uploadTarget);
  if (!file || !target) {
    return;
  }

  target.value = await file.text();
  input.value = "";
});

hydrateSession().catch((error) => {
  setMessage("auth", error.message, "error");
  render();
});
