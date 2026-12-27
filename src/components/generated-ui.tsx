"use client";

import {
  createStateStore,
  setByPath,
  type Spec,
  type StateStore,
} from "@json-render/core";
import {
  JSONUIProvider,
  Renderer,
  defineRegistry,
  useBoundProp,
} from "@json-render/react";
import { useEffect, useState, type ReactNode } from "react";

import { workbotCatalog } from "@/lib/catalog";
import { submitGeneratedRequest } from "@/lib/generated-request-action";
import { cn } from "cn";

/** json-render 组件运行时的状态、动作和路径上下文。 */
type GeneratedContext = {
  props?: unknown;
  children?: ReactNode;
  /** 触发一个预定义动作。 */
  emit?: (event: string) => void;
  bindings?: Record<string, string>;
};

const toneTextClass: Record<string, string> = {
  neutral: "text-muted-foreground",
  success: "text-emerald-600",
  warning: "text-amber-600",
  danger: "text-red-600",
  info: "text-sky-600",
};

const toneBadgeClass: Record<string, string> = {
  neutral: "bg-muted text-foreground",
  success: "bg-emerald-100 text-emerald-800",
  warning: "bg-amber-100 text-amber-800",
  danger: "bg-red-100 text-red-800",
  info: "bg-sky-100 text-sky-800",
};

const chartColors = [
  "#2563eb",
  "#16a34a",
  "#f59e0b",
  "#dc2626",
  "#7c3aed",
  "#0891b2",
];

/** 把模型字段安全转换成字符串。 */
function asString(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return fallback;
}

/** 把模型字段安全转换成数字，并限制非法值。 */
function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

/** 把模型字段安全转换成数组。 */
function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

/** 把模型字段安全转换成对象。 */
function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** 图表通用标题和容器。 */
function ChartFrame({
  title,
  children,
}: {
  title: unknown;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border bg-card p-4">
      {title ? (
        <h3 className="mb-4 text-sm font-semibold">{asString(title)}</h3>
      ) : null}
      {children}
    </div>
  );
}

/** 数据为空时显示的占位状态。 */
function EmptyState({ text }: { text: unknown }) {
  return (
    <div className="flex h-24 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
      {asString(text, "No data yet.")}
    </div>
  );
}

