const KEY = "taskly-v2", THEME = "taskly-theme";
const CATS = [
  { id: "personal", name: "Personal", color: "#5b4ce6" },
  { id: "work", name: "Work", color: "#e0a02b" },
  { id: "study", name: "Study", color: "#3aa675" },
  { id: "shopping", name: "Shopping", color: "#e2504a" },
];
const VIEW_TITLES = { all: "All tasks", today: "Due today", upcoming: "Upcoming", overdue: "Overdue", done: "Completed" };
const PRIORITY = { 1: "Low", 2: "Medium", 3: "High" };

const $ = id => document.getElementById(id);
let tasks = read(KEY, []);
let view = "all", catFilter = null, query = "", editingId = null;

function read(k, fallback) { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } }
function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
function save() { write(KEY, tasks); }

const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const todayStr = () => iso(new Date());
function dueLabel(s) {
  const t = todayStr(), tm = iso(new Date(Date.now() + 864e5));
  if (s === t) return "Today";
  if (s === tm) return "Tomorrow";
  return new Date(s + "T00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
const isOverdue = t => !t.done && t.due && t.due < todayStr();

function matchesView(t) {
  const today = todayStr();
  switch (view) {
    case "today": return !t.done && t.due === today;
    case "upcoming": return !t.done && t.due && t.due > today;
    case "overdue": return isOverdue(t);
    case "done": return t.done;
    default: return true;
  }
}

function setup() {
  $("cat").innerHTML = CATS.map(c => `<option value="${c.id}">${c.name}</option>`).join("");
  $("today-date").textContent = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const dark = read(THEME, matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.documentElement.dataset.theme = dark;
}

function renderSidebar() {
  const today = todayStr();
  const counts = {
    all: tasks.length,
    today: tasks.filter(t => !t.done && t.due === today).length,
    upcoming: tasks.filter(t => !t.done && t.due && t.due > today).length,
    overdue: tasks.filter(isOverdue).length,
    done: tasks.filter(t => t.done).length,
  };
  for (const k in counts) $("c-" + k).textContent = counts[k];
  document.querySelectorAll("#views button").forEach(b => b.classList.toggle("active", b.dataset.view === view && !catFilter));

  $("cats").innerHTML = "";
  CATS.forEach(c => {
    const b = document.createElement("button");
    b.dataset.cat = c.id;
    b.classList.toggle("active", catFilter === c.id);
    const n = tasks.filter(t => t.cat === c.id && !t.done).length;
    b.innerHTML = `<span><i class="dot" style="background:${c.color}"></i>${c.name}</span><b>${n}</b>`;
    $("cats").appendChild(b);
  });

  const pct = tasks.length ? Math.round(counts.done / tasks.length * 100) : 0;
  $("ring").style.setProperty("--p", pct);
  $("pct").textContent = pct + "%";
  $("ring-text").textContent = tasks.length ? `${counts.done} of ${tasks.length} tasks done` : "No tasks yet";
}

function render() {
  renderSidebar();
  const sort = $("sort").value;
  let items = tasks.filter(t => matchesView(t) && (!catFilter || t.cat === catFilter) &&
    t.text.toLowerCase().includes(query.toLowerCase()));
  items.sort((a, b) => {
    if (a.done !== b.done) return a.done - b.done;
    if (sort === "due") return (a.due || "9999").localeCompare(b.due || "9999");
    if (sort === "priority") return b.priority - a.priority;
    return b.id - a.id;
  });

  $("title").textContent = catFilter ? CATS.find(c => c.id === catFilter).name : VIEW_TITLES[view];
  const list = $("list");
  list.innerHTML = "";
  items.forEach(t => list.appendChild(taskEl(t)));

  $("empty").hidden = items.length > 0;
  $("empty").textContent = tasks.length ? "Nothing matches this view." : "Your list is empty. Add your first task above.";
  $("clear").hidden = !tasks.some(t => t.done);
}

function taskEl(t) {
  const li = document.createElement("li");
  li.className = "task" + (t.done ? " done" : "");
  li.dataset.p = t.priority;

  const box = document.createElement("input");
  box.type = "checkbox"; box.checked = t.done;
  box.setAttribute("aria-label", "Mark done: " + t.text);
  box.onchange = () => { t.done = box.checked; save(); render(); };

  const body = document.createElement("div");
  body.className = "body";
  if (editingId === t.id) {
    const inp = document.createElement("input");
    inp.type = "text"; inp.className = "edit-input"; inp.value = t.text; inp.maxLength = 120;
    const finish = ok => { if (ok && inp.value.trim()) t.text = inp.value.trim(); editingId = null; save(); render(); };
    inp.onkeydown = e => { if (e.key === "Enter") finish(true); if (e.key === "Escape") finish(false); };
    inp.onblur = () => finish(true);
    body.appendChild(inp);
    setTimeout(() => inp.focus(), 0);
  } else {
    const name = document.createElement("div");
    name.className = "name"; name.textContent = t.text;
    const meta = document.createElement("div");
    meta.className = "meta";
    const cat = CATS.find(c => c.id === t.cat);
    meta.innerHTML = `<span class="chip">${cat.name}</span><span>${PRIORITY[t.priority]} priority</span>`;
    if (t.due) {
      const d = document.createElement("span");
      d.className = isOverdue(t) ? "chip late" : "";
      d.textContent = (isOverdue(t) ? "Overdue · " : "Due ") + dueLabel(t.due);
      meta.appendChild(d);
    }
    body.append(name, meta);
  }

  const actions = document.createElement("div");
  actions.className = "actions";
  const edit = document.createElement("button");
  edit.className = "icon"; edit.type = "button"; edit.textContent = "Edit";
  edit.setAttribute("aria-label", "Edit task: " + t.text);
  edit.onmousedown = e => e.preventDefault();
  edit.onclick = () => { editingId = t.id; render(); };
  const del = document.createElement("button");
  del.className = "icon del"; del.type = "button"; del.textContent = "Delete";
  del.setAttribute("aria-label", "Delete task: " + t.text);
  del.onclick = () => { tasks = tasks.filter(x => x.id !== t.id); save(); render(); };
  actions.append(edit, del);

  li.append(box, body, actions);
  return li;
}

$("add").onsubmit = e => {
  e.preventDefault();
  const text = $("text").value.trim();
  if (!text) return;
  tasks.push({ id: Date.now(), text, done: false, priority: +$("priority").value, due: $("due").value || null, cat: $("cat").value });
  $("text").value = ""; $("due").value = "";
  save(); render();
};
$("views").onclick = e => { const b = e.target.closest("button"); if (!b) return; view = b.dataset.view; catFilter = null; render(); };
$("cats").onclick = e => { const b = e.target.closest("button"); if (!b) return; catFilter = catFilter === b.dataset.cat ? null : b.dataset.cat; view = "all"; render(); };
$("search").oninput = e => { query = e.target.value; render(); };
$("sort").onchange = render;
$("clear").onclick = () => { tasks = tasks.filter(t => !t.done); save(); render(); };
$("theme").onclick = () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next; write(THEME, next);
};

setup();
render();
