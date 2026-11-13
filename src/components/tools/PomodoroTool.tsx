"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Bell,
  BellOff,
  MonitorUp,
  RefreshCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  trackEvent,
} from "@/lib/analytics";
import {
  ResultList,
  TOOL_SESSION_DEFAULT_ID,
  ToolHeading,
  ToolSessionControls,
  formatNumericValue,
  useToolSession,
} from "./shared";

export function PomodoroTool() {
  type PomodoroMode = "focus" | "short-break" | "long-break";
  type PomodoroStats = {
    dateKey: string;
    completedFocusSessions: number;
    focusMinutes: number;
    completedBreaks: number;
    breakMinutes: number;
  };
  type PomodoroRuntimeState = {
    mode?: PomodoroMode;
    secondsLeft?: number;
    running?: boolean;
    completedFocusInCycle?: number;
    currentTask?: string;
    needsAttention?: boolean;
    snapshotAt?: number;
  };

  const toolSession = useToolSession({
    toolKey: "pomodoro",
    defaultSessionLabel: "Focus session",
    newSessionPrefix: "focus",
  });
  const settingsKey = toolSession.storageKey("utiliora-pomodoro-settings-v4");
  const statsKey = toolSession.storageKey("utiliora-pomodoro-stats-v3");
  const runtimeKey = toolSession.storageKey("utiliora-pomodoro-runtime-v1");
  const legacySettingsKey = "utiliora-pomodoro-settings-v3";
  const legacyStatsKey = "utiliora-pomodoro-stats-v2";
  const todayKey = new Date().toISOString().slice(0, 10);
  const popupRef = useRef<Window | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const skipPausedResetRef = useRef(true);
  const [isSessionHydrated, setIsSessionHydrated] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | "unsupported">(
    "unsupported",
  );

  const [focusMinutes, setFocusMinutes] = useState(25);
  const [shortBreakMinutes, setShortBreakMinutes] = useState(5);
  const [longBreakMinutes, setLongBreakMinutes] = useState(15);
  const [sessionsBeforeLongBreak, setSessionsBeforeLongBreak] = useState(4);
  const [autoStartBreaks, setAutoStartBreaks] = useState(false);
  const [autoStartFocus, setAutoStartFocus] = useState(false);
  const [enableSystemNotifications, setEnableSystemNotifications] = useState(false);
  const [enableSoundAlerts, setEnableSoundAlerts] = useState(true);
  const [enableWarnings, setEnableWarnings] = useState(true);
  const [warningSeconds, setWarningSeconds] = useState(60);
  const [keepScreenAwake, setKeepScreenAwake] = useState(false);
  const [showMiniWindow, setShowMiniWindow] = useState(false);
  const [needsAttention, setNeedsAttention] = useState(false);
  const [mode, setMode] = useState<PomodoroMode>("focus");
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [completedFocusInCycle, setCompletedFocusInCycle] = useState(0);
  const [currentTask, setCurrentTask] = useState("");
  const [status, setStatus] = useState("Ready to focus.");
  const [stats, setStats] = useState<PomodoroStats>({
    dateKey: todayKey,
    completedFocusSessions: 0,
    focusMinutes: 0,
    completedBreaks: 0,
    breakMinutes: 0,
  });

  const durationForMode = useCallback(
    (targetMode: PomodoroMode): number => {
      if (targetMode === "focus") return focusMinutes;
      if (targetMode === "short-break") return shortBreakMinutes;
      return longBreakMinutes;
    },
    [focusMinutes, longBreakMinutes, shortBreakMinutes],
  );

  const totalPhaseSeconds = useMemo(() => Math.max(1, durationForMode(mode) * 60), [durationForMode, mode]);
  const progressPercent = Math.min(100, Math.max(0, ((totalPhaseSeconds - secondsLeft) / totalPhaseSeconds) * 100));
  const secondsElapsed = Math.max(0, totalPhaseSeconds - secondsLeft);

  const ensureAudioContext = useCallback(() => {
    if (audioContextRef.current) return audioContextRef.current;
    const ContextCtor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!ContextCtor) return null;
    const next = new ContextCtor();
    audioContextRef.current = next;
    return next;
  }, []);

  const playBeepPattern = useCallback(
    (kind: "warning" | "complete") => {
      if (!enableSoundAlerts) return;
      const context = ensureAudioContext();
      if (!context) return;
      const start = context.currentTime + 0.02;
      const beeps =
        kind === "warning"
          ? [
              { frequency: 660, offset: 0, duration: 0.12 },
              { frequency: 780, offset: 0.16, duration: 0.12 },
            ]
          : [
              { frequency: 523, offset: 0, duration: 0.14 },
              { frequency: 659, offset: 0.16, duration: 0.14 },
              { frequency: 784, offset: 0.32, duration: 0.14 },
            ];

      beeps.forEach((beep) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = beep.frequency;
        gain.gain.setValueAtTime(0.0001, start + beep.offset);
        gain.gain.exponentialRampToValueAtTime(0.06, start + beep.offset + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + beep.offset + beep.duration);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(start + beep.offset);
        oscillator.stop(start + beep.offset + beep.duration + 0.03);
      });
    },
    [enableSoundAlerts, ensureAudioContext],
  );

  const pushSystemNotification = useCallback(
    (title: string, body: string, requireInteraction = false) => {
      if (!enableSystemNotifications) return;
      if (!("Notification" in window)) return;
      if (Notification.permission !== "granted") return;
      const notification = new Notification(title, {
        body,
        tag: "utiliora-pomodoro",
        requireInteraction,
      });
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
    },
    [enableSystemNotifications],
  );

  const releaseWakeLock = useCallback(async () => {
    if (!wakeLockRef.current) return;
    try {
      await wakeLockRef.current.release();
    } catch {
      // Ignore wake lock release failures.
    } finally {
      wakeLockRef.current = null;
    }
  }, []);

  const openMiniWindow = useCallback(() => {
    const popup = window.open("", "utiliora-pomodoro-mini", "noopener,noreferrer,width=320,height=240");
    if (!popup) {
      setStatus("Enable popups to open mini timer window.");
      return false;
    }
    popup.document.open();
    popup.document.write(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Pomodoro Mini Timer</title>
  <style>
    body {
      margin: 0;
      font-family: "Segoe UI", Arial, sans-serif;
      background: #f7fafc;
      color: #1a1f27;
      padding: 16px;
      display: grid;
      gap: 10px;
    }
    .mode { color: #445569; font-weight: 600; font-size: 14px; }
    .time { font-size: 42px; font-weight: 700; line-height: 1; font-family: Consolas, monospace; }
    .task { color: #445569; min-height: 18px; }
    .bar { width: 100%; height: 9px; border-radius: 999px; overflow: hidden; border: 1px solid #c8d2df; background: #e8eef5; }
    .bar > span { display: block; height: 100%; width: 0%; background: linear-gradient(90deg, #1f6ad8, #1c4ca4); }
  </style>
</head>
<body>
  <div class="mode" id="mini-mode">Focus</div>
  <div class="time" id="mini-time">00:00</div>
  <div class="task" id="mini-task"></div>
  <div class="bar"><span id="mini-progress"></span></div>
</body>
</html>`);
    popup.document.close();
    popupRef.current = popup;
    setStatus("Mini timer opened. Keep it above other windows if your OS allows.");
    return true;
  }, []);

  const updateMiniWindow = useCallback(
    (modeLabel: string, mm: string, ss: string) => {
      const popup = popupRef.current;
      if (!popup || popup.closed) return;
      const modeNode = popup.document.getElementById("mini-mode");
      const timeNode = popup.document.getElementById("mini-time");
      const taskNode = popup.document.getElementById("mini-task");
      const progressNode = popup.document.getElementById("mini-progress");
      if (modeNode) modeNode.textContent = `${modeLabel} ${running ? "(running)" : "(paused)"}`;
      if (timeNode) timeNode.textContent = `${mm}:${ss}`;
      if (taskNode) taskNode.textContent = currentTask.trim() ? `Task: ${currentTask.trim()}` : "Task: none";
      if (progressNode) (progressNode as HTMLElement).style.width = `${progressPercent}%`;
    },
    [currentTask, progressPercent, running],
  );

  useEffect(() => {
    if (!toolSession.isReady) return;
    setIsSessionHydrated(false);

    const clampInteger = (value: unknown, min: number, max: number, fallback: number): number => {
      const numeric = Number(value);
      if (!Number.isFinite(numeric)) return fallback;
      return Math.max(min, Math.min(max, Math.round(numeric)));
    };

    let nextFocusMinutes = 25;
    let nextShortBreakMinutes = 5;
    let nextLongBreakMinutes = 15;
    let nextSessionsBeforeLongBreak = 4;
    let nextAutoStartBreaks = false;
    let nextAutoStartFocus = false;
    let nextEnableSystemNotifications = false;
    let nextEnableSoundAlerts = true;
    let nextEnableWarnings = true;
    let nextWarningSeconds = 60;
    let nextKeepScreenAwake = false;
    let nextMode: PomodoroMode = "focus";
    let nextSecondsLeft = nextFocusMinutes * 60;
    let nextRunning = false;
    let nextCompletedFocusInCycle = 0;
    let nextCurrentTask = "";
    let nextNeedsAttention = false;
    let nextStatus = "Ready to focus.";
    let nextStats: PomodoroStats = {
      dateKey: todayKey,
      completedFocusSessions: 0,
      focusMinutes: 0,
      completedBreaks: 0,
      breakMinutes: 0,
    };

    const durationForLoadedMode = (targetMode: PomodoroMode): number => {
      if (targetMode === "focus") return nextFocusMinutes;
      if (targetMode === "short-break") return nextShortBreakMinutes;
      return nextLongBreakMinutes;
    };

    try {
      const rawSettings =
        localStorage.getItem(settingsKey) ??
        (toolSession.sessionId === TOOL_SESSION_DEFAULT_ID ? localStorage.getItem(legacySettingsKey) : null);
      if (rawSettings) {
        const parsed = JSON.parse(rawSettings) as {
          focusMinutes?: number;
          shortBreakMinutes?: number;
          longBreakMinutes?: number;
          sessionsBeforeLongBreak?: number;
          autoStartBreaks?: boolean;
          autoStartFocus?: boolean;
          enableSystemNotifications?: boolean;
          enableSoundAlerts?: boolean;
          enableWarnings?: boolean;
          warningSeconds?: number;
          keepScreenAwake?: boolean;
        };
        nextFocusMinutes = clampInteger(parsed.focusMinutes, 10, 90, nextFocusMinutes);
        nextShortBreakMinutes = clampInteger(parsed.shortBreakMinutes, 3, 30, nextShortBreakMinutes);
        nextLongBreakMinutes = clampInteger(parsed.longBreakMinutes, 10, 45, nextLongBreakMinutes);
        nextSessionsBeforeLongBreak = clampInteger(parsed.sessionsBeforeLongBreak, 2, 8, nextSessionsBeforeLongBreak);
        nextAutoStartBreaks = Boolean(parsed.autoStartBreaks);
        nextAutoStartFocus = Boolean(parsed.autoStartFocus);
        nextEnableSystemNotifications = Boolean(parsed.enableSystemNotifications);
        nextEnableSoundAlerts = parsed.enableSoundAlerts ?? nextEnableSoundAlerts;
        nextEnableWarnings = parsed.enableWarnings ?? nextEnableWarnings;
        nextWarningSeconds = clampInteger(parsed.warningSeconds, 10, 300, nextWarningSeconds);
        nextKeepScreenAwake = Boolean(parsed.keepScreenAwake);
      }

      const rawStats =
        localStorage.getItem(statsKey) ??
        (toolSession.sessionId === TOOL_SESSION_DEFAULT_ID ? localStorage.getItem(legacyStatsKey) : null);
      if (rawStats) {
        const parsedStats = JSON.parse(rawStats) as Partial<PomodoroStats>;
        if (parsedStats.dateKey === todayKey) {
          nextStats = {
            dateKey: todayKey,
            completedFocusSessions: Math.max(0, Math.round(parsedStats.completedFocusSessions ?? 0)),
            focusMinutes: Math.max(0, Math.round(parsedStats.focusMinutes ?? 0)),
            completedBreaks: Math.max(0, Math.round(parsedStats.completedBreaks ?? 0)),
            breakMinutes: Math.max(0, Math.round(parsedStats.breakMinutes ?? 0)),
          };
        }
      }

      const rawRuntime = localStorage.getItem(runtimeKey);
      if (rawRuntime) {
        const parsedRuntime = JSON.parse(rawRuntime) as PomodoroRuntimeState;
        if (parsedRuntime.mode === "focus" || parsedRuntime.mode === "short-break" || parsedRuntime.mode === "long-break") {
          nextMode = parsedRuntime.mode;
        }
        const phaseMaxSeconds = Math.max(1, durationForLoadedMode(nextMode) * 60);
        const rawSeconds = clampInteger(parsedRuntime.secondsLeft, 0, phaseMaxSeconds, phaseMaxSeconds);
        let recoveredSeconds = rawSeconds;
        if (parsedRuntime.running && typeof parsedRuntime.snapshotAt === "number") {
          const elapsedSeconds = Math.max(0, Math.floor((Date.now() - parsedRuntime.snapshotAt) / 1000));
          recoveredSeconds = Math.max(0, rawSeconds - elapsedSeconds);
          if (elapsedSeconds > 0) {
            nextStatus =
              recoveredSeconds > 0
                ? "Recovered your running timer session."
                : "Recovered timer reached the end while you were away.";
          }
        }
        nextSecondsLeft = recoveredSeconds;
        nextRunning = Boolean(parsedRuntime.running) && recoveredSeconds > 0;
        nextCompletedFocusInCycle = Math.max(0, clampInteger(parsedRuntime.completedFocusInCycle, 0, 500, 0));
        nextCurrentTask = typeof parsedRuntime.currentTask === "string" ? parsedRuntime.currentTask.slice(0, 200) : "";
        nextNeedsAttention = Boolean(parsedRuntime.needsAttention) || (Boolean(parsedRuntime.running) && recoveredSeconds === 0);
      } else {
        nextSecondsLeft = durationForLoadedMode(nextMode) * 60;
      }
    } catch {
      // Ignore malformed local data.
    }

    setFocusMinutes(nextFocusMinutes);
    setShortBreakMinutes(nextShortBreakMinutes);
    setLongBreakMinutes(nextLongBreakMinutes);
    setSessionsBeforeLongBreak(nextSessionsBeforeLongBreak);
    setAutoStartBreaks(nextAutoStartBreaks);
    setAutoStartFocus(nextAutoStartFocus);
    setEnableSystemNotifications(nextEnableSystemNotifications);
    setEnableSoundAlerts(nextEnableSoundAlerts);
    setEnableWarnings(nextEnableWarnings);
    setWarningSeconds(nextWarningSeconds);
    setKeepScreenAwake(nextKeepScreenAwake);
    setMode(nextMode);
    setSecondsLeft(nextSecondsLeft);
    setRunning(nextRunning);
    setCompletedFocusInCycle(nextCompletedFocusInCycle);
    setCurrentTask(nextCurrentTask);
    setNeedsAttention(nextNeedsAttention);
    setStatus(nextStatus);
    setStats(nextStats);
    skipPausedResetRef.current = true;

    if ("Notification" in window) {
      setNotificationPermission(Notification.permission);
    }
    setIsSessionHydrated(true);
  }, [
    legacySettingsKey,
    legacyStatsKey,
    runtimeKey,
    settingsKey,
    statsKey,
    todayKey,
    toolSession.isReady,
    toolSession.sessionId,
  ]);

  useEffect(() => {
    if (!toolSession.isReady || !isSessionHydrated) return;
    try {
      localStorage.setItem(
        settingsKey,
        JSON.stringify({
          focusMinutes,
          shortBreakMinutes,
          longBreakMinutes,
          sessionsBeforeLongBreak,
          autoStartBreaks,
          autoStartFocus,
          enableSystemNotifications,
          enableSoundAlerts,
          enableWarnings,
          warningSeconds,
          keepScreenAwake,
        }),
      );
    } catch {
      // Ignore storage failures.
    }
  }, [
    autoStartBreaks,
    autoStartFocus,
    focusMinutes,
    isSessionHydrated,
    keepScreenAwake,
    longBreakMinutes,
    sessionsBeforeLongBreak,
    settingsKey,
    shortBreakMinutes,
    toolSession.isReady,
    enableSystemNotifications,
    enableSoundAlerts,
    enableWarnings,
    warningSeconds,
  ]);

  useEffect(() => {
    if (!toolSession.isReady || !isSessionHydrated) return;
    try {
      localStorage.setItem(statsKey, JSON.stringify(stats));
    } catch {
      // Ignore storage failures.
    }
  }, [isSessionHydrated, stats, statsKey, toolSession.isReady]);

  useEffect(() => {
    if (!toolSession.isReady || !isSessionHydrated) return;
    try {
      localStorage.setItem(
        runtimeKey,
        JSON.stringify({
          mode,
          secondsLeft: Math.max(0, Math.round(secondsLeft)),
          running,
          completedFocusInCycle,
          currentTask: currentTask.slice(0, 200),
          needsAttention,
          snapshotAt: Date.now(),
        } satisfies PomodoroRuntimeState),
      );
    } catch {
      // Ignore storage failures.
    }
  }, [
    completedFocusInCycle,
    currentTask,
    isSessionHydrated,
    mode,
    needsAttention,
    running,
    runtimeKey,
    secondsLeft,
    toolSession.isReady,
  ]);

  useEffect(() => {
    if (!isSessionHydrated || running) return;
    if (skipPausedResetRef.current) {
      skipPausedResetRef.current = false;
      return;
    }
    setSecondsLeft(durationForMode(mode) * 60);
  }, [durationForMode, isSessionHydrated, mode, running]);

  useEffect(() => {
    if (!running) return;
    if (secondsLeft <= 0) return;
    const timer = window.setTimeout(() => setSecondsLeft((current) => Math.max(0, current - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [running, secondsLeft]);

  useEffect(() => {
    if (!keepScreenAwake || !running) {
      void releaseWakeLock();
      return;
    }
    const nav = navigator as Navigator & {
      wakeLock?: { request(type: "screen"): Promise<{ release(): Promise<void> }> };
    };
    if (!nav.wakeLock?.request) return;
    let cancelled = false;
    nav.wakeLock
      .request("screen")
      .then((sentinel) => {
        if (cancelled) {
          void sentinel.release();
          return;
        }
        wakeLockRef.current = sentinel;
      })
      .catch(() => {
        setStatus("Wake lock request blocked. Keep this tab in foreground.");
      });
    return () => {
      cancelled = true;
      void releaseWakeLock();
    };
  }, [keepScreenAwake, releaseWakeLock, running]);

  useEffect(() => {
    const baseTitle = "Utiliora";
    const modeLabel = mode === "focus" ? "Focus" : mode === "short-break" ? "Short Break" : "Long Break";
    const mm = Math.floor(secondsLeft / 60)
      .toString()
      .padStart(2, "0");
    const ss = (secondsLeft % 60).toString().padStart(2, "0");
    document.title = needsAttention ? `Time up - ${modeLabel} | ${baseTitle}` : `${mm}:${ss} ${modeLabel} | ${baseTitle}`;
    return () => {
      document.title = baseTitle;
    };
  }, [mode, needsAttention, secondsLeft]);

  useEffect(() => {
    if (!showMiniWindow) {
      if (popupRef.current && !popupRef.current.closed) popupRef.current.close();
      popupRef.current = null;
      return;
    }
    if (!popupRef.current || popupRef.current.closed) {
      const opened = openMiniWindow();
      if (!opened) {
        setShowMiniWindow(false);
      }
    }
  }, [openMiniWindow, showMiniWindow]);

  const completePhase = useCallback(() => {
    setRunning(false);
    setNeedsAttention(true);
    if (mode === "focus") {
      const nextCount = completedFocusInCycle + 1;
      const nextMode: PomodoroMode = nextCount % sessionsBeforeLongBreak === 0 ? "long-break" : "short-break";
      const focusMinutesCompleted = durationForMode("focus");
      setCompletedFocusInCycle(nextCount);
      setMode(nextMode);
      setSecondsLeft(durationForMode(nextMode) * 60);
      setRunning(autoStartBreaks);
      playBeepPattern("complete");
      setStatus(
        nextMode === "long-break"
          ? "Focus complete. Long break started."
          : "Focus complete. Short break started.",
      );
      pushSystemNotification(
        "Focus session completed",
        nextMode === "long-break"
          ? "Time for a long break."
          : "Time for a short break.",
        true,
      );
      setStats((current) => {
        const safeCurrent =
          current.dateKey === todayKey
            ? current
            : { dateKey: todayKey, completedFocusSessions: 0, focusMinutes: 0, completedBreaks: 0, breakMinutes: 0 };
        return {
          ...safeCurrent,
          completedFocusSessions: safeCurrent.completedFocusSessions + 1,
          focusMinutes: safeCurrent.focusMinutes + focusMinutesCompleted,
        };
      });
    } else {
      setMode("focus");
      setSecondsLeft(durationForMode("focus") * 60);
      setRunning(autoStartFocus);
      playBeepPattern("complete");
      setStatus("Break complete. Back to focus.");
      pushSystemNotification("Break complete", "Back to focus mode.", true);
      setStats((current) => {
        const safeCurrent =
          current.dateKey === todayKey
            ? current
            : { dateKey: todayKey, completedFocusSessions: 0, focusMinutes: 0, completedBreaks: 0, breakMinutes: 0 };
        return {
          ...safeCurrent,
          completedBreaks: safeCurrent.completedBreaks + 1,
          breakMinutes: safeCurrent.breakMinutes + durationForMode(mode),
        };
      });
    }
  }, [
    autoStartBreaks,
    autoStartFocus,
    completedFocusInCycle,
    durationForMode,
    mode,
    playBeepPattern,
    pushSystemNotification,
    sessionsBeforeLongBreak,
    todayKey,
  ]);

  useEffect(() => {
    if (running && secondsLeft === 0) {
      completePhase();
      trackEvent("pomodoro_phase_complete", { mode });
    }
  }, [completePhase, mode, running, secondsLeft]);

  useEffect(() => {
    if (!running || !enableWarnings) return;
    if (secondsLeft !== warningSeconds) return;
    if (secondsLeft <= 0) return;
    const warningMessage = mode === "focus" ? "Focus session ending soon." : "Break ending soon.";
    setStatus(warningMessage);
    playBeepPattern("warning");
    pushSystemNotification(
      mode === "focus" ? "Focus warning" : "Break warning",
      `${Math.max(1, Math.round(warningSeconds / 60))} minute warning.`,
    );
  }, [enableWarnings, mode, playBeepPattern, pushSystemNotification, running, secondsLeft, warningSeconds]);

  useEffect(() => {
    const target = popupRef.current;
    if (!showMiniWindow || !target || target.closed) return;
    const modeLabel = mode === "focus" ? "Focus" : mode === "short-break" ? "Short Break" : "Long Break";
    const mm = Math.floor(secondsLeft / 60)
      .toString()
      .padStart(2, "0");
    const ss = (secondsLeft % 60).toString().padStart(2, "0");
    updateMiniWindow(modeLabel, mm, ss);
  }, [mode, secondsLeft, showMiniWindow, updateMiniWindow]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.code === "Space") {
        event.preventDefault();
        setRunning((current) => !current);
        setNeedsAttention(false);
      } else if (event.key.toLowerCase() === "s") {
        event.preventDefault();
        completePhase();
        setStatus("Skipped current phase.");
      } else if (event.key.toLowerCase() === "r") {
        event.preventDefault();
        setRunning(false);
        setMode("focus");
        setSecondsLeft(durationForMode("focus") * 60);
        setNeedsAttention(false);
        setStatus("Timer reset to focus phase.");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [completePhase, durationForMode]);

  useEffect(() => {
    return () => {
      if (popupRef.current && !popupRef.current.closed) popupRef.current.close();
      void releaseWakeLock();
      if (audioContextRef.current) {
        void audioContextRef.current.close();
        audioContextRef.current = null;
      }
    };
  }, [releaseWakeLock]);

  const modeLabel =
    mode === "focus" ? "Focus" : mode === "short-break" ? "Short Break" : "Long Break";

  const mm = Math.floor(secondsLeft / 60)
    .toString()
    .padStart(2, "0");
  const ss = (secondsLeft % 60).toString().padStart(2, "0");

  return (
    <section className="tool-surface">
      <ToolHeading
        icon={RefreshCw}
        title="Pomodoro timer"
        subtitle="Advanced focus timer with alerts, warning cues, wake lock, mini window mode, and keyboard shortcuts."
      />
      <ToolSessionControls
        sessionId={toolSession.sessionId}
        sessionLabel={toolSession.sessionLabel}
        sessions={toolSession.sessions}
        description="Each session is saved locally and pinned to this /productivity-tools URL."
        onSelectSession={(nextSessionId) => {
          toolSession.selectSession(nextSessionId);
          setStatus("Switched focus session.");
        }}
        onCreateSession={() => {
          toolSession.createSession();
          setStatus("Created a new focus session.");
        }}
        onRenameSession={(nextLabel) => toolSession.renameSession(nextLabel)}
      />
      <div className="preset-row">
        <span className="supporting-text">Presets:</span>
        <button
          className="chip-button"
          type="button"
          onClick={() => {
            setFocusMinutes(25);
            setShortBreakMinutes(5);
            setLongBreakMinutes(15);
            setSessionsBeforeLongBreak(4);
            setStatus("Applied classic Pomodoro preset.");
          }}
        >
          Classic 25/5
        </button>
        <button
          className="chip-button"
          type="button"
          onClick={() => {
            setFocusMinutes(50);
            setShortBreakMinutes(10);
            setLongBreakMinutes(20);
            setSessionsBeforeLongBreak(3);
            setStatus("Applied deep work preset.");
          }}
        >
          Deep Work 50/10
        </button>
        <button
          className="chip-button"
          type="button"
          onClick={() => {
            setFocusMinutes(90);
            setShortBreakMinutes(15);
            setLongBreakMinutes(25);
            setSessionsBeforeLongBreak(2);
            setStatus("Applied maker block preset.");
          }}
        >
          Maker 90/15
        </button>
      </div>
      <div className="field-grid">
        <label className="field">
          <span>Focus (minutes)</span>
          <input
            type="number"
            min={10}
            max={90}
            value={focusMinutes}
            onChange={(event) => setFocusMinutes(Math.max(10, Math.min(90, Number(event.target.value) || 25)))}
          />
        </label>
        <label className="field">
          <span>Short break (minutes)</span>
          <input
            type="number"
            min={3}
            max={30}
            value={shortBreakMinutes}
            onChange={(event) =>
              setShortBreakMinutes(Math.max(3, Math.min(30, Number(event.target.value) || 5)))
            }
          />
        </label>
        <label className="field">
          <span>Long break (minutes)</span>
          <input
            type="number"
            min={10}
            max={45}
            value={longBreakMinutes}
            onChange={(event) =>
              setLongBreakMinutes(Math.max(10, Math.min(45, Number(event.target.value) || 15)))
            }
          />
        </label>
        <label className="field">
          <span>Sessions before long break</span>
          <input
            type="number"
            min={2}
            max={8}
            value={sessionsBeforeLongBreak}
            onChange={(event) =>
              setSessionsBeforeLongBreak(Math.max(2, Math.min(8, Number(event.target.value) || 4)))
            }
          />
        </label>
        <label className="field">
          <span>Warning before phase ends (seconds)</span>
          <input
            type="number"
            min={10}
            max={300}
            step={5}
            value={warningSeconds}
            onChange={(event) => setWarningSeconds(Math.max(10, Math.min(300, Number(event.target.value) || 60)))}
          />
        </label>
      </div>
      <label className="field">
        <span>Current focus task</span>
        <input
          type="text"
          value={currentTask}
          placeholder="What are you focusing on now?"
          onChange={(event) => setCurrentTask(event.target.value)}
        />
      </label>
      <div className="button-row">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={autoStartBreaks}
            onChange={(event) => setAutoStartBreaks(event.target.checked)}
          />
          Auto-start breaks
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={autoStartFocus}
            onChange={(event) => setAutoStartFocus(event.target.checked)}
          />
          Auto-start focus
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={enableWarnings}
            onChange={(event) => setEnableWarnings(event.target.checked)}
          />
          Warning alerts
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={enableSoundAlerts}
            onChange={(event) => setEnableSoundAlerts(event.target.checked)}
          />
          Sound alerts
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={keepScreenAwake}
            onChange={(event) => setKeepScreenAwake(event.target.checked)}
          />
          Keep screen awake
        </label>
      </div>
      <div className="button-row">
        <button
          className="action-button secondary"
          type="button"
          onClick={async () => {
            if (!("Notification" in window)) {
              setStatus("System notifications are not supported in this browser.");
              setNotificationPermission("unsupported");
              return;
            }
            const permission = await Notification.requestPermission();
            setNotificationPermission(permission);
            if (permission === "granted") {
              setEnableSystemNotifications(true);
              setStatus("System notifications enabled.");
            } else {
              setEnableSystemNotifications(false);
              setStatus("System notifications are blocked.");
            }
          }}
        >
          {notificationPermission === "granted" ? <Bell size={15} /> : <BellOff size={15} />}
          {notificationPermission === "granted" ? "Notifications ready" : "Enable notifications"}
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            const next = !showMiniWindow;
            setShowMiniWindow(next);
            if (!next) setStatus("Mini timer closed.");
          }}
        >
          <MonitorUp size={15} />
          {showMiniWindow ? "Close mini timer" : "Open mini timer"}
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            playBeepPattern("warning");
            setStatus("Played test alert sound.");
          }}
          disabled={!enableSoundAlerts}
        >
          {enableSoundAlerts ? <Volume2 size={15} /> : <VolumeX size={15} />}
          Test sound
        </button>
      </div>
      <div className="timer-value" aria-live="polite">
        {mm}:{ss}
      </div>
      <div className="progress-panel" aria-hidden>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
        </div>
      </div>
      <ResultList
        rows={[
          { label: "Session", value: toolSession.sessionLabel },
          { label: "Current phase", value: modeLabel },
          { label: "Task", value: currentTask.trim() || "No task set" },
          { label: "Progress", value: `${progressPercent.toFixed(0)}%` },
          { label: "Elapsed this phase", value: `${formatNumericValue(secondsElapsed)} sec` },
          { label: "Completed focus sessions today", value: formatNumericValue(stats.completedFocusSessions) },
          { label: "Focused minutes today", value: formatNumericValue(stats.focusMinutes) },
          { label: "Completed breaks today", value: formatNumericValue(stats.completedBreaks) },
          { label: "Break minutes today", value: formatNumericValue(stats.breakMinutes) },
          { label: "System notifications", value: notificationPermission },
          { label: "Wake lock", value: keepScreenAwake ? "Enabled" : "Disabled" },
        ]}
      />
      <div className="button-row">
        <span className="supporting-text">Jump to phase:</span>
        <button
          className="chip-button"
          type="button"
          onClick={() => {
            setRunning(false);
            setMode("focus");
            setSecondsLeft(durationForMode("focus") * 60);
            setNeedsAttention(false);
          }}
        >
          Focus
        </button>
        <button
          className="chip-button"
          type="button"
          onClick={() => {
            setRunning(false);
            setMode("short-break");
            setSecondsLeft(durationForMode("short-break") * 60);
            setNeedsAttention(false);
          }}
        >
          Short break
        </button>
        <button
          className="chip-button"
          type="button"
          onClick={() => {
            setRunning(false);
            setMode("long-break");
            setSecondsLeft(durationForMode("long-break") * 60);
            setNeedsAttention(false);
          }}
        >
          Long break
        </button>
      </div>
      <div className="button-row">
        <button
          className="action-button"
          type="button"
          onClick={() => {
            setRunning(true);
            setNeedsAttention(false);
            if (enableSoundAlerts) ensureAudioContext();
          }}
        >
          Start
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            setRunning(false);
            setNeedsAttention(false);
          }}
        >
          Pause
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            completePhase();
            setStatus("Skipped current phase.");
          }}
        >
          Skip phase (S)
        </button>
        <button
          className="action-button secondary"
          type="button"
          onClick={() => {
            setRunning(false);
            setMode("focus");
            setSecondsLeft(durationForMode("focus") * 60);
            setNeedsAttention(false);
            setStatus("Timer reset to focus phase.");
          }}
        >
          Reset (R)
        </button>
      </div>
      <p className="supporting-text">
        {status} Shortcuts: `Space` start/pause, `S` skip, `R` reset.
      </p>
      {needsAttention ? (
        <p className="status-badge warn">Timer needs attention. Next phase is ready.</p>
      ) : null}
    </section>
  );
}
