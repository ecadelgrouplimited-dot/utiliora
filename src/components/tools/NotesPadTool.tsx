"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Copy,
  Download,
  Plus,
  Share2,
  Type,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  countWords,
  markdownToHtml,
} from "@/lib/text-tools";
import {
  ResultList,
  TOOL_SESSION_DEFAULT_ID,
  ToolHeading,
  ToolSessionControls,
  copyTextToClipboard,
  decodeBase64Url,
  downloadTextFile,
  encodeBase64Url,
  formatNumericValue,
  useToolSession,
} from "./shared";

interface NoteItem {
  id: string;
  title: string;
  content: string;
  updatedAt: number;
  pinned: boolean;
  tags: string[];
}

type MarkdownFormatAction =
  | "heading"
  | "bold"
  | "italic"
  | "link"
  | "quote"
  | "bullet-list"
  | "check-list"
  | "inline-code"
  | "code-block"
  | "date-stamp";

interface NoteTemplate {
  id: string;
  label: string;
  title: string;
  content: string;
}

const NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: "meeting",
    label: "Meeting",
    title: "Team meeting notes",
    content: `## Agenda
- 

## Decisions
- 

## Action items
- [ ] `,
  },
  {
    id: "journal",
    label: "Daily log",
    title: "Daily journal",
    content: `## Wins
- 

## Challenges
- 

## Tomorrow plan
- [ ] `,
  },
  {
    id: "launch",
    label: "Launch plan",
    title: "Product launch checklist",
    content: `## Launch objective

## Checklist
- [ ] QA pass
- [ ] Release notes
- [ ] Comms ready

## Risks
- `,
  },
];

function createNote(title: string, content = ""): NoteItem {
  return {
    id: crypto.randomUUID(),
    title,
    content,
    updatedAt: Date.now(),
    pinned: false,
    tags: [],
  };
}

function parseTagsFromInput(value: string): string[] {
  return [...new Set(value.split(",").map((item) => item.trim()).filter(Boolean))].slice(0, 10);
}

function sanitizeStoredNote(candidate: unknown): NoteItem | null {
  if (!candidate || typeof candidate !== "object") return null;
  const note = candidate as Partial<NoteItem>;
  if (typeof note.id !== "string" || typeof note.title !== "string" || typeof note.content !== "string") {
    return null;
  }
  const parsedTags = Array.isArray(note.tags)
    ? note.tags.filter((tag): tag is string => typeof tag === "string").map((tag) => tag.trim()).filter(Boolean).slice(0, 10)
    : [];
  return {
    id: note.id,
    title: note.title || "Untitled note",
    content: note.content,
    updatedAt: typeof note.updatedAt === "number" ? note.updatedAt : Date.now(),
    pinned: Boolean(note.pinned),
    tags: parsedTags,
  };
}

function applyMarkdownFormatting(
  content: string,
  selectionStart: number,
  selectionEnd: number,
  action: MarkdownFormatAction,
): { value: string; nextStart: number; nextEnd: number } {
  const start = Math.max(0, Math.min(selectionStart, content.length));
  const end = Math.max(start, Math.min(selectionEnd, content.length));
  const before = content.slice(0, start);
  const selected = content.slice(start, end);
  const after = content.slice(end);
  const fallbackLine = selected || "text";

  let insertion = selected;
  switch (action) {
    case "heading":
      insertion = `## ${selected || "Heading"}`;
      break;
    case "bold":
      insertion = `**${selected || "bold text"}**`;
      break;
    case "italic":
      insertion = `_${selected || "italic text"}_`;
      break;
    case "link":
      insertion = `[${selected || "link text"}](https://example.com)`;
      break;
    case "quote":
      insertion = selected
        ? selected.split(/\r?\n/).map((line) => `> ${line}`).join("\n")
        : "> Quote";
      break;
    case "bullet-list":
      insertion = selected
        ? selected.split(/\r?\n/).map((line) => (line.trim() ? `- ${line}` : "- ")).join("\n")
        : "- list item";
      break;
    case "check-list":
      insertion = selected
        ? selected.split(/\r?\n/).map((line) => `- [ ] ${line}`).join("\n")
        : "- [ ] task";
      break;
    case "inline-code":
      insertion = `\`${selected || "code"}\``;
      break;
    case "code-block":
      insertion = `\n\`\`\`\n${selected || "code"}\n\`\`\`\n`;
      break;
    case "date-stamp":
      insertion = `\n${new Date().toLocaleString("en-US")}\n`;
      break;
    default:
      insertion = fallbackLine;
      break;
  }

  const value = `${before}${insertion}${after}`;
  const nextEnd = before.length + insertion.length;
  return { value, nextStart: nextEnd, nextEnd };
}

