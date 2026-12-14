const DATA_URL = "data/curriculum.json";
const LOCAL_KEY = "russian-learning-curriculum-v1";
const CONNECTION_KEY = "russian-learning-github-connection";

const state = {
  data: null,
  original: null,
  dirtyLessons: new Set(),
  connection: null,
  saveTimer: null,
  activeWeek: null,
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const formatDate = value => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(new Date(`${value}T12:00:00`));
const formatLongDate = value => new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" }).format(new Date(`${value}T12:00:00`));

async function loadCurriculum() {
  const response = await fetch(DATA_URL, { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load curriculum data.");
  state.original = await response.json();
  const local = localStorage.getItem(LOCAL_KEY);
  state.data = local ? mergeCurricula(state.original, JSON.parse(local)) : structuredClone(state.original);
  const savedConnection = sessionStorage.getItem(CONNECTION_KEY);
  if (savedConnection) state.connection = JSON.parse(savedConnection);
  render();
  setSyncState("saved");
}

function mergeCurricula(base, incoming) {
  const merged = structuredClone(base);
  const incomingById = new Map(incoming.weeks.flatMap(week => week.lessons).map(lesson => [lesson.id, lesson]));
  merged.weeks.forEach(week => week.lessons = week.lessons.map(lesson => ({ ...lesson, ...(incomingById.get(lesson.id) || {}) })));
  return merged;
}

function render() {
  renderNavigation();
  renderWeeks();
  $("#lessonCount").textContent = state.data.weeks.reduce((sum, week) => sum + week.lessons.length, 0);
  $("#connectButton").textContent = state.connection ? "GitHub connected" : "Connect GitHub";
}

function visibleWeeks() {
  const term = $("#termFilter").value;
  const query = $("#searchInput").value.trim().toLowerCase();
  return state.data.weeks.filter(week => {
    if (term !== "all" && week.term !== term) return false;
    if (!query) return true;
    return [week.theme, week.focus, week.overview, week.culture, ...week.lessons.flatMap(lesson => Object.values(lesson))]
      .join(" ").toLowerCase().includes(query);
  });
}

function renderNavigation() {
  const nav = $("#weekNav");
  nav.replaceChildren();
  visibleWeeks().forEach(week => {
    const button = document.createElement("button");
    button.className = "week-link";
    button.dataset.term = week.term;
    button.innerHTML = `<span class="week-link-number">${week.number}</span><span class="week-link-copy"><strong>${escapeHtml(week.theme)}</strong><small>${formatDate(week.start)}–${formatDate(week.end)} · ${week.lessons.length} lesson${week.lessons.length === 1 ? "" : "s"}</small></span>`;
    button.addEventListener("click", () => {
      document.getElementById(`week-${week.number}`).scrollIntoView({ behavior: "smooth", block: "start" });
    });
    nav.append(button);
  });
}

function renderWeeks() {
  const container = $("#weekList");
  const weeks = visibleWeeks();
  container.replaceChildren();
  $("#emptyState").hidden = weeks.length > 0;
  weeks.forEach(week => container.append(createWeek(week)));
  observeWeeks();
}

function createWeek(week) {
  const fragment = $("#weekTemplate").content.cloneNode(true);
  const card = $(".week-card", fragment);
  card.id = `week-${week.number}`;
  card.dataset.term = week.term;
  $(".term-badge", card).textContent = week.term === "finals" ? "Finals pause" : week.term;
  $(".week-dates", card).textContent = `Week ${week.number} · ${formatDate(week.start)}–${formatDate(week.end)}`;
  $(".week-title", card).textContent = week.theme;
  $(".week-overview", card).textContent = week.overview;
  $(".week-focus", card).innerHTML = `<strong>${week.isFinalsPause ? "Schedule" : "Language focus"}:</strong> ${escapeHtml(week.focus)}${week.culture ? `<br><strong>Culture lens:</strong> ${escapeHtml(week.culture)}` : ""}`;
  const body = $(".week-body", card);
  const collapse = $(".collapse-button", card);
  collapse.addEventListener("click", () => {
    body.hidden = !body.hidden;
    collapse.setAttribute("aria-expanded", String(!body.hidden));
    collapse.textContent = body.hidden ? "Show lessons" : "Hide lessons";
  });
  const grid = $(".lesson-grid", card);
  if (week.isFinalsPause) {
    grid.innerHTML = `<div class="lesson-card"><div class="lesson-topline"><span class="lesson-number">No scheduled lessons</span></div><p>The finals pause is April 26–May 11. Summer lessons begin Wednesday, May 12.</p></div>`;
  } else {
    week.lessons.forEach((lesson, index) => grid.append(createLesson(lesson, week, index)));
  }
  return fragment;
}

function createLesson(lesson, week, index) {
  const fragment = $("#lessonTemplate").content.cloneNode(true);
  const card = $(".lesson-card", fragment);
  card.dataset.lessonId = lesson.id;
  $(".lesson-number", card).textContent = `Lesson ${index + 1} of ${week.lessons.length}`;
  $("time", card).textContent = formatLongDate(lesson.date);
  $("time", card).dateTime = lesson.date;
  $$("[data-field]", card).forEach(control => {
    control.value = lesson[control.dataset.field] || "";
    control.addEventListener("input", event => updateLesson(lesson.id, event.target.dataset.field, event.target.value));
  });
  const status = $(".status-select", card);
  status.value = lesson.status;
  status.setAttribute("value", lesson.status);
  status.addEventListener("change", event => {
    event.target.setAttribute("value", event.target.value);
    updateLesson(lesson.id, "status", event.target.value);
  });
  return fragment;
}

function findLesson(id, data = state.data) {
  for (const week of data.weeks) {
    const lesson = week.lessons.find(item => item.id === id);
    if (lesson) return lesson;
  }
  return null;
}

function updateLesson(id, field, value) {
  const lesson = findLesson(id);
  if (!lesson) return;
  lesson[field] = value;
  state.dirtyLessons.add(id);
  saveLocally();
  scheduleGitHubSave();
}

function saveLocally() {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(state.data));
  setSyncState(state.connection ? "waiting" : "saved");
}

function scheduleGitHubSave() {
  clearTimeout(state.saveTimer);
  if (!state.connection) return;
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
  const response = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(branch)}`, {
    headers: githubHeaders(token),
  });
  if (!response.ok) throw new Error(await githubError(response));
  return response.json();
}

async function putGitHubFile(connection, curriculum, sha, count) {
  const { owner, repo, branch, path, token } = connection;
  const response = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path.split("/").map(encodeURIComponent).join("/")}`, {
    method: "PUT",
    headers: githubHeaders(token),
    body: JSON.stringify({
      message: `Update ${count} Russian lesson${count === 1 ? "" : "s"} from planner`,
      branch,
      sha,
      content: encodeBase64(`${JSON.stringify(curriculum, null, 2)}\n`),
    }),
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
  indicator.className = "sync-indicator";
  const messages = {
    saved: ["Saved in this browser", state.connection ? "GitHub is connected." : "Connect GitHub to commit edits to the shared curriculum file."],
    waiting: ["Local edit saved", "Waiting briefly before GitHub sync…"],
    saving: ["Saving to GitHub", "Merging your changes with the latest curriculum…"],
    synced: ["Saved to GitHub", "Your lesson changes are now in the shared curriculum file."],
    error: ["Saved locally; GitHub needs attention", detail || "Open the GitHub connection and try again."],
  };
  if (kind === "saving" || kind === "waiting") indicator.classList.add("is-busy");
  if (kind === "error") indicator.classList.add("is-error");
  [$("#syncTitle").textContent, $("#syncMessage").textContent] = messages[kind];
}

function observeWeeks() {
  const observer = new IntersectionObserver(entries => {
    const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (!visible) return;
    state.activeWeek = visible.target.id;
    $$(".week-link").forEach(link => link.classList.toggle("is-active", link.textContent.trim().startsWith(visible.target.id.replace("week-", ""))));
  }, { rootMargin: "-15% 0px -65% 0px", threshold: [0, .2, .5] });
  $$(".week-card").forEach(card => observer.observe(card));
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character]));
}

