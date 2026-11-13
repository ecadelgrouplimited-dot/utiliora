"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Download,
  Plus,
  Tags,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  ResultList,
  TOOL_SESSION_DEFAULT_ID,
  ToolHeading,
  ToolSessionControls,
  downloadCsv,
  downloadTextFile,
  formatNumericValue,
  useToolSession,
} from "./shared";

type TodoPriority = "high" | "medium" | "low";
type TodoPriorityFilter = TodoPriority | "all";
type TodoFilter = "all" | "active" | "completed" | "overdue" | "today";
const TODO_PRIORITY_WEIGHT: Record<TodoPriority, number> = { high: 3, medium: 2, low: 1 };

interface TodoItem {
  id: string;
  text: string;
  done: boolean;
  priority: TodoPriority;
  dueDate: string;
  project: string;
  tags: string[];
  notes: string;
  createdAt: number;
  completedAt?: number;
}

interface TodoEditDraft {
  text: string;
  priority: TodoPriority;
  dueDate: string;
  project: string;
  tagsInput: string;
  notes: string;
}

function parseTodoTags(value: string): string[] {
  return [...new Set(value.split(",").map((item) => item.trim()).filter(Boolean))].slice(0, 8);
}

function sanitizeTodoProject(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, 40);
}

function sanitizeTodoItem(candidate: unknown): TodoItem | null {
  if (!candidate || typeof candidate !== "object") return null;
  const item = candidate as Partial<TodoItem>;
  if (typeof item.text !== "string") return null;
  const text = item.text.trim();
  if (!text) return null;
  const priority: TodoPriority =
    item.priority === "high" || item.priority === "medium" || item.priority === "low"
      ? item.priority
      : "medium";
  return {
    id: typeof item.id === "string" && item.id ? item.id : crypto.randomUUID(),
    text: text.slice(0, 300),
    done: Boolean(item.done),
    priority,
    dueDate: typeof item.dueDate === "string" ? item.dueDate : "",
    project: sanitizeTodoProject(typeof item.project === "string" ? item.project : ""),
    tags: Array.isArray(item.tags)
      ? item.tags
          .filter((tag): tag is string => typeof tag === "string")
          .map((tag) => tag.trim())
          .filter(Boolean)
          .slice(0, 8)
      : [],
    notes: typeof item.notes === "string" ? item.notes.trim().slice(0, 1200) : "",
    createdAt: typeof item.createdAt === "number" ? item.createdAt : Date.now(),
    completedAt: typeof item.completedAt === "number" ? item.completedAt : undefined,
  };
}