export function NotesPadTool() {
  const toolSession = useToolSession({
    toolKey: "notes",
    defaultSessionLabel: "Notebook",
    newSessionPrefix: "notes",
  });
  const storageKey = toolSession.storageKey("utiliora-notes-v4");
  const uiStateKey = toolSession.storageKey("utiliora-notes-ui-v1");
  const legacyStorageKey = "utiliora-notes-v3";
  const legacyStorageKeyV2 = "utiliora-notes-v2";
  const importRef = useRef<HTMLInputElement | null>(null);
  const workspaceImportRef = useRef<HTMLInputElement | null>(null);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const defaultNote = useMemo(() => createNote("Untitled note"), []);
  const [isSessionHydrated, setIsSessionHydrated] = useState(false);
  const [notes, setNotes] = useState<NoteItem[]>([defaultNote]);
  const [activeId, setActiveId] = useState<string>(defaultNote.id);
  const [search, setSearch] = useState("");
  const [tagFilter, setTagFilter] = useState("all");
  const [showPinnedOnly, setShowPinnedOnly] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!toolSession.isReady) return;
    setIsSessionHydrated(false);

    let nextNotes: NoteItem[] = [defaultNote];
    let nextActiveId = defaultNote.id;
    let nextSearch = "";
    let nextTagFilter = "all";
    let nextShowPinnedOnly = false;
    let nextPreviewMode = false;
    let nextFocusMode = false;
    let nextStatus = "";

    try {
      const source =
        localStorage.getItem(storageKey) ??
        (toolSession.sessionId === TOOL_SESSION_DEFAULT_ID
          ? localStorage.getItem(legacyStorageKey) ?? localStorage.getItem(legacyStorageKeyV2)
          : null);
      if (source) {
        const parsed = JSON.parse(source) as unknown[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const normalized = parsed
            .map((item) => sanitizeStoredNote(item))
            .filter((item): item is NoteItem => Boolean(item));
          if (normalized.length) {
            nextNotes = normalized;
            nextActiveId = normalized[0].id;
          }
        }
      }

      const rawUi = localStorage.getItem(uiStateKey);
      if (rawUi) {
        const parsedUi = JSON.parse(rawUi) as {
          activeId?: string;
          search?: string;
          tagFilter?: string;
          showPinnedOnly?: boolean;
          previewMode?: boolean;
          focusMode?: boolean;
        };
        nextSearch = typeof parsedUi.search === "string" ? parsedUi.search : "";
        nextTagFilter = typeof parsedUi.tagFilter === "string" ? parsedUi.tagFilter : "all";
        nextShowPinnedOnly = Boolean(parsedUi.showPinnedOnly);
        nextPreviewMode = Boolean(parsedUi.previewMode);
        nextFocusMode = Boolean(parsedUi.focusMode);
        if (typeof parsedUi.activeId === "string" && parsedUi.activeId) {
          nextActiveId = parsedUi.activeId;
        }
      }

      const params = new URLSearchParams(window.location.search);
      const sharedPayload = params.get("noteShare");
      if (sharedPayload) {
        const decoded = decodeBase64Url(sharedPayload);
        if (decoded) {
          const parsedShare = JSON.parse(decoded) as Partial<NoteItem>;
          const imported = createNote(
            parsedShare.title?.trim() || "Shared note",
            typeof parsedShare.content === "string" ? parsedShare.content : "",
          );
            imported.tags = Array.isArray(parsedShare.tags)
              ? parsedShare.tags.filter((tag): tag is string => typeof tag === "string").slice(0, 10)
              : [];
          nextNotes = [imported, ...nextNotes];
          nextActiveId = imported.id;
          nextStatus = "Imported shared note from URL.";
          params.delete("noteShare");
          const cleanQuery = params.toString();
          const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ""}${window.location.hash}`;
          window.history.replaceState({}, "", cleanUrl);
        }
      }
    } catch {
      // Ignore malformed notes or share links.
    }

    if (!nextNotes.some((note) => note.id === nextActiveId)) {
      nextActiveId = nextNotes[0]?.id ?? defaultNote.id;
    }

    setNotes(nextNotes);
    setActiveId(nextActiveId);
    setSearch(nextSearch);
    setTagFilter(nextTagFilter);
    setShowPinnedOnly(nextShowPinnedOnly);
    setPreviewMode(nextPreviewMode);
    setFocusMode(nextFocusMode);
    setStatus(nextStatus);
    setIsSessionHydrated(true);
  }, [
    defaultNote,
    legacyStorageKey,
    legacyStorageKeyV2,
    storageKey,
    toolSession.isReady,
    toolSession.sessionId,
    uiStateKey,
  ]);

  useEffect(() => {
    if (!toolSession.isReady || !isSessionHydrated) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(notes));
    } catch {
      // Ignore storage failures.
    }
  }, [isSessionHydrated, notes, storageKey, toolSession.isReady]);

  useEffect(() => {
    if (!toolSession.isReady || !isSessionHydrated) return;
    try {
      localStorage.setItem(
        uiStateKey,
        JSON.stringify({
          activeId,
          search,
          tagFilter,
          showPinnedOnly,
          previewMode,
          focusMode,
        }),
      );
    } catch {
      // Ignore storage failures.
    }
  }, [
    activeId,
    focusMode,
    isSessionHydrated,
    previewMode,
    search,
    showPinnedOnly,
    tagFilter,
    toolSession.isReady,
    uiStateKey,
  ]);

  useEffect(() => {
    if (notes.some((note) => note.id === activeId)) return;
    setActiveId(notes[0]?.id ?? defaultNote.id);
  }, [activeId, defaultNote.id, notes]);

  const activeNote = useMemo(
    () => notes.find((note) => note.id === activeId) ?? notes[0] ?? null,
    [activeId, notes],
  );

  const allTags = useMemo(() => {
    const set = new Set<string>();
    notes.forEach((note) => {
      note.tags.forEach((tag) => set.add(tag));
    });
    return [...set].sort((left, right) => left.localeCompare(right));
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return [...notes]
      .filter((note) => {
        if (showPinnedOnly && !note.pinned) return false;
        if (tagFilter !== "all" && !note.tags.includes(tagFilter)) return false;
        if (!needle) return true;
        return (
          note.title.toLowerCase().includes(needle) ||
          note.content.toLowerCase().includes(needle) ||
          note.tags.some((tag) => tag.toLowerCase().includes(needle))
        );
      })
      .sort((left, right) => {
        if (left.pinned !== right.pinned) return left.pinned ? -1 : 1;
        return right.updatedAt - left.updatedAt;
      });
  }, [notes, search, showPinnedOnly, tagFilter]);

  const updateActiveNote = useCallback((patch: Partial<NoteItem>) => {
    if (!activeNote) return;
    setNotes((current) =>
      current.map((note) =>
        note.id === activeNote.id ? { ...note, ...patch, updatedAt: Date.now() } : note,
      ),
    );
  }, [activeNote]);

  const createNoteFromTemplate = useCallback((template?: NoteTemplate) => {
    const note = createNote(template?.title ?? `New note ${notes.length + 1}`, template?.content ?? "");
    setNotes((current) => [note, ...current]);
    setActiveId(note.id);
    setStatus(template ? `Created note from ${template.label} template.` : "Created a new note.");
    trackEvent("notes_create", { template: template?.id ?? "blank" });
  }, [notes.length]);

  const exportActiveNote = useCallback(() => {
    if (!activeNote) return;
    downloadTextFile(
      `${(activeNote.title || "note").replace(/[^\w.-]+/g, "-").toLowerCase()}.md`,
      activeNote.content,
    );
    setStatus("Exported note as Markdown.");
  }, [activeNote]);

  const exportWorkspace = useCallback(() => {
    downloadTextFile(
      `notes-workspace-${toolSession.sessionId}.json`,
      JSON.stringify(
        {
          version: 4,
          sessionId: toolSession.sessionId,
          exportedAt: new Date().toISOString(),
          notes,
        },
        null,
        2,
      ),
      "application/json;charset=utf-8;",
    );
    setStatus("Exported notebook workspace JSON.");
  }, [notes, toolSession.sessionId]);

  const applyFormatting = useCallback((action: MarkdownFormatAction) => {
    if (!activeNote || !editorRef.current) return;
    const textarea = editorRef.current;
    const result = applyMarkdownFormatting(
      activeNote.content,
      textarea.selectionStart ?? 0,
      textarea.selectionEnd ?? 0,
      action,
    );
    updateActiveNote({ content: result.value });
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(result.nextStart, result.nextEnd);
    });
  }, [activeNote, updateActiveNote]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const useMod = event.ctrlKey || event.metaKey;
      if (!useMod) return;
      const key = event.key.toLowerCase();
      if (key === "b") {
        event.preventDefault();
        applyFormatting("bold");
      } else if (key === "i") {
        event.preventDefault();
        applyFormatting("italic");
      } else if (key === "k") {
        event.preventDefault();
        applyFormatting("link");
      } else if (key === "s") {
        event.preventDefault();
        exportActiveNote();
      } else if (event.shiftKey && key === "n") {
        event.preventDefault();
        createNoteFromTemplate();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [applyFormatting, createNoteFromTemplate, exportActiveNote]);

  const activeWordCount = countWords(activeNote?.content ?? "");
  const activeCharCount = activeNote?.content.length ?? 0;
  const readingMinutes = Math.max(1, Math.ceil(activeWordCount / 220));
  const renderedPreview = useMemo(
    () => markdownToHtml(activeNote?.content ?? ""),
    [activeNote?.content],
  );

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={Type}
        title="Notes pad"
        subtitle="Write in markdown with shortcuts, smart templates, shareable links, and instant previews."
      />
      <ToolSessionControls
        sessionId={toolSession.sessionId}
        sessionLabel={toolSession.sessionLabel}
        sessions={toolSession.sessions}
        description="Each notebook session is saved locally and linked to this /productivity-tools URL."
        onSelectSession={(nextSessionId) => {
          toolSession.selectSession(nextSessionId);
          setStatus("Switched notebook session.");
        }}
        onCreateSession={() => {
          toolSession.createSession();
          setStatus("Created a new notebook session.");
        }}
        onRenameSession={(nextLabel) => toolSession.renameSession(nextLabel)}
      />
      <div className="button-row">
        <button
          className="action-button"
          type="button"
          onClick={() => createNoteFromTemplate()}
        >
          New note (Ctrl/Cmd+Shift+N)
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            if (!activeNote) return;
            const duplicate: NoteItem = {
              ...activeNote,
              id: crypto.randomUUID(),
              title: `${activeNote.title} (copy)`,
              updatedAt: Date.now(),
            };
            setNotes((current) => [duplicate, ...current]);
            setActiveId(duplicate.id);
            setStatus("Duplicated active note.");
          }}
          disabled={!activeNote}
        >
          Duplicate
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => updateActiveNote({ pinned: !(activeNote?.pinned ?? false) })}
          disabled={!activeNote}
        >
          {activeNote?.pinned ? "Unpin" : "Pin"}
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            if (!activeNote) return;
            setNotes((current) => {
              const next = current.filter((note) => note.id !== activeNote.id);
              if (next.length === 0) {
                const replacement = createNote("Untitled note");
                setActiveId(replacement.id);
                setStatus("Deleted note and created a new empty note.");
                return [replacement];
              }
              setActiveId(next[0].id);
              setStatus("Deleted note.");
              return next;
            });
          }}
          disabled={!activeNote}
        >
          Delete
        </button>
        <button className="action-button secondary" type="button" onClick={() => setFocusMode((current) => !current)}>
          {focusMode ? "Exit focus mode" : "Focus mode"}
        </button>
      </div>
      <div className="preset-row">
        <span className="supporting-text">Quick starts:</span>
        {NOTE_TEMPLATES.map((template) => (
          <button
            key={template.id}
            className="chip-button"
            type="button"
            onClick={() => createNoteFromTemplate(template)}
          >
            {template.label}
          </button>
        ))}
      </div>
      <div className="field-grid">
        <label className="field">
          <span>Search notes</span>
          <input
            type="text"
            value={search}
            placeholder="Search title or content..."
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Filter by tag</span>
          <select value={tagFilter} onChange={(event) => setTagFilter(event.target.value)}>
            <option value="all">All tags</option>
            {allTags.map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </select>
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={showPinnedOnly}
            onChange={(event) => setShowPinnedOnly(event.target.checked)}
          />
          Pinned only
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={previewMode}
            onChange={(event) => setPreviewMode(event.target.checked)}
          />
          Markdown preview
        </label>
      </div>
      {status ? <p className="supporting-text">{status}</p> : null}
      <div className={`split-panel${focusMode ? " notes-focus" : ""}`}>
        <div className="mini-panel notes-list-panel">
          <h3>Notes</h3>
          <ul className="plain-list">
            {filteredNotes.map((note) => (
              <li key={note.id}>
                <button
                  className="chip-button"
                  type="button"
                  onClick={() => setActiveId(note.id)}
                  aria-pressed={note.id === activeId}
                >
                  {note.title}
                </button>
                <div className="chip-list">
                  {note.pinned ? <span className="status-badge info">Pinned</span> : null}
                  {note.tags.map((tag) => (
                    <span key={`${note.id}-${tag}`} className="chip">
                      {tag}
                    </span>
                  ))}
                </div>
                <p className="supporting-text">{new Date(note.updatedAt).toLocaleString("en-US")}</p>
              </li>
            ))}
          </ul>
        </div>
        <div className="notes-editor">
          {activeNote ? (
            <>
              <label className="field">
                <span>Note title</span>
                <input
                  type="text"
                  value={activeNote.title}
                  onChange={(event) => updateActiveNote({ title: event.target.value })}
                />
              </label>
              <label className="field">
                <span>Tags (comma separated)</span>
                <input
                  type="text"
                  value={activeNote.tags.join(", ")}
                  placeholder="ideas, planning, urgent"
                  onChange={(event) => updateActiveNote({ tags: parseTagsFromInput(event.target.value) })}
                />
              </label>
              <div className="notes-toolbar" role="toolbar" aria-label="Markdown formatting shortcuts">
                <button className="chip-button" type="button" onClick={() => applyFormatting("heading")}>
                  H2
                </button>
                <button className="chip-button" type="button" onClick={() => applyFormatting("bold")}>
                  Bold
                </button>
                <button className="chip-button" type="button" onClick={() => applyFormatting("italic")}>
                  Italic
                </button>
                <button className="chip-button" type="button" onClick={() => applyFormatting("link")}>
                  Link
                </button>
                <button className="chip-button" type="button" onClick={() => applyFormatting("quote")}>
                  Quote
                </button>
                <button className="chip-button" type="button" onClick={() => applyFormatting("bullet-list")}>
                  List
                </button>
                <button className="chip-button" type="button" onClick={() => applyFormatting("check-list")}>
                  Checklist
                </button>
                <button className="chip-button" type="button" onClick={() => applyFormatting("inline-code")}>
                  Inline code
                </button>
                <button className="chip-button" type="button" onClick={() => applyFormatting("code-block")}>
                  Code block
                </button>
                <button className="chip-button" type="button" onClick={() => applyFormatting("date-stamp")}>
                  Timestamp
                </button>
              </div>
              <label className="field">
                <span>Your note (autosaved locally, markdown supported)</span>
                <textarea
                  ref={editorRef}
                  value={activeNote.content}
                  onChange={(event) => updateActiveNote({ content: event.target.value })}
                  rows={16}
                />
              </label>
            </>
          ) : (
            <p className="supporting-text">Select a note to begin editing.</p>
          )}
        </div>
      </div>
      {previewMode && activeNote ? (
        <div className="preview">
          <h3>Preview</h3>
          <div className="preview-box" dangerouslySetInnerHTML={{ __html: renderedPreview }} />
        </div>
      ) : null}
      <div className="button-row">
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            const ok = await copyTextToClipboard(activeNote?.content ?? "");
            setStatus(ok ? "Note content copied." : "Nothing to copy.");
          }}
          disabled={!activeNote}
        >
          <Copy size={15} />
          Copy note
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={exportActiveNote}
          disabled={!activeNote}
        >
          <Download size={15} />
          Export .md (Ctrl/Cmd+S)
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => importRef.current?.click()}
        >
          <Plus size={15} />
          Import text
        </button>
        <button className="action-button secondary" type="button" onClick={exportWorkspace}>
          <Download size={15} />
          Export workspace JSON
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => workspaceImportRef.current?.click()}
        >
          <Plus size={15} />
          Import workspace JSON
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            if (!activeNote) return;
            const payload = encodeBase64Url(
              JSON.stringify({
                title: activeNote.title,
                content: activeNote.content,
                tags: activeNote.tags,
              }),
            );
            if (payload.length > 3500) {
              setStatus("This note is too large for URL sharing. Export it instead.");
              return;
            }
            const url = new URL(window.location.href);
            url.searchParams.set("noteShare", payload);
            const copied = await copyTextToClipboard(url.toString());
            setStatus(copied ? "Shareable link copied." : "Could not copy share link.");
          }}
          disabled={!activeNote}
        >
          <Share2 size={15} />
          Copy share link
        </button>
        <input
          ref={importRef}
          type="file"
          hidden
          accept=".txt,.md,text/plain,text/markdown"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            try {
              const content = await file.text();
              const title = file.name.replace(/\.[^/.]+$/, "");
              const imported = createNote(title || `Imported note ${notes.length + 1}`, content);
              setNotes((current) => [imported, ...current]);
              setActiveId(imported.id);
              setStatus("Imported note from file.");
            } catch {
              setStatus("Could not import this file.");
            } finally {
              event.target.value = "";
            }
          }}
        />
        <input
          ref={workspaceImportRef}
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
                : Array.isArray((payload as { notes?: unknown[] }).notes)
                  ? ((payload as { notes: unknown[] }).notes ?? [])
                  : [];
              const normalized = source
                .map((entry) => sanitizeStoredNote(entry))
                .filter((entry): entry is NoteItem => Boolean(entry));
              if (!normalized.length) throw new Error("Empty");
              setNotes(normalized);
              setActiveId(normalized[0].id);
              setStatus(`Imported notebook workspace with ${normalized.length} note${normalized.length === 1 ? "" : "s"}.`);
            } catch {
              setStatus("Could not import notebook JSON.");
            } finally {
              event.target.value = "";
            }
          }}
        />
      </div>
      <ResultList
        rows={[
          { label: "Session", value: toolSession.sessionLabel },
          { label: "Total notes", value: formatNumericValue(notes.length) },
          { label: "Pinned notes", value: formatNumericValue(notes.filter((note) => note.pinned).length) },
          { label: "Words in active note", value: formatNumericValue(activeWordCount) },
          { label: "Characters in active note", value: formatNumericValue(activeCharCount) },
          { label: "Estimated reading time", value: `${readingMinutes} min` },
          { label: "Last edited", value: activeNote ? new Date(activeNote.updatedAt).toLocaleString("en-US") : "-" },
        ]}
      />
      <p className="supporting-text">
        Notes are kept locally in this browser session workspace unless you export or share them. Shortcuts: Ctrl/Cmd+B,
        I, K, S and Ctrl/Cmd+Shift+N.
      </p>
    </section>
  );
}
