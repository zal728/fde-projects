import { defineCatalog } from "@json-render/core";
import { schema } from "@json-render/react/schema";
import { z } from "zod";

const toneSchema = z.enum(["neutral", "success", "warning", "danger", "info"]);
const sizeSchema = z.enum(["sm", "md", "lg"]);

const chartDatumSchema = z.object({
  label: z.string(),
  value: z.number(),
});

const tableColumnSchema = z.object({
  key: z.string(),
  label: z.string(),
});

const tableRowSchema = z.record(
  z.string(),
  z.union([z.string(), z.number(), z.boolean(), z.null()]),
);

const timelineItemSchema = z.object({
  id: z.string().nullable(),
  title: z.string(),
  description: z.string().nullable(),
  badge: z.string().nullable(),
  createdAt: z.string().nullable(),
});

const optionSchema = z.object({
  label: z.string(),
  value: z.string(),
});

const tabSchema = z.object({
  value: z.string(),
  label: z.string(),
});

/** 生成表单的固定状态路径；模型和提交 action 都只认这一份。 */
export const GENERATED_FORM_STATE_PATH = "/form";

export const generatedFormDefaults = {
  title: "",
  details: "",
  team: "operations",
  priority: "normal",
} as const;

export const workbotCatalog = defineCatalog(schema, {
  components: {
    Page: {
      description:
        "Top-level page container. Use once as the root for a generated screen.",
      props: z.object({
        title: z.string().nullable(),
        description: z.string().nullable(),
      }),
      slots: ["default"],
    },
    Stack: {
      description:
        "Vertical stack with consistent spacing. Use for forms, cards and page sections.",
      props: z.object({
        gap: sizeSchema.nullable(),
      }),
      slots: ["default"],
    },
    Grid: {
      description:
        "Responsive grid for KPI cards and charts. Columns must be 2, 3 or 4.",
      props: z.object({
        columns: z.union([z.literal(2), z.literal(3), z.literal(4)]),
      }),
      slots: ["default"],
    },
    Card: {
      description:
        "Surface container for a metric, chart, table or form section.",
      props: z.object({
        title: z.string().nullable(),
        description: z.string().nullable(),
      }),
      slots: ["default"],
    },
    Heading: {
      description:
        "Section heading. Use level 2 for card titles and level 3 for smaller groups.",
      props: z.object({
        text: z.string(),
        level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
      }),
    },
    Text: {
      description: "Plain paragraph or helper text.",
      props: z.object({
        text: z.string(),
        tone: toneSchema.nullable(),
      }),
    },
    Metric: {
      description:
        "One KPI number with a label and optional hint. Value may be formatted text such as '4' or '$1,240'.",
      props: z.object({
        label: z.string(),
        value: z.union([z.string(), z.number()]),
        hint: z.string().nullable(),
        tone: toneSchema.nullable(),
      }),
    },
    Progress: {
      description:
        "Progress bar for a completion percentage. Value is from 0 to 100.",
      props: z.object({
        label: z.string().nullable(),
        value: z.number().min(0).max(100),
      }),
    },
    Badge: {
      description: "Small status label for team, priority or request state.",
      props: z.object({
        text: z.string(),
        tone: toneSchema.nullable(),
      }),
    },
    Alert: {
      description:
        "Inline success, warning or error message. Use for form submission feedback.",
      props: z.object({
        title: z.string().nullable(),
        message: z.string(),
        tone: toneSchema,
      }),
    },
    Table: {
      description:
        "Data table with runtime-selected columns and rows. Use for latest requests.",
      props: z.object({
        columns: z.array(tableColumnSchema).nullable(),
        rows: z.array(tableRowSchema).nullable(),
        emptyText: z.string().nullable(),
      }),
    },
    BarChart: {
      description:
        "Vertical bar chart for category counts such as requests by team.",
      props: z.object({
        title: z.string().nullable(),
        data: z.array(chartDatumSchema).nullable(),
      }),
    },
    LineChart: {
      description: "Line chart for trends over ordered points.",
      props: z.object({
        title: z.string().nullable(),
        data: z.array(chartDatumSchema).nullable(),
      }),
    },
    PieChart: {
      description: "Pie or donut chart for a small category distribution.",
      props: z.object({
        title: z.string().nullable(),
        data: z.array(chartDatumSchema).nullable(),
      }),
    },
    Timeline: {
      description:
        "Vertical timeline for the latest requests or activity events, newest first.",
      props: z.object({
        items: z.array(timelineItemSchema).nullable(),
        emptyText: z.string().nullable(),
      }),
    },
    Tabs: {
      description:
        "Controlled tab switcher. Tab panels are child elements with visible conditions bound to the same state path.",
      props: z.object({
        tabs: z.array(tabSchema).nullable(),
        value: z.string().nullable(),
      }),
      slots: ["default"],
    },
    Form: {
      description:
        "Form layout container. It does not submit itself; the submit Button triggers submit_request.",
      props: z.object({
        title: z.string().nullable(),
        description: z.string().nullable(),
      }),
      slots: ["default"],
    },
    Input: {
      description:
        "Single-line text field. Bind value to /form/title for the request form.",
      props: z.object({
        label: z.string(),
        value: z.string().nullable(),
        placeholder: z.string().nullable(),
        error: z.string().nullable(),
      }),
    },
    Textarea: {
      description:
        "Multi-line text field. Bind value to /form/details for request details.",
      props: z.object({
        label: z.string(),
        value: z.string().nullable(),
        placeholder: z.string().nullable(),
        error: z.string().nullable(),
        rows: z.number().min(2).max(10).nullable(),
      }),
    },
    Select: {
      description:
        "Dropdown field. Bind value to /form/team or /form/priority.",
      props: z.object({
        label: z.string(),
        value: z.string().nullable(),
        options: z.array(optionSchema).nullable(),
        placeholder: z.string().nullable(),
        error: z.string().nullable(),
      }),
    },
    Checkbox: {
      description: "Boolean checkbox. Bind checked to a boolean state path.",
      props: z.object({
        label: z.string(),
        checked: z.boolean().nullable(),
      }),
    },
    Button: {
      description:
        "Clickable button. For request submission, put submit_request in the element-level on.press action, not in props.",
      props: z.object({
        label: z.string(),
        variant: z.enum(["primary", "secondary", "danger"]).nullable(),
        disabled: z.boolean().nullable(),
      }),
      events: ["press"],
    },
  },
  actions: {
    submit_request: {
      params: z.object({}),
      description:
        "Submit the generated request form. The handler reads title, details, team and priority from /form, validates them, posts to /api/requests, and writes feedback to /submission.",
    },
  },
});

export const catalogPromptRules = [
  "Every element must include a children array. Leaf elements use children: [].",
  "Put event bindings such as on.press on the element itself, never inside props.",
  "For the request form, bind Input title to /form/title, Textarea details to /form/details, Select team to /form/team, and Select priority to /form/priority.",
  'Seed /form as { title: "", details: "", team: "operations", priority: "normal" } so required selects have valid defaults.',
  'Seed /submission as { status: "idle", message: "", ok: null }.',
  "The submit Button must use the submit_request action in on.press.",
  'Show the success Alert only when /submission/status equals "success"; show the error Alert only when /submission/status equals "error". Do not make either alert visible for every truthy /submission object.',
  "Use /submission/message as the Alert message and /submission/ok for compatibility with error visibility conditions.",
  "Use only the supplied request summary numbers. Never invent totals, request titles, teams, priorities, statuses or dates.",
  "Prefer Page > Stack/Grid > Card. Every child id referenced in children must exist in elements.",
  "For empty chart/table/timeline data, still render the component with an empty array and an emptyText message.",
];
