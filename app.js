const DATA_URL = "data/curriculum.json";
const LOCAL_KEY = "russian-learning-curriculum-v1";
const CONNECTION_KEY = "russian-learning-github-connection";
const MONTHS = [0, 1, 2, 3, 4, 5, 6];

const state = {
  data: null,
  original: null,
  monthIndex: 0,
  dirtyLessons: new Set(),
  connection: null,
  saveTimer: null,
};

const $ = (selector, root = document) => root.querySelector(selector);
const formatDate = value => new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(new Date(`${value}T12:00:00`));
const dateKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

async function loadCurriculum() {
  const response = await fetch(DATA_URL, { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load the lesson calendar.");
  state.original = await response.json();
  const local = localStorage.getItem(LOCAL_KEY);
  state.data = local ? mergeCurricula(state.original, JSON.parse(local)) : structuredClone(state.original);
  const savedConnection = sessionStorage.getItem(CONNECTION_KEY);
  if (savedConnection) state.connection = JSON.parse(savedConnection);
  $("#connectButton").textContent = state.connection ? "GitHub connected" : "Connect GitHub";
  renderMonth();
  setSyncState("saved");
}

function mergeCurricula(base, incoming) {
  const merged = structuredClone(base);
  const incomingById = new Map(incoming.weeks.flatMap(week => week.lessons).map(lesson => [lesson.id, lesson]));
  merged.weeks.forEach(week => week.lessons = week.lessons.map(lesson => ({ ...lesson, ...(incomingById.get(lesson.id) || {}) })));
  return merged;
}

function allLessons(data = state.data) {
  return data.weeks.flatMap(week => week.lessons.map(lesson => ({ ...lesson, term: week.term, weekNumber: week.number })));
}

function findLesson(id, data = state.data) {
  for (const week of data.weeks) {
    const lesson = week.lessons.find(item => item.id === id);
    if (lesson) return lesson;
  }
  return null;
}

function renderMonth() {
  const month = MONTHS[state.monthIndex];
  const monthDate = new Date(2027, month, 1);
  $("#monthTitle").textContent = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(monthDate);
  $("#termLabel").textContent = month < 4 ? "Spring term" : month === 4 ? "Finals pause + summer start" : "Summer term";
  $("#previousMonth").disabled = state.monthIndex === 0;
  $("#nextMonth").disabled = state.monthIndex === MONTHS.length - 1;

  const firstDay = new Date(2027, month, 1);
  const mondayOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(2027, month, 1 - mondayOffset);
  const lastDay = new Date(2027, month + 1, 0);
  const sundayOffset = (7 - lastDay.getDay()) % 7;
  const gridEnd = new Date(2027, month + 1, sundayOffset);
  const lessonsByDate = new Map();
  allLessons().forEach(lesson => {
    if (!lessonsByDate.has(lesson.date)) lessonsByDate.set(lesson.date, []);
    lessonsByDate.get(lesson.date).push(lesson);
  });

  const grid = $("#monthGrid");
  grid.replaceChildren();
  for (let cursor = new Date(gridStart); cursor <= gridEnd; cursor.setDate(cursor.getDate() + 1)) {
    const cellDate = new Date(cursor);
    const key = dateKey(cellDate);
    const cell = document.createElement("div");
    cell.className = "calendar-day";
    if (cellDate.getMonth() !== month) cell.classList.add("is-outside");
    if (key >= "2027-04-26" && key <= "2027-05-11") cell.classList.add("is-finals");
    const dayNumber = document.createElement("span");
    dayNumber.className = "day-number";
    dayNumber.textContent = cellDate.getDate();
    cell.append(dayNumber);

    if (cell.classList.contains("is-finals") && cellDate.getMonth() === month) {
      const pause = document.createElement("span");
      pause.className = "finals-label";
      pause.textContent = "finals pause";
      cell.append(pause);
    }

    (lessonsByDate.get(key) || []).forEach(lesson => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `lesson-chip${lesson.status === "complete" ? " is-complete" : ""}`;
      button.dataset.term = lesson.term;
      button.textContent = lesson.title;
      button.title = lesson.title;
      button.addEventListener("click", () => openLesson(lesson.id));
      cell.append(button);
    });
    grid.append(cell);
  }
}

function openLesson(id) {
  const lesson = findLesson(id);
  if (!lesson) return;
  $("#lessonId").value = lesson.id;
  $("#lessonDate").textContent = formatDate(lesson.date);
  $("#lessonDialogTitle").textContent = lesson.title;
  $("#lessonTitle").value = lesson.title;
  $("#lessonFocus").value = lesson.focus || "";
  $("#lessonStatus").value = lesson.status || "planned";
  $("#lessonExplanation").value = lesson.explanation || "";
  $("#lessonActivity").value = lesson.activity || "";
  $("#lessonNotes").value = lesson.notes || "";
  $("#lessonDialog").showModal();
}

function saveLessonFromDialog() {
  const id = $("#lessonId").value;
  const lesson = findLesson(id);
  if (!lesson) return;
  ["title", "focus", "status", "explanation", "activity", "notes"].forEach(field => {
    const control = $(`[name="${field}"]`, $("#lessonForm"));
    lesson[field] = control.value;
  });
  state.dirtyLessons.add(id);
  localStorage.setItem(LOCAL_KEY, JSON.stringify(state.data));
  renderMonth();
  scheduleGitHubSave();
}

function scheduleGitHubSave() {
  clearTimeout(state.saveTimer);
  if (!state.connection) {
    setSyncState("saved");
    return;
  }
  setSyncState("waiting");
  state.saveTimer = setTimeout(saveToGitHub, 2200);
}

async function saveToGitHub() {
  if (!state.connection || !state.dirtyLessons.size) return;
  setSyncState("saving");
  const dirtyIds = new Set(state.dirtyLessons);
  try {
    const file = await getGitHubFile(state.connection);
    const remote = JSON.parse(decodeBase64(file.content));
    dirtyIds.forEach(id => {
      const localLesson = findLesson(id);
      const remoteLesson = findLesson(id, remote);
      if (localLesson && remoteLesson) Object.assign(remoteLesson, localLesson);
    });
    remote.updated = new Date().toISOString();
    await putGitHubFile(state.connection, remote, file.sha, dirtyIds.size);
    dirtyIds.forEach(id => state.dirtyLessons.delete(id));
    state.data = mergeCurricula(remote, state.data);
    localStorage.setItem(LOCAL_KEY, JSON.stringify(state.data));
    setSyncState("synced");
  } catch (error) {
    console.error(error);
    setSyncState("error", error.message);
  }
}

async function getGitHubFile(connection) {
  const { owner, repo, branch, path, token } = connection;
  const apiPath = path.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${apiPath}?ref=${encodeURIComponent(branch)}`, { headers: githubHeaders(token) });
  if (!response.ok) throw new Error(await githubError(response));
  return response.json();
}

async function putGitHubFile(connection, curriculum, sha, count) {
  const { owner, repo, branch, path, token } = connection;
  const apiPath = path.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${apiPath}`, {
    method: "PUT",
    headers: githubHeaders(token),
    body: JSON.stringify({ message: `Update ${count} Russian lesson${count === 1 ? "" : "s"} from calendar`, branch, sha, content: encodeBase64(`${JSON.stringify(curriculum, null, 2)}\n`) }),
  });
  if (!response.ok) throw new Error(await githubError(response));
  return response.json();
}