$("#searchInput").addEventListener("input", () => { renderNavigation(); renderWeeks(); });
$("#termFilter").addEventListener("change", () => { renderNavigation(); renderWeeks(); });
$("#connectButton").addEventListener("click", () => $("#githubDialog").showModal());
$("#githubForm").addEventListener("submit", async event => {
  event.preventDefault();
  const button = $("#saveConnectionButton");
  const help = $("#githubHelp");
  const form = new FormData(event.currentTarget);
  const connection = Object.fromEntries(form.entries());
  button.disabled = true;
  button.textContent = "Testing…";
  help.className = "form-help";
  help.textContent = "Checking repository access…";
  try {
    await getGitHubFile(connection);
    state.connection = connection;
    sessionStorage.setItem(CONNECTION_KEY, JSON.stringify(connection));
    help.classList.add("success");
    help.textContent = "Connected. Future edits will save locally and then sync to GitHub.";
    setTimeout(() => $("#githubDialog").close(), 650);
    $("#connectButton").textContent = "GitHub connected";
    setSyncState("saved");
  } catch (error) {
    help.classList.add("error");
    help.textContent = error.message;
  } finally {
    button.disabled = false;
    button.textContent = "Test & connect";
  }
});
$("#resetButton").addEventListener("click", () => {
  if (!confirm("Reset all edits saved in this browser? GitHub changes will not be removed.")) return;
  localStorage.removeItem(LOCAL_KEY);
  state.data = structuredClone(state.original);
  state.dirtyLessons.clear();
  render();
  setSyncState("saved");
});
$("#exportButton").addEventListener("click", () => {
  const blob = new Blob([`${JSON.stringify(state.data, null, 2)}\n`], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "russian-curriculum-2027.json";
  link.click();
  URL.revokeObjectURL(link.href);
});

loadCurriculum().catch(error => {
  console.error(error);
  $("#emptyState").hidden = false;
  $("#emptyState h2").textContent = "The curriculum could not load";
  $("#emptyState p").textContent = "Serve this folder through a local or hosted web server and try again.";
});