export function TodoListTool() {
  const toolSession = useToolSession({
    toolKey: "todo",
    defaultSessionLabel: "Task board",
    newSessionPrefix: "tasks",
  });
  const storageKey = toolSession.storageKey("utiliora-todos-v3");
  const uiStateKey = toolSession.storageKey("utiliora-todos-ui-v1");
  const legacyStorageKey = "utiliora-todos-v2";
  const importRef = useRef<HTMLInputElement | null>(null);
  const todayKey = new Date().toISOString().slice(0, 10);
  const [isSessionHydrated, setIsSessionHydrated] = useState(false);
  const [value, setValue] = useState("");
  const [priority, setPriority] = useState<TodoPriority>("medium");
  const [dueDate, setDueDate] = useState("");
  const [project, setProject] = useState("");
  const [tagInput, setTagInput] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [items, setItems] = useState<TodoItem[]>([]);
  const [filter, setFilter] = useState<TodoFilter>("all");
  const [priorityFilter, setPriorityFilter] = useState<TodoPriorityFilter>("all");
  const [projectFilter, setProjectFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<TodoEditDraft>({
    text: "",
    priority: "medium",
    dueDate: "",
    project: "",
    tagsInput: "",
    notes: "",
  });

  const isOverdue = useCallback((item: TodoItem) => {
    if (!item.dueDate || item.done) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(item.dueDate);
    due.setHours(0, 0, 0, 0);
    return due.getTime() < today.getTime();
  }, []);

  useEffect(() => {
    if (!toolSession.isReady) return;
    setIsSessionHydrated(false);
    setEditingId(null);
    setEditDraft({ text: "", priority: "medium", dueDate: "", project: "", tagsInput: "", notes: "" });
    setValue("");
    setPriority("medium");
    setDueDate("");
    setProject("");
    setTagInput("");
    setNoteInput("");
    setFilter("all");
    setPriorityFilter("all");
    setProjectFilter("all");
    setSearch("");
    setStatus("");

    let nextItems: TodoItem[] = [];
    try {
      const stored =
        localStorage.getItem(storageKey) ??
        (toolSession.sessionId === TOOL_SESSION_DEFAULT_ID ? localStorage.getItem(legacyStorageKey) : null);
      if (stored) {
        const parsed = JSON.parse(stored) as unknown[];
        if (Array.isArray(parsed)) {
          nextItems = parsed
            .map((entry) => sanitizeTodoItem(entry))
            .filter((entry): entry is TodoItem => Boolean(entry));
        }
      }
      const rawUi = localStorage.getItem(uiStateKey);
      if (rawUi) {
        const parsedUi = JSON.parse(rawUi) as {
          value?: string;
          priority?: TodoPriority;
          dueDate?: string;
          project?: string;
          tagInput?: string;
          noteInput?: string;
          filter?: TodoFilter;
          priorityFilter?: TodoPriorityFilter;
          projectFilter?: string;
          search?: string;
        };
        setValue(typeof parsedUi.value === "string" ? parsedUi.value : "");
        setPriority(
          parsedUi.priority === "high" || parsedUi.priority === "medium" || parsedUi.priority === "low"
            ? parsedUi.priority
            : "medium",
        );
        setDueDate(typeof parsedUi.dueDate === "string" ? parsedUi.dueDate : "");
        setProject(typeof parsedUi.project === "string" ? parsedUi.project : "");
        setTagInput(typeof parsedUi.tagInput === "string" ? parsedUi.tagInput : "");
        setNoteInput(typeof parsedUi.noteInput === "string" ? parsedUi.noteInput : "");
        setFilter(
          parsedUi.filter === "active" ||
            parsedUi.filter === "completed" ||
            parsedUi.filter === "overdue" ||
            parsedUi.filter === "today"
            ? parsedUi.filter
            : "all",
        );
        setPriorityFilter(
          parsedUi.priorityFilter === "high" ||
            parsedUi.priorityFilter === "medium" ||
            parsedUi.priorityFilter === "low"
            ? parsedUi.priorityFilter
            : "all",
        );
        setProjectFilter(typeof parsedUi.projectFilter === "string" && parsedUi.projectFilter ? parsedUi.projectFilter : "all");
        setSearch(typeof parsedUi.search === "string" ? parsedUi.search : "");
      }
    } catch {
      // Ignore malformed stored tasks.
    }
    setItems(nextItems);
    setIsSessionHydrated(true);
  }, [legacyStorageKey, storageKey, toolSession.isReady, toolSession.sessionId, uiStateKey]);

  useEffect(() => {
    if (!toolSession.isReady || !isSessionHydrated) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(items));
    } catch {
      // Ignore storage failures.
    }
  }, [isSessionHydrated, items, storageKey, toolSession.isReady]);

  useEffect(() => {
    if (!toolSession.isReady || !isSessionHydrated) return;
    try {
      localStorage.setItem(
        uiStateKey,
        JSON.stringify({
          value,
          priority,
          dueDate,
          project,
          tagInput,
          noteInput,
          filter,
          priorityFilter,
          projectFilter,
          search,
        }),
      );
    } catch {
      // Ignore storage failures.
    }
  }, [
    dueDate,
    filter,
    isSessionHydrated,
    noteInput,
    priority,
    priorityFilter,
    project,
    projectFilter,
    search,
    tagInput,
    toolSession.isReady,
    uiStateKey,
    value,
  ]);

  const projectOptions = useMemo(() => {
    const projectSet = new Set<string>(["Inbox"]);
    items.forEach((item) => {
      if (!item.project) return;
      projectSet.add(item.project);
    });
    return [...projectSet].sort((left, right) => left.localeCompare(right));
  }, [items]);

  const filteredItems = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();
    return items
      .filter((item) => {
        if (filter === "active" && item.done) return false;
        if (filter === "completed" && !item.done) return false;
        if (filter === "overdue" && !isOverdue(item)) return false;
        if (filter === "today" && item.dueDate !== todayKey) return false;
        if (priorityFilter !== "all" && item.priority !== priorityFilter) return false;
        const projectName = item.project || "Inbox";
        if (projectFilter !== "all" && projectName !== projectFilter) return false;
        if (!searchTerm) return true;
        const haystack = `${item.text} ${item.project} ${item.tags.join(" ")} ${item.notes}`.toLowerCase();
        return haystack.includes(searchTerm);
      })
      .sort((left, right) => {
        if (left.done !== right.done) return left.done ? 1 : -1;
        if (TODO_PRIORITY_WEIGHT[left.priority] !== TODO_PRIORITY_WEIGHT[right.priority]) {
          return TODO_PRIORITY_WEIGHT[right.priority] - TODO_PRIORITY_WEIGHT[left.priority];
        }
        if (left.dueDate && right.dueDate) return left.dueDate.localeCompare(right.dueDate);
        if (left.dueDate) return -1;
        if (right.dueDate) return 1;
        return right.createdAt - left.createdAt;
      });
  }, [filter, isOverdue, items, priorityFilter, projectFilter, search, todayKey]);

  const stats = useMemo(() => {
    const completed = items.filter((item) => item.done).length;
    const active = items.length - completed;
    const overdue = items.filter((item) => isOverdue(item)).length;
    const dueToday = items.filter((item) => item.dueDate === todayKey && !item.done).length;
    const highPriorityActive = items.filter((item) => item.priority === "high" && !item.done).length;
    const tagged = items.filter((item) => item.tags.length > 0).length;
    const completionRate = items.length ? (completed / items.length) * 100 : 0;
    return {
      completed,
      active,
      overdue,
      total: items.length,
      dueToday,
      completionRate,
      highPriorityActive,
      tagged,
      projects: Math.max(0, projectOptions.length - 1),
    };
  }, [isOverdue, items, projectOptions.length, todayKey]);

  const addTask = () => {
    const text = value.trim();
    if (!text) {
      setStatus("Enter a task before adding.");
      return;
    }
    const normalizedProject = sanitizeTodoProject(project);
    const normalizedTags = parseTodoTags(tagInput);
    const nextItem: TodoItem = {
      id: crypto.randomUUID(),
      text,
      done: false,
      priority,
      dueDate,
      project: normalizedProject,
      tags: normalizedTags,
      notes: noteInput.trim().slice(0, 1200),
      createdAt: Date.now(),
    };
    setItems((current) => [nextItem, ...current]);
    setValue("");
    setDueDate("");
    setPriority("medium");
    setProject("");
    setTagInput("");
    setNoteInput("");
    setStatus("Task added.");
    trackEvent("todo_add", {
      priority: nextItem.priority,
      hasDueDate: Boolean(nextItem.dueDate),
      hasProject: Boolean(nextItem.project),
      hasTags: nextItem.tags.length > 0,
    });
  };

  const beginEditing = (item: TodoItem) => {
    setEditingId(item.id);
    setEditDraft({
      text: item.text,
      priority: item.priority,
      dueDate: item.dueDate,
      project: item.project,
      tagsInput: item.tags.join(", "),
      notes: item.notes,
    });
    setStatus("Editing task.");
  };

  const saveEditing = () => {
    if (!editingId) return;
    const trimmedText = editDraft.text.trim();
    if (!trimmedText) {
      setStatus("Task text cannot be empty.");
      return;
    }
    setItems((current) =>
      current.map((item) =>
        item.id === editingId
          ? {
              ...item,
              text: trimmedText.slice(0, 300),
              priority: editDraft.priority,
              dueDate: editDraft.dueDate,
              project: sanitizeTodoProject(editDraft.project),
              tags: parseTodoTags(editDraft.tagsInput),
              notes: editDraft.notes.trim().slice(0, 1200),
            }
          : item,
      ),
    );
    setEditingId(null);
    setStatus("Task updated.");
  };

  const cancelEditing = () => {
    setEditingId(null);
    setStatus("Edit cancelled.");
  };

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Tags}
        title="Simple to-do list"
        subtitle="Workspace-ready task manager with projects, tags, notes, filters, and durable local persistence."
      />
      <ToolSessionControls
        sessionId={toolSession.sessionId}
        sessionLabel={toolSession.sessionLabel}
        sessions={toolSession.sessions}
        description="Each task board session is saved locally and linked to this /productivity-tools URL."
        onSelectSession={(nextSessionId) => {
          toolSession.selectSession(nextSessionId);
          setStatus("Switched task board session.");
        }}
        onCreateSession={() => {
          toolSession.createSession();
          setStatus("Created a new task board session.");
        }}
        onRenameSession={(nextLabel) => toolSession.renameSession(nextLabel)}
      />
      <div className="field-grid">
        <label className="field">
          <span>Task</span>
          <input
            type="text"
            value={value}
            placeholder="Add a task..."
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addTask();
              }
            }}
          />
        </label>
        <label className="field">
          <span>Priority</span>
          <select value={priority} onChange={(event) => setPriority(event.target.value as TodoPriority)}>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </label>
        <label className="field">
          <span>Due date</span>
          <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
        </label>
        <label className="field">
          <span>Project</span>
          <input
            type="text"
            value={project}
            placeholder="Inbox, Marketing, Sprint 4..."
            onChange={(event) => setProject(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Tags (comma separated)</span>
          <input
            type="text"
            value={tagInput}
            placeholder="client, urgent"
            onChange={(event) => setTagInput(event.target.value)}
          />
        </label>
      </div>
      <label className="field">
        <span>Task notes (optional)</span>
        <textarea
          rows={2}
          value={noteInput}
          placeholder="Context, acceptance criteria, links..."
          onChange={(event) => setNoteInput(event.target.value)}
        />
      </label>
      <div className="button-row">
        <button className="action-button" type="button" onClick={addTask}>
          Add task
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            setItems((current) => current.map((item) => ({ ...item, done: true, completedAt: Date.now() })));
            setStatus("Marked all tasks as completed.");
          }}
          disabled={items.length === 0}
        >
          Complete all
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            const before = items.length;
            setItems((current) => current.filter((item) => !item.done));
            setStatus(before ? "Cleared completed tasks." : "No completed tasks to clear.");
          }}
          disabled={items.every((item) => !item.done)}
        >
          Clear completed
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() =>
            downloadCsv(
              "todo-list.csv",
              ["Task", "Priority", "Due Date", "Project", "Tags", "Notes", "Done", "Created At"],
              items.map((item) => [
                item.text,
                item.priority,
                item.dueDate,
                item.project,
                item.tags.join(" | "),
                item.notes.replace(/\r?\n/g, " "),
                item.done ? "yes" : "no",
                new Date(item.createdAt).toISOString(),
              ]),
            )
          }
          disabled={items.length === 0}
        >
          <Download size={15} />
          CSV
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() =>
            downloadTextFile(
              "todo-backup.json",
              JSON.stringify(
                {
                  version: 3,
                  sessionId: toolSession.sessionId,
                  exportedAt: new Date().toISOString(),
                  items,
                },
                null,
                2,
              ),
              "application/json;charset=utf-8;",
            )
          }
          disabled={items.length === 0}
        >
          <Download size={15} />
          JSON
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => importRef.current?.click()}
        >
          <Plus size={15} />
          Import JSON
        </button>
        <input
          ref={importRef}
          type="file"
          hidden
          accept=".json,application/json"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            try {
              const payload = JSON.parse(await file.text()) as unknown;
              const source = Array.isArray(payload)
                ? payload
                : Array.isArray((payload as { items?: unknown[] }).items)
                  ? ((payload as { items: unknown[] }).items ?? [])
                  : [];
              const sanitized = source
                .map((entry) => sanitizeTodoItem(entry))
                .filter((entry): entry is TodoItem => Boolean(entry));
              if (!sanitized.length) throw new Error("Empty");
              setItems((current) => [...sanitized, ...current]);
              setStatus(`Imported ${sanitized.length} task${sanitized.length === 1 ? "" : "s"}.`);
            } catch {
              setStatus("Could not import tasks from that file.");
            } finally {
              event.target.value = "";
            }
          }}
        />
      </div>
      <div className="field-grid">
        <label className="field">
          <span>Filter</span>
          <select value={filter} onChange={(event) => setFilter(event.target.value as TodoFilter)}>
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
            <option value="overdue">Overdue</option>
            <option value="today">Due today</option>
          </select>
        </label>
        <label className="field">
          <span>Priority</span>
          <select value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value as TodoPriorityFilter)}>
            <option value="all">All priorities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </label>
        <label className="field">
          <span>Project</span>
          <select value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}>
            <option value="all">All projects</option>
            {projectOptions.map((entry) => (
              <option key={entry} value={entry}>
                {entry}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Search</span>
          <input
            type="text"
            value={search}
            placeholder="Search tasks..."
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
      <ResultList
        rows={[
          { label: "Session", value: toolSession.sessionLabel },
          { label: "Total tasks", value: formatNumericValue(stats.total) },
          { label: "Active tasks", value: formatNumericValue(stats.active) },
          { label: "Completed tasks", value: formatNumericValue(stats.completed) },
          { label: "Overdue tasks", value: formatNumericValue(stats.overdue) },
          { label: "Due today", value: formatNumericValue(stats.dueToday) },
          { label: "High priority open", value: formatNumericValue(stats.highPriorityActive) },
          { label: "Tagged tasks", value: formatNumericValue(stats.tagged) },
          { label: "Projects", value: formatNumericValue(stats.projects) },
          { label: "Completion rate", value: `${stats.completionRate.toFixed(1)}%` },
        ]}
      />
      <ul className="todo-list">
        {filteredItems.map((item) => (
          <li key={item.id}>
            {editingId === item.id ? (
              <div className="todo-main">
                <div className="todo-edit-grid">
                  <label className="field">
                    <span>Task</span>
                    <input
                      type="text"
                      value={editDraft.text}
                      onChange={(event) => setEditDraft((current) => ({ ...current, text: event.target.value }))}
                    />
                  </label>
                  <label className="field">
                    <span>Priority</span>
                    <select
                      value={editDraft.priority}
                      onChange={(event) =>
                        setEditDraft((current) => ({ ...current, priority: event.target.value as TodoPriority }))
                      }
                    >
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Due date</span>
                    <input
                      type="date"
                      value={editDraft.dueDate}
                      onChange={(event) => setEditDraft((current) => ({ ...current, dueDate: event.target.value }))}
                    />
                  </label>
                  <label className="field">
                    <span>Project</span>
                    <input
                      type="text"
                      value={editDraft.project}
                      onChange={(event) => setEditDraft((current) => ({ ...current, project: event.target.value }))}
                    />
                  </label>
                  <label className="field">
                    <span>Tags</span>
                    <input
                      type="text"
                      value={editDraft.tagsInput}
                      onChange={(event) => setEditDraft((current) => ({ ...current, tagsInput: event.target.value }))}
                    />
                  </label>
                </div>
                <label className="field">
                  <span>Notes</span>
                  <textarea
                    rows={2}
                    value={editDraft.notes}
                    onChange={(event) => setEditDraft((current) => ({ ...current, notes: event.target.value }))}
                  />
                </label>
                <div className="button-row">
                  <button className="action-button secondary" type="button" onClick={saveEditing}>
                    Save
                  </button>
                  <button className="action-button secondary" type="button" onClick={cancelEditing}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="todo-main">
                  <label className="todo-check">
                    <input
                      type="checkbox"
                      checked={item.done}
                      onChange={(event) =>
                        setItems((current) =>
                          current.map((candidate) =>
                            candidate.id === item.id
                              ? {
                                  ...candidate,
                                  done: event.target.checked,
                                  completedAt: event.target.checked ? Date.now() : undefined,
                                }
                              : candidate,
                          ),
                        )
                      }
                    />
                    <span className={item.done ? "done" : ""}>{item.text}</span>
                  </label>
                  {item.notes ? <p className="todo-details">{item.notes}</p> : null}
                  <div className="todo-tags">
                    <span className="chip">{item.project || "Inbox"}</span>
                    {item.tags.map((tag) => (
                      <span key={`${item.id}-${tag}`} className="chip">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="todo-meta">
                  <span className={`status-badge ${item.priority === "high" ? "bad" : item.priority === "medium" ? "warn" : "info"}`}>
                    {item.priority}
                  </span>
                  {item.dueDate ? (
                    <span className={`status-badge ${isOverdue(item) ? "bad" : "ok"}`}>
                      due {item.dueDate}
                    </span>
                  ) : null}
                  <button
                    className="icon-button"
                    type="button"
                    aria-label={`Edit task ${item.text}`}
                    onClick={() => beginEditing(item)}
                  >
                    Edit
                  </button>
                  <button
                    className="icon-button"
                    type="button"
                    aria-label={`Delete task ${item.text}`}
                    onClick={() => setItems((current) => current.filter((candidate) => candidate.id !== item.id))}
                  >
                    Delete
                  </button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      {filteredItems.length === 0 ? <p className="supporting-text">No tasks for this view.</p> : null}
    </section>
  );
}