function githubHeaders(token) {
  return { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json" };
}

async function githubError(response) {
  const body = await response.json().catch(() => ({}));
  return body.message ? `GitHub: ${body.message}` : `GitHub request failed (${response.status}).`;
}

function encodeBase64(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach(byte => binary += String.fromCharCode(byte));
  return btoa(binary);
}

function decodeBase64(value) {
  const binary = atob(value.replace(/\n/g, ""));
  return new TextDecoder().decode(Uint8Array.from(binary, character => character.charCodeAt(0)));
}

function setSyncState(kind, detail = "") {
  const indicator = $("#syncIndicator");
  indicator.className = "sync-dot";
  const messages = {
    saved: ["Saved here", state.connection ? "GitHub is connected." : "Connect GitHub to share edits."],
    waiting: ["Saved here", "Waiting to sync with GitHub…"],
    saving: ["Saving to GitHub", "Merging the latest changes…"],
    synced: ["Saved to GitHub", "The shared calendar is up to date."],
    error: ["Saved here", detail || "GitHub needs attention."],
  };
  if (kind === "waiting" || kind === "saving") indicator.classList.add("is-busy");
  if (kind === "error") indicator.classList.add("is-error");
  [$("#syncTitle").textContent, $("#syncMessage").textContent] = messages[kind];
}

$("#previousMonth").addEventListener("click", () => { if (state.monthIndex > 0) { state.monthIndex -= 1; renderMonth(); } });
$("#nextMonth").addEventListener("click", () => { if (state.monthIndex < MONTHS.length - 1) { state.monthIndex += 1; renderMonth(); } });
$("#lessonForm").addEventListener("submit", event => {
  if (event.submitter?.value !== "default") return;
  event.preventDefault();
  saveLessonFromDialog();
  $("#lessonDialog").close();
});
$("#connectButton").addEventListener("click", () => $("#githubDialog").showModal());
$("#githubForm").addEventListener("submit", async event => {
  if (event.submitter?.value !== "default") return;
  event.preventDefault();
  const button = $("#saveConnectionButton");
  const help = $("#githubHelp");
  const connection = Object.fromEntries(new FormData(event.currentTarget).entries());
  button.disabled = true;
  button.textContent = "Testing…";
  help.className = "form-help";
  help.textContent = "Checking repository access…";
  try {
    await getGitHubFile(connection);
    state.connection = connection;
    sessionStorage.setItem(CONNECTION_KEY, JSON.stringify(connection));
    help.classList.add("success");
    help.textContent = "Connected. New edits will sync to GitHub.";
    $("#connectButton").textContent = "GitHub connected";
    setSyncState("saved");
    setTimeout(() => $("#githubDialog").close(), 650);
  } catch (error) {
    help.classList.add("error");
    help.textContent = error.message;
  } finally {
    button.disabled = false;
    button.textContent = "Test & connect";
  }
});

loadCurriculum().catch(error => {
  console.error(error);
  $("#monthGrid").innerHTML = `<p class="load-error">${error.message}</p>`;
});
