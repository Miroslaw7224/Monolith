// src/features/home/CockpitSections.tsx
import React, { useRef, useState } from "react";
import type {
  CockpitDto,
  DayEventDto,
  DeepWindowDto,
  QueueGroupDto,
  TopicDto,
} from "@/contexts/bc_cockpit/schemas";
import { projectKindLabel } from "@/src/i18n/projectKind";
import { EnergySwitch } from "./EnergySwitch";
import { InboxPanel } from "./InboxPanel";
import { QueueItemDialog } from "./QueueItemDialog";
import { OpenPrs } from "./OpenPrs";
import { ReviewRequests } from "./ReviewRequests";
import { WeekReview } from "./WeekReview";
import { briefLines, hhmm, meetingDayLabel, relativeDays, upcomingWindows } from "./cockpitFormat";
import { useT } from "@/src/i18n/useT";

type ApiFetch = (url: string, options?: RequestInit) => Promise<Response>;

function Line({ label, value }: { label: string; value: React.ReactNode }) {
  if (value === null || value === "") return null;
  return (
    <>
      <dt>{label}</dt>
      <dd title={typeof value === "string" ? value : undefined}>{value}</dd>
    </>
  );
}

type CopyState = "idle" | "ok" | "error";

function TopicCard({
  topic,
  lead,
  now,
  apiFetch,
  onOpenProject,
}: {
  topic: TopicDto;
  lead: boolean;
  now: Date;
  apiFetch: ApiFetch;
  onOpenProject: (id: string) => void;
}) {
  const t = useT();
  const [copy, setCopy] = useState<CopyState>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const copyContext = async () => {
    try {
      const res = await apiFetch(`/api/projects/${encodeURIComponent(topic.id)}/context-pack`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const pack = (await res.json()) as { markdown: string };
      await navigator.clipboard.writeText(pack.markdown);
      setCopy("ok");
    } catch {
      setCopy("error");
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopy("idle"), 2000);
  };

  const last = relativeDays(topic.lastActivity, now);
  const hasBlocker = topic.source === "state" && topic.blocker !== null;

  return (
    <article
      className={`kok-topic kok-panel${lead ? " kok-topic--lead" : ""}${
        topic.kind ? ` kok-topic--kind kok-topic--kind-${topic.kind}` : ""
      }`}
      aria-label={t("home:cockpit.topicAria", { name: topic.name })}
    >
      <div className="kok-topic__head">
        <h4 className="kok-topic__name">{topic.name}</h4>
        <div className="kok-topic__badges">
          {hasBlocker ? (
            <span className="kok-badge kok-badge--danger">{t("home:cockpit.blockerBadge")}</span>
          ) : null}
          {!hasBlocker && topic.confidence === "sure" && topic.source === "state" ? (
            <span className="kok-badge kok-badge--ok">{t("home:cockpit.activeBadge")}</span>
          ) : null}
          {topic.kind ? (
            <span className={`kok-badge kok-badge--kind-${topic.kind}`}>
              {projectKindLabel(topic.kind)}
            </span>
          ) : null}
          {topic.companyData ? (
            <span className="kok-badge kok-badge--warn">{t("home:inbox.companyData")}</span>
          ) : null}
        </div>
      </div>

      {topic.source === "state" && topic.nextStep ? (
        <p className="kok-topic__next">
          <span>{topic.nextStep}</span>
        </p>
      ) : null}
      {topic.source === "none" ? (
        <p className="kok-topic__empty">{t("home:cockpit.noSavedState")}</p>
      ) : null}

      <dl className="kok-kv">
        {topic.source === "index" ? (
          <Line label={t("home:cockpit.whereIStopped")} value={topic.whereIStopped} />
        ) : null}
        <Line label={t("home:cockpit.branch")} value={topic.branch} />
        <Line label={t("home:cockpit.blockerLabel")} value={hasBlocker ? topic.blocker : null} />
        {last ? (
          <Line
            label={t("home:cockpit.lastActivity")}
            value={
              <>
                {last}{" "}
                <span
                  className={`kok-chip ${topic.confidence === "sure" ? "kok-chip--ok" : "kok-chip--warn"}`}
                >
                  {topic.confidence === "sure"
                    ? t("home:cockpit.confidenceSure")
                    : t("home:cockpit.confidenceCheck")}
                </span>
              </>
            }
          />
        ) : null}
      </dl>

      <div className="kok-topic__foot">
        <span className="kok-topic__chips">
          {topic.nowCount > 0 ? (
            <span className="kok-chip">{t("home:cockpit.nowChip", { count: topic.nowCount })}</span>
          ) : null}
          {topic.bugCount > 0 ? (
            <span className="kok-chip">
              {t("home:cockpit.bugsChip", { count: topic.bugCount })}
            </span>
          ) : null}
        </span>
        <span className="kok-topic__actions">
          <button type="button" className="kok-btn kok-btn--sm" onClick={copyContext}>
            {copy === "ok"
              ? t("home:cockpit.copyOk")
              : copy === "error"
                ? t("home:cockpit.copyError")
                : t("home:cockpit.copyContext")}
          </button>
          <button
            type="button"
            className="kok-btn kok-btn--sm kok-btn--primary"
            onClick={() => onOpenProject(topic.id)}
          >
            {t("home:cockpit.enter")}
          </button>
        </span>
      </div>
    </article>
  );
}

const QUEUE_LIMIT = 8;

type EnergyFilter = "all" | "deep" | "quick";
type EnergyFilterLabelKey =
  | "home:cockpit.energyFilterAll"
  | "home:cockpit.energyFilterDeep"
  | "home:cockpit.energyFilterQuick";
const ENERGY_FILTERS: { value: EnergyFilter; labelKey: EnergyFilterLabelKey }[] = [
  { value: "all", labelKey: "home:cockpit.energyFilterAll" },
  { value: "deep", labelKey: "home:cockpit.energyFilterDeep" },
  { value: "quick", labelKey: "home:cockpit.energyFilterQuick" },
];

const sourceKey = (item: QueueGroupDto["items"][number]) =>
  item.source.type === "task"
    ? `task:${item.source.taskId}`
    : `project:${item.source.projectId}:${item.source.occurrence}:${item.source.text}`;

/** Rodzaj projektu zadania ogólnego (spec zadań ogólnych, P4): klasa paska i znaczniki przy pozycji kolejki. */
const itemKindClass = (item: QueueGroupDto["items"][number]) =>
  item.project ? ` kok-list__item--kind kok-list__item--kind-${item.project.kind}` : "";

function ItemProjectBadges({ item }: { item: QueueGroupDto["items"][number] }) {
  const t = useT();
  if (!item.project) return null;
  return (
    <small className="kok-list__sub kok-list__chips">
      <span className={`kok-badge kok-badge--kind-${item.project.kind}`}>
        {projectKindLabel(item.project.kind)} · {item.project.name}
      </span>
      {item.project.companyData ? (
        <span className="kok-badge kok-badge--warn">{t("home:inbox.companyData")}</span>
      ) : null}
    </small>
  );
}

function QueueGroupCard({
  group,
  busyKey,
  onComplete,
  onSetEnergy,
  onPreview,
}: {
  group: QueueGroupDto;
  busyKey: string | null;
  onComplete: (item: QueueGroupDto["items"][number]) => void;
  onSetEnergy: (item: QueueGroupDto["items"][number], energy: "deep" | "quick" | null) => void;
  onPreview: (item: QueueGroupDto["items"][number], group: QueueGroupDto) => void;
}) {
  const t = useT();
  return (
    <section
      className={`kok-group${group.kind ? ` kok-group--kind kok-group--kind-${group.kind}` : ""}`}
      aria-label={t("home:cockpit.queueGroupAria", { name: group.name })}
    >
      <div className="kok-group__head">
        <h4 className="kok-group__title">{group.name}</h4>
        <span className="kok-group__badges">
          {group.kind ? (
            <span className={`kok-badge kok-badge--kind-${group.kind}`}>
              {projectKindLabel(group.kind)}
            </span>
          ) : null}
          {group.companyData ? (
            <span className="kok-badge kok-badge--warn">{t("home:inbox.companyData")}</span>
          ) : null}
        </span>
      </div>
      <ul className="kok-list">
        {group.items.map((item, i) => (
          <li key={`${item.kind}-${i}`} className={`kok-list__item${itemKindClass(item)}`}>
            <input
              className="kok-check"
              type="checkbox"
              aria-label={t("home:cockpit.doneCheckbox")}
              checked={busyKey === sourceKey(item)}
              disabled={busyKey !== null}
              onChange={() => onComplete(item)}
            />
            <span className="kok-list__title">
              <button
                type="button"
                className="kok-list__open"
                onClick={() => onPreview(item, group)}
              >
                {item.title}
              </button>
              {item.projectName && item.priority ? (
                <small className="kok-list__sub">
                  {item.projectName} · {item.priority}
                </small>
              ) : null}
              <ItemProjectBadges item={item} />
            </span>
            <EnergySwitch
              title={item.title}
              energy={item.energy}
              disabled={busyKey !== null}
              onChange={(energy) => onSetEnergy(item, energy)}
            />
            {item.kind === "overdue" && item.due ? (
              <span className="kok-badge kok-badge--danger">{item.due}</span>
            ) : null}
            {item.kind === "upcoming" && item.due ? (
              <span className="kok-badge">{t("home:cockpit.dueBy", { due: item.due })}</span>
            ) : null}
            {item.kind === "undated" ? (
              <span className="kok-badge">{t("home:queue.kindUndated")}</span>
            ) : null}
            {item.kind === "today" ? (
              <span className="kok-badge kok-badge--accent">{t("home:format.today")}</span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function EventRow({
  event,
  current,
  highlight,
  nowMinutes,
}: {
  event: DayEventDto;
  current: boolean;
  /** Najbliższe (albo trwające) spotkanie: akcent w osi czasu. */
  highlight: boolean;
  nowMinutes: number;
}) {
  const t = useT();
  // brief tylko przy wydarzeniach, które się jeszcze nie skończyły (zakończone zostają zwarte)
  const brief =
    event.startMinutes + event.durationMinutes > nowMinutes ? briefLines(event.brief) : [];
  return (
    <li
      className={`kok-tl__item${current ? " kok-tl__item--current" : ""}${
        highlight ? " kok-tl__item--next" : ""
      }`}
    >
      <span className="kok-tl__time">{hhmm(event.startMinutes)}</span>
      <span className="kok-tl__node" />
      <div className="kok-tl__body">
        <div className="kok-tl__title">{event.title}</div>
        <div className="kok-tl__meta">
          <span className="kok-chip">
            {t("home:cockpit.durationMin", { count: event.durationMinutes })}
          </span>
          {event.type ? <span className="kok-chip">{event.type}</span> : null}
          {event.link ? (
            <a
              className="kok-btn kok-btn--sm"
              href={event.link}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("home:cockpit.joinMeetingAria", { title: event.title })}
            >
              {t("home:cockpit.joinMeeting")}
            </a>
          ) : null}
        </div>
        {brief.length > 0 ? (
          <div className="kok-brief" role="group" aria-label={t("home:cockpit.briefAria")}>
            <div className="kok-brief__label">{t("home:cockpit.briefLabel")}</div>
            <ul>
              {brief.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </li>
  );
}

function NowMarker({ nowMinutes }: { nowMinutes: number }) {
  const t = useT();
  const time = hhmm(nowMinutes);
  return (
    <li className="kok-tl__now" aria-label={t("home:cockpit.nowMarkerAria", { time })}>
      <span>{t("home:cockpit.nowMarker")}</span>
      <i />
    </li>
  );
}

function WindowSlot({ window: w }: { window: DeepWindowDto }) {
  const t = useT();
  return (
    <li className="kok-tl__item" data-testid="window-slot">
      <span />
      <span />
      <div className="kok-tl__slot">
        {t("home:cockpit.windowLabel")}{" "}
        <b>
          {hhmm(w.startMinutes)}–{hhmm(w.endMinutes)}
        </b>{" "}
        · {t("home:cockpit.windowSuggested")}{" "}
        <span className={`kok-energy kok-energy--${w.energy}`}>{w.energy}</span>{" "}
        {w.projectName ? `${w.title} · ${w.projectName}` : w.title}
      </div>
    </li>
  );
}

function Timeline({
  events,
  windows,
  now,
  next,
  today,
}: {
  events: DayEventDto[];
  windows: DeepWindowDto[];
  now: Date;
  next: CockpitDto["nextMeeting"];
  today: string;
}) {
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  type Entry =
    | { start: number; key: string; event: DayEventDto }
    | { start: number; key: string; window: DeepWindowDto };
  const entries: Entry[] = [
    ...events.map((event): Entry => ({ start: event.startMinutes, key: event.id, event })),
    ...upcomingWindows(windows, nowMinutes).map(
      (window): Entry => ({ start: window.startMinutes, key: `w${window.startMinutes}`, window })
    ),
  ].sort((a, b) => a.start - b.start);
  const items: React.ReactNode[] = [];
  let markerPlaced = false;
  for (const entry of entries) {
    if (!markerPlaced && entry.start > nowMinutes) {
      items.push(<NowMarker key="now" nowMinutes={nowMinutes} />);
      markerPlaced = true;
    }
    if ("window" in entry) {
      items.push(<WindowSlot key={entry.key} window={entry.window} />);
      continue;
    }
    const { event } = entry;
    const current =
      event.startMinutes <= nowMinutes && nowMinutes < event.startMinutes + event.durationMinutes;
    const highlight =
      next !== null &&
      next.date === today &&
      next.startMinutes === event.startMinutes &&
      next.title === event.title;
    items.push(
      <EventRow
        key={event.id}
        event={event}
        current={current}
        highlight={highlight}
        nowMinutes={nowMinutes}
      />
    );
  }
  if (!markerPlaced) items.push(<NowMarker key="now" nowMinutes={nowMinutes} />);
  return <ol className="kok-tl">{items}</ol>;
}

export function CockpitSections({
  data,
  now,
  apiFetch,
  onChangeActive,
  onOpenProject,
  onInboxChanged,
  onQueueChanged,
  onWeekFocusSaved,
  onOpenTasks,
  focusInbox,
  onInboxFocused,
}: {
  data: CockpitDto;
  now: Date;
  apiFetch: ApiFetch;
  onChangeActive: () => void;
  onOpenProject: (id: string) => void;
  onInboxChanged: () => void;
  onQueueChanged: () => void;
  onWeekFocusSaved: () => void;
  onOpenTasks: () => void;
  focusInbox?: boolean;
  onInboxFocused?: () => void;
}) {
  const t = useT();
  const [energyFilter, setEnergyFilter] = useState<EnergyFilter>("all");
  const allItems = data.queue.flatMap((g) => g.items);
  const deepCount = allItems.filter((i) => i.energy === "deep").length;
  const quickCount = allItems.filter((i) => i.energy === "quick").length;
  const hasEnergy = deepCount + quickCount > 0;
  // Pilne (zadania ogólne z priorytetem 1) idą na samą górę Kokpitu i nie powtarzają się w kolejce.
  const urgentEntries = data.queue.flatMap((g) =>
    g.items.filter((i) => i.urgent).map((item) => ({ item, group: g }))
  );
  const restQueue = data.queue
    .map((g) => ({ ...g, items: g.items.filter((i) => !i.urgent) }))
    .filter((g) => g.items.length > 0);
  const visibleQueue = restQueue
    .map((g) => ({
      ...g,
      items: g.items.filter((i) => energyFilter === "all" || i.energy === energyFilter),
    }))
    .filter((g) => g.items.length > 0);
  const visibleCount = visibleQueue.reduce((acc, g) => acc + g.items.length, 0);
  const [showAll, setShowAll] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    item: QueueGroupDto["items"][number];
    group: QueueGroupDto;
  } | null>(null);

  async function completeItem(item: QueueGroupDto["items"][number]) {
    setBusyKey(sourceKey(item));
    setQueueError(null);
    try {
      const res = await apiFetch("/api/cockpit/queue/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item.source),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      setPreview(null);
      onQueueChanged();
    } catch (err) {
      setQueueError(err instanceof Error ? err.message : t("home:cockpit.queueCompleteFailed"));
    } finally {
      setBusyKey(null);
    }
  }
  async function setItemEnergy(
    item: QueueGroupDto["items"][number],
    energy: "deep" | "quick" | null
  ) {
    setBusyKey(sourceKey(item));
    setQueueError(null);
    try {
      const res = await apiFetch("/api/cockpit/queue/energy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...item.source, energy }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      const result = (await res.json().catch(() => ({}))) as { source?: typeof item.source };
      // podgląd zostaje otwarty i pokazuje nowy stan; źródło mogło dostać nowy tekst (zadanie projektu)
      setPreview((p) =>
        p && sourceKey(p.item) === sourceKey(item)
          ? { ...p, item: { ...p.item, energy, source: result.source ?? p.item.source } }
          : p
      );
      onQueueChanged();
    } catch (err) {
      setQueueError(err instanceof Error ? err.message : t("home:cockpit.queueEnergyFailed"));
    } finally {
      setBusyKey(null);
    }
  }
  // Gdy zadań jest więcej niż QUEUE_LIMIT, widać pierwsze w kolejności kolejki (najbliższe daty).
  const limited = !showAll && visibleCount > QUEUE_LIMIT;
  let budget = limited ? QUEUE_LIMIT : Number.POSITIVE_INFINITY;
  const shownQueue = visibleQueue
    .map((g) => {
      const items = g.items.slice(0, Math.max(0, budget));
      budget -= items.length;
      return { ...g, items };
    })
    .filter((g) => g.items.length > 0);
  const next = data.nextMeeting;
  const free = 3 - data.topics.length;

  return (
    <>
      {data.upcomingVisits.length > 0 || urgentEntries.length > 0 ? (
        <div
          className={`kok-alerts${
            data.upcomingVisits.length > 0 && urgentEntries.length > 0 ? " kok-alerts--pair" : ""
          }`}
        >
          {data.upcomingVisits.length > 0 ? (
            <section className="kok-visit" aria-label={t("home:cockpit.visitAria")}>
              <h3 className="kok-visit__title">
                <b>{t("home:cockpit.visitBold")}</b> · {t("home:cockpit.visitSub")}
              </h3>
              <ul className="kok-visit__list">
                {data.upcomingVisits.map((v) => (
                  <li key={v.id} className="kok-visit__item">
                    <span className="kok-visit__day">{meetingDayLabel(v.date, data.date)}</span>
                    <span className="kok-visit__time">{hhmm(v.startMinutes)}</span>
                    <span className="kok-visit__name">{v.title}</span>
                    <span className="kok-visit__dur">
                      {t("home:cockpit.durationMin", { count: v.durationMinutes })}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {urgentEntries.length > 0 ? (
            <section className="kok-urgent" aria-label={t("home:cockpit.urgentAria")}>
              <h3 className="kok-urgent__title">
                <b>{t("home:cockpit.urgentBold")}</b> · {t("home:cockpit.urgentSub")}
              </h3>
              <ul className="kok-list">
                {urgentEntries.map(({ item, group }) => (
                  <li key={sourceKey(item)} className={`kok-list__item${itemKindClass(item)}`}>
                    <input
                      className="kok-check"
                      type="checkbox"
                      aria-label={t("home:cockpit.doneCheckbox")}
                      checked={busyKey === sourceKey(item)}
                      disabled={busyKey !== null}
                      onChange={() => void completeItem(item)}
                    />
                    <span className="kok-list__title">
                      <button
                        type="button"
                        className="kok-list__open"
                        onClick={() => {
                          setQueueError(null);
                          setPreview({ item, group });
                        }}
                      >
                        {item.title}
                      </button>
                      <ItemProjectBadges item={item} />
                    </span>
                    <EnergySwitch
                      title={item.title}
                      energy={item.energy}
                      disabled={busyKey !== null}
                      onChange={(energy) => void setItemEnergy(item, energy)}
                    />
                    {item.kind === "overdue" && item.due ? (
                      <span className="kok-badge kok-badge--danger">{item.due}</span>
                    ) : null}
                    {item.kind === "today" ? (
                      <span className="kok-badge kok-badge--accent">{t("home:format.today")}</span>
                    ) : null}
                    {item.kind === "upcoming" && item.due ? (
                      <span className="kok-badge">
                        {t("home:cockpit.dueBy", { due: item.due })}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}

      <div className="kok-grid">
        <div className="kok-col">
          <section className="kok-panel" aria-label={t("home:cockpit.dayAxisAria")}>
            <div className="kok-panel__head">
              <h3 className="kok-panel__title">
                <b>{t("home:cockpit.todayBold")}</b> · {t("home:cockpit.timeAxis")}
              </h3>
              <span className="kok-chip">00–24</span>
            </div>
            {next && next.date !== data.date ? (
              <p className="kok-tl__later">
                <span className="kok-chip kok-chip--accent">
                  {t("home:cockpit.nextMeetingLater", {
                    day: meetingDayLabel(next.date, data.date),
                    time: hhmm(next.startMinutes),
                    title: next.title,
                  })}
                </span>
              </p>
            ) : null}
            {data.events.length === 0 ? (
              <p className="kok-empty-msg">{t("home:cockpit.noEventsToday")}</p>
            ) : (
              <Timeline
                events={data.events}
                windows={data.windows}
                now={now}
                next={next}
                today={data.date}
              />
            )}
          </section>

          <WeekReview
            key={data.date}
            apiFetch={apiFetch}
            focus={data.weekFocus}
            onChangeActive={onChangeActive}
            onFocusSaved={onWeekFocusSaved}
          />
        </div>

        <div className="kok-col">
          <ReviewRequests apiFetch={apiFetch} />
          <OpenPrs apiFetch={apiFetch} />

          <section className="kok-panel kok-queue" aria-label={t("home:cockpit.queueTodayAria")}>
            <div className="kok-panel__head">
              <h3 className="kok-panel__title">
                <b>{t("home:cockpit.queueBold")}</b> · {t("home:format.today")}
              </h3>
              <div className="kok-panel__tools">
                {hasEnergy
                  ? ENERGY_FILTERS.map((f) => (
                      <button
                        key={f.value}
                        type="button"
                        className="kok-chip kok-chip--btn"
                        aria-pressed={energyFilter === f.value}
                        onClick={() => setEnergyFilter(f.value)}
                      >
                        {t(f.labelKey)}
                      </button>
                    ))
                  : null}
                <span className="kok-chip">
                  {t("home:cockpit.energyCount", { count: visibleCount })}
                </span>
              </div>
            </div>
            {restQueue.length === 0 ? (
              <p className="kok-empty-msg">{t("home:cockpit.queueEmpty")}</p>
            ) : visibleCount === 0 ? (
              <p className="kok-empty-msg">{t("home:cockpit.queueNoEnergy")}</p>
            ) : (
              <div className="kok-queue">
                {shownQueue.map((group) => (
                  <QueueGroupCard
                    key={group.projectId ?? "general"}
                    group={group}
                    busyKey={busyKey}
                    onComplete={(item) => void completeItem(item)}
                    onSetEnergy={(item, energy) => void setItemEnergy(item, energy)}
                    onPreview={(item, g) => {
                      setQueueError(null);
                      setPreview({ item, group: g });
                    }}
                  />
                ))}
              </div>
            )}
            {queueError && !preview ? (
              <p className="kok-state kok-state--error" role="alert">
                {queueError}
              </p>
            ) : null}
            {visibleCount > QUEUE_LIMIT ? (
              <button
                type="button"
                className="kok-btn kok-btn--sm kok-btn--ghost"
                onClick={() => setShowAll((v) => !v)}
              >
                {showAll
                  ? t("home:cockpit.showLess")
                  : t("home:cockpit.showAll", { count: visibleCount })}
              </button>
            ) : null}
          </section>

          {data.inbox ? (
            <InboxPanel
              apiFetch={apiFetch}
              onChanged={onInboxChanged}
              focusRequest={focusInbox}
              onFocused={onInboxFocused}
            />
          ) : null}
        </div>

        <section className="kok-focus" aria-label={t("home:cockpit.focusAria")}>
          <div className="kok-panel__head">
            <h3 className="kok-panel__title">
              <b>{t("home:cockpit.focusBold")}</b> · {t("home:cockpit.focusSaveState")}
            </h3>
            <span className="kok-focus__limit">
              {t("home:cockpit.focusCount", { count: data.topics.length })}
            </span>
            <button
              type="button"
              onClick={onChangeActive}
              className="kok-btn kok-btn--sm kok-btn--ghost"
            >
              {t("home:cockpit.changeActive")}
            </button>
          </div>
          {data.topics.length === 0 ? (
            <p className="kok-empty-msg">{t("home:cockpit.pinProjectsEmpty")}</p>
          ) : (
            data.topics.map((topic, i) => (
              <TopicCard
                key={topic.id}
                topic={topic}
                lead={i === 0}
                now={now}
                apiFetch={apiFetch}
                onOpenProject={onOpenProject}
              />
            ))
          )}
          {free > 0 ? (
            <button className="kok-empty" type="button" onClick={onChangeActive}>
              <span>
                {free === 1 ? t("home:cockpit.freeSlotThird") : t("home:cockpit.freeSlotNext")}
              </span>
              <span className="kok-kbd">+</span>
            </button>
          ) : null}
        </section>
      </div>

      {preview ? (
        <QueueItemDialog
          item={preview.item}
          groupName={preview.group.name}
          projectId={preview.group.projectId}
          busy={busyKey !== null}
          error={queueError}
          onComplete={() => void completeItem(preview.item)}
          onSetEnergy={(energy) => void setItemEnergy(preview.item, energy)}
          onOpenProject={(id) => {
            setPreview(null);
            onOpenProject(id);
          }}
          onOpenTasks={() => {
            setPreview(null);
            onOpenTasks();
          }}
          onClose={() => {
            setPreview(null);
            setQueueError(null);
          }}
        />
      ) : null}

      {data.warnings.length > 0 ? (
        <ul className="kok-warnings" aria-label={t("home:cockpit.warningsAria")}>
          {data.warnings.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