/** 渲染页面根容器。 */
function PageView({ props, children }: GeneratedContext) {
  const data = asRecord(props);
  return (
    <div className="flex flex-col gap-6">
      {data.title || data.description ? (
        <div className="flex flex-col gap-1">
          {data.title ? (
            <h2 className="text-xl font-semibold tracking-tight">
              {asString(data.title)}
            </h2>
          ) : null}
          {data.description ? (
            <p className="text-sm text-muted-foreground">
              {asString(data.description)}
            </p>
          ) : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}

/** 渲染纵向间距布局。 */
function StackView({ props, children }: GeneratedContext) {
  const gap = asString(asRecord(props).gap, "md");
  const gapClass = gap === "sm" ? "gap-3" : gap === "lg" ? "gap-8" : "gap-5";
  return <div className={cn("flex flex-col", gapClass)}>{children}</div>;
}

/** 渲染自适应多列网格。 */
function GridView({ props, children }: GeneratedContext) {
  const columns = asNumber(asRecord(props).columns, 3);
  const columnsClass =
    columns === 2
      ? "sm:grid-cols-2"
      : columns === 4
        ? "sm:grid-cols-2 lg:grid-cols-4"
        : "sm:grid-cols-2 lg:grid-cols-3";
  return <div className={cn("grid gap-4", columnsClass)}>{children}</div>;
}

/** 渲染卡片容器。 */
function CardView({ props, children }: GeneratedContext) {
  const data = asRecord(props);
  return (
    <section className="rounded-xl border bg-card p-4 shadow-sm">
      {data.title || data.description ? (
        <header className="mb-4 flex flex-col gap-1">
          {data.title ? (
            <h3 className="text-sm font-semibold">{asString(data.title)}</h3>
          ) : null}
          {data.description ? (
            <p className="text-xs text-muted-foreground">
              {asString(data.description)}
            </p>
          ) : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}

/** 渲染标题。 */
function HeadingView({ props }: GeneratedContext) {
  const data = asRecord(props);
  const level = asNumber(data.level, 2);
  const className =
    level === 1
      ? "text-2xl font-semibold tracking-tight"
      : level === 3
        ? "text-sm font-semibold"
        : "text-lg font-semibold";
  return <div className={className}>{asString(data.text)}</div>;
}

/** 渲染正文文本。 */
function TextView({ props }: GeneratedContext) {
  const data = asRecord(props);
  return (
    <p className={cn("text-sm", toneTextClass[asString(data.tone, "neutral")])}>
      {asString(data.text)}
    </p>
  );
}

/** 渲染核心指标数字。 */
function MetricView({ props }: GeneratedContext) {
  const data = asRecord(props);
  const tone = asString(data.tone, "neutral");
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="text-xs font-medium text-muted-foreground">
        {asString(data.label)}
      </div>
      <div
        className={cn(
          "mt-2 text-2xl font-semibold tabular-nums",
          toneTextClass[tone],
        )}
      >
        {asString(data.value, "0")}
      </div>
      {data.hint ? (
        <div className="mt-1 text-xs text-muted-foreground">
          {asString(data.hint)}
        </div>
      ) : null}
    </div>
  );
}

/** 渲染进度条。 */
function ProgressView({ props }: GeneratedContext) {
  const data = asRecord(props);
  const value = Math.max(0, Math.min(100, asNumber(data.value)));
  return (
    <div className="flex flex-col gap-2">
      {data.label ? (
        <div className="flex items-center justify-between text-sm">
          <span>{asString(data.label)}</span>
          <span className="text-muted-foreground">{value}%</span>
        </div>
      ) : null}
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}

/** 渲染状态标签。 */
function BadgeView({ props }: GeneratedContext) {
  const data = asRecord(props);
  const tone = asString(data.tone, "neutral");
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center rounded-full px-2 py-0.5 text-xs font-medium",
        toneBadgeClass[tone] ?? toneBadgeClass.neutral,
      )}
    >
      {asString(data.text)}
    </span>
  );
}

/** 渲染成功、警告或错误提示条。 */
function AlertView({ props }: GeneratedContext) {
  const data = asRecord(props);
  const tone = asString(data.tone, "neutral");
  const toneClass =
    tone === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
      : tone === "danger"
        ? "border-red-200 bg-red-50 text-red-900"
        : tone === "warning"
          ? "border-amber-200 bg-amber-50 text-amber-900"
          : "border-sky-200 bg-sky-50 text-sky-900";
  return (
    <div role="alert" className={cn("rounded-lg border px-3 py-2", toneClass)}>
      {data.title ? (
        <div className="text-sm font-semibold">{asString(data.title)}</div>
      ) : null}
      <div className="text-sm">{asString(data.message)}</div>
    </div>
  );
}

/** 渲染数据表格。 */
function TableView({ props }: GeneratedContext) {
  const data = asRecord(props);
  const columns = asArray<{ key: string; label: string }>(data.columns);
  const rows = asArray<Record<string, unknown>>(data.rows);

  if (columns.length === 0 || rows.length === 0) {
    return <EmptyState text={data.emptyText} />;
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="border-b bg-muted/50 text-left">
          <tr>
            {columns.map((column) => (
              <th key={column.key} className="px-3 py-2 font-medium">
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={asString(row.id, `row-${index}`)}
              className="border-b last:border-0"
            >
              {columns.map((column) => (
                <td key={column.key} className="px-3 py-2 align-middle">
                  {row[column.key] === null || row[column.key] === undefined
                    ? ""
                    : String(row[column.key])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 用 SVG/CSS 渲染柱状图。 */
function BarChartView({ props }: GeneratedContext) {
  const config = asRecord(props);
  const items = asArray<{ label: string; value: number }>(config.data);
  const max = Math.max(1, ...items.map((item) => asNumber(item.value)));

  return (
    <ChartFrame title={config.title}>
      {items.length === 0 ? (
        <EmptyState text="No chart data." />
      ) : (
        <div className="flex h-44 items-end gap-3">
          {items.map((item, index) => (
            <div
              key={item.label}
              className="flex min-w-0 flex-1 flex-col items-center gap-2"
            >
              <div className="text-xs font-medium tabular-nums">
                {item.value}
              </div>
              <div className="flex h-28 w-full items-end rounded-md bg-muted/40">
                <div
                  className="w-full rounded-md transition-all"
                  style={{
                    height: `${Math.max(4, (asNumber(item.value) / max) * 100)}%`,
                    backgroundColor: chartColors[index % chartColors.length],
                  }}
                />
              </div>
              <div className="w-full truncate text-center text-xs text-muted-foreground">
                {item.label}
              </div>
            </div>
          ))}
        </div>
      )}
    </ChartFrame>
  );
}

/** 用 SVG 渲染折线图。 */
function LineChartView({ props }: GeneratedContext) {
  const config = asRecord(props);
  const items = asArray<{ label: string; value: number }>(config.data);
  const width = 320;
  const height = 140;
  const max = Math.max(1, ...items.map((item) => asNumber(item.value)));
  const points = items.map((item, index) => {
    const x =
      items.length <= 1 ? width / 2 : (index / (items.length - 1)) * width;
    const y = height - 12 - (asNumber(item.value) / max) * (height - 28);
    return { x, y, label: item.label };
  });
  const path = points
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`)
    .join(" ");

  return (
    <ChartFrame title={config.title}>
      {items.length === 0 ? (
        <EmptyState text="No chart data." />
      ) : (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-40 w-full"
          role="img"
        >
          <path d={path} fill="none" stroke="#2563eb" strokeWidth="2.5" />
          {points.map((point, index) => (
            <circle
              key={`${point.label}-${index}`}
              cx={point.x}
              cy={point.y}
              r="3.5"
              fill="#2563eb"
            />
          ))}
        </svg>
      )}
    </ChartFrame>
  );
}

/** 用 SVG 渲染饼图。 */
function PieChartView({ props }: GeneratedContext) {
  const config = asRecord(props);
  const items = asArray<{ label: string; value: number }>(config.data);
  const total = items.reduce((sum, item) => sum + asNumber(item.value), 0);

  return (
    <ChartFrame title={config.title}>
      {total === 0 ? (
        <EmptyState text="No chart data." />
      ) : (
        <div className="flex items-center gap-5">
          <div
            className="h-32 w-32 shrink-0 rounded-full"
            style={{
              background: `conic-gradient(${items
                .map((item, index) => {
                  const start =
                    items
                      .slice(0, index)
                      .reduce(
                        (sum, current) => sum + asNumber(current.value),
                        0,
                      ) / total;
                  const end = (start * total + asNumber(item.value)) / total;
                  return `${chartColors[index % chartColors.length]} ${start * 360}deg ${end * 360}deg`;
                })
                .join(", ")})`,
            }}
          />
          <div className="flex min-w-0 flex-col gap-1.5 text-sm">
            {items.map((item, index) => (
              <div key={item.label} className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{
                    backgroundColor: chartColors[index % chartColors.length],
                  }}
                />
                <span className="truncate text-muted-foreground">
                  {item.label}
                </span>
                <span className="ml-auto font-medium tabular-nums">
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </ChartFrame>
  );
}

/** 渲染请求处理时间线。 */
function TimelineView({ props }: GeneratedContext) {
  const data = asRecord(props);
  const items = asArray<{
    id?: string | null;
    title: string;
    description?: string | null;
    badge?: string | null;
    createdAt?: string | null;
  }>(data.items);

  if (items.length === 0) return <EmptyState text={data.emptyText} />;

  return (
    <ol className="flex flex-col gap-4 border-l pl-5">
      {items.map((item, index) => (
        <li key={item.id ?? `${item.title}-${index}`} className="relative">
          <span className="absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">{item.title}</span>
            {item.badge ? (
              <BadgeView props={{ text: item.badge, tone: "neutral" }} />
            ) : null}
          </div>
          {item.description ? (
            <p className="mt-1 text-sm text-muted-foreground">
              {item.description}
            </p>
          ) : null}
          {item.createdAt ? (
            <time className="mt-1 block text-xs text-muted-foreground">
              {item.createdAt}
            </time>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

/** 渲染标签页。 */
function TabsView({ props, children, bindings }: GeneratedContext) {
  const data = asRecord(props);
  const tabs = asArray<{ value: string; label: string }>(data.tabs);
  const [value, setValue] = useBoundProp<string>(
    asString(data.value),
    bindings?.value,
  );
  const current = value || tabs[0]?.value || "";

  return (
    <div className="flex flex-col gap-4">
      <div className="inline-flex w-fit items-center gap-1 rounded-lg bg-muted p-1">
        {tabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => setValue(tab.value)}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              current === tab.value
                ? "bg-background shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}

/** 渲染表单容器。 */
function FormView({ props, children }: GeneratedContext) {
  const data = asRecord(props);
  return (
    <form
      className="flex flex-col gap-5 rounded-xl border bg-card p-5"
      onSubmit={(event) => event.preventDefault()}
    >
      {data.title ? (
        <div>
          <h3 className="text-base font-semibold">{asString(data.title)}</h3>
          {data.description ? (
            <p className="mt-1 text-sm text-muted-foreground">
              {asString(data.description)}
            </p>
          ) : null}
        </div>
      ) : null}
      {children}
    </form>
  );
}

/** 渲染单个字段的校验错误。 */
function FieldError({ message }: { message: unknown }) {
  if (!message) return null;
  return <p className="text-xs text-red-600">{asString(message)}</p>;
}

/** 渲染文本输入框并绑定表单状态。 */
function InputView({ props, bindings }: GeneratedContext) {
  const data = asRecord(props);
  const [value, setValue] = useBoundProp<string>(
    asString(data.value),
    bindings?.value,
  );
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{asString(data.label)}</span>
      <input
        className="h-9 rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring"
        value={value}
        placeholder={asString(data.placeholder)}
        onChange={(event) => setValue(event.target.value)}
      />
      <FieldError message={data.error} />
    </label>
  );
}

/** 渲染多行输入框并绑定表单状态。 */
function TextareaView({ props, bindings }: GeneratedContext) {
  const data = asRecord(props);
  const [value, setValue] = useBoundProp<string>(
    asString(data.value),
    bindings?.value,
  );
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{asString(data.label)}</span>
      <textarea
        className="min-h-24 rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring"
        value={value}
        rows={asNumber(data.rows, 4)}
        placeholder={asString(data.placeholder)}
        onChange={(event) => setValue(event.target.value)}
      />
      <FieldError message={data.error} />
    </label>
  );
}

/** 渲染下拉选择框。 */
function SelectView({ props, bindings }: GeneratedContext) {
  const data = asRecord(props);
  const options = asArray<{ label: string; value: string }>(data.options);
  const [value, setValue] = useBoundProp<string>(
    asString(data.value),
    bindings?.value,
  );
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{asString(data.label)}</span>
      <select
        className="h-9 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      >
        {data.placeholder ? (
          <option value="">{asString(data.placeholder)}</option>
        ) : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <FieldError message={data.error} />
    </label>
  );
}

/** 渲染勾选框。 */
function CheckboxView({ props, bindings }: GeneratedContext) {
  const data = asRecord(props);
  const [checked, setChecked] = useBoundProp<boolean>(
    Boolean(data.checked),
    bindings?.checked,
  );
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => setChecked(event.target.checked)}
      />
      {asString(data.label)}
    </label>
  );
}

/** 渲染按钮并绑定白名单动作。 */
function ButtonView({ props, emit }: GeneratedContext) {
  const data = asRecord(props);
  const variant = asString(data.variant, "primary");
  const variantClass =
    variant === "secondary"
      ? "border bg-background text-foreground hover:bg-muted"
      : variant === "danger"
        ? "bg-red-600 text-white hover:bg-red-700"
        : "bg-primary text-primary-foreground hover:bg-primary/90";
  return (
    <button
      type="button"
      disabled={Boolean(data.disabled)}
      onClick={() => emit?.("press")}
      className={cn(
        "inline-flex h-9 items-center justify-center rounded-lg px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        variantClass,
      )}
    >
      {asString(data.label, "Button")}
    </button>
  );
}

export const generatedRegistry = defineRegistry(workbotCatalog, {
  components: {
    Page: PageView,
    Stack: StackView,
    Grid: GridView,
    Card: CardView,
    Heading: HeadingView,
    Text: TextView,
    Metric: MetricView,
    Progress: ProgressView,
    Badge: BadgeView,
    Alert: AlertView,
    Table: TableView,
    BarChart: BarChartView,
    LineChart: LineChartView,
    PieChart: PieChartView,
    Timeline: TimelineView,
    Tabs: TabsView,
    Form: FormView,
    Input: InputView,
    Textarea: TextareaView,
    Select: SelectView,
    Checkbox: CheckboxView,
    Button: ButtonView,
  },
  actions: {
    /** 把生成表单桥接到已有请求提交逻辑，并更新提交状态。 */
    submit_request: async (_params, setState, state) => {
      await submitGeneratedRequest(state, (path, value) => {
        setState((previous) => {
          const next = structuredClone(previous);
          setByPath(next, path, value);
          return next;
        });
      });
    },
  },
});

/** 创建生成页面允许执行的动作集合。 */
function createGeneratedActionHandlers(store: StateStore) {
  return {
    /** 把生成表单桥接到已有请求提交逻辑，并更新提交状态。 */
    submit_request: async () => {
      await submitGeneratedRequest(store.getSnapshot(), (path, value) => {
        store.set(path, value);
      });
    },
  };
}

/** 把模型生成的 JSON Spec 映射成真实 React 组件。 */
export function GeneratedUI({
  spec,
  isStreaming,
  error,
}: {
  spec: Spec | null;
  isStreaming: boolean;
  error: Error | null;
}) {
  const [store] = useState<StateStore>(() =>
    createStateStore({
      form: {
        title: "",
        details: "",
        team: "operations",
        priority: "normal",
      },
      submission: { status: "idle", message: "", ok: null },
    }),
  );

  const specState = spec?.state;
  useEffect(() => {
    if (!specState) return;
    for (const [key, value] of Object.entries(specState)) {
      store.set(`/${key}`, structuredClone(value));
    }
  }, [specState, store]);

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
        {error.message || "The generated page failed to load."}
      </div>
    );
  }

  if (!spec?.root) {
    return (
      <div className="flex min-h-56 items-center justify-center rounded-xl border border-dashed text-sm text-muted-foreground">
        {isStreaming
          ? "Building page…"
          : "No page came back. Try another prompt."}
      </div>
    );
  }

  return (
    <JSONUIProvider
      registry={generatedRegistry.registry}
      store={store}
      handlers={createGeneratedActionHandlers(store)}
    >
      <Renderer
        spec={spec}
        registry={generatedRegistry.registry}
        loading={isStreaming}
      />
    </JSONUIProvider>
  );
}
