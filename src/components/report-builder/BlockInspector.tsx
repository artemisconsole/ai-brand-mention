"use client";

/**
 * Report Studio editor — per-block inspector (typed edit forms).
 *
 * Pure controlled forms: every change produces a NEW block object handed up via `onChange` (never
 * mutates the incoming block), which keeps the React-compiler lint happy and autosave honest.
 */

import { useState } from "react";
import type {
  BarChartBlock,
  Block,
  CalloutBlock,
  ChartDatum,
  ChartLine,
  CtaBlock,
  DonutChartBlock,
  HeadingBlock,
  ImageBlock,
  KpiGridBlock,
  KpiItem,
  LegacySectionBlock,
  LineChartBlock,
  RichTextBlock,
  SpacerBlock,
  TableBlock,
  TableCell,
} from "@/lib/report-builder/document";
import { MAX_IMAGE_CHARS, seriesColor } from "@/lib/report-builder/document";
import { Btn, Field, MiniBtn, NumberInput, Select, TextArea, TextInput } from "@/components/report-builder/ui";
import { RichTextEditor } from "@/components/report-builder/RichTextEditor";

/* ---------- small pure array helpers (no mutation) ---------- */
function replaceAt<T>(arr: T[], i: number, next: T): T[] {
  return arr.map((v, idx) => (idx === i ? next : v));
}
function removeAt<T>(arr: T[], i: number): T[] {
  return arr.filter((_, idx) => idx !== i);
}

const numsToText = (pts: number[]) => pts.join(", ");
const textToNums = (t: string): number[] =>
  t
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .map(Number)
    .filter((n) => Number.isFinite(n));
const listToText = (xs: string[]) => xs.join(", ");
const textToList = (t: string): string[] => t.split(",").map((p) => p.trim()).filter(Boolean);

/**
 * A comma-separated list as one text field. It keeps the text exactly as typed: re-formatting the parsed list on
 * every keystroke would delete a comma the moment it is typed.
 */
function ListInput({ initial, onText, ariaLabel, placeholder }: { initial: string; onText: (v: string) => void; ariaLabel?: string; placeholder?: string }) {
  const [text, setText] = useState(initial);
  return (
    <TextInput
      value={text}
      ariaLabel={ariaLabel}
      placeholder={placeholder}
      onChange={(v) => {
        setText(v);
        onText(v);
      }}
    />
  );
}

/** Shrink a picked picture so the saved report stays small; a transparent one keeps its transparency. */
async function imageDataUrl(file: File): Promise<string> {
  const picture = await createImageBitmap(file);
  for (const width of [1600, 1100, 800]) {
    const scale = Math.min(1, width / picture.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/webp", 0.85);
    if (url.length <= MAX_IMAGE_CHARS) return url;
  }
  throw new Error("That picture is too detailed to store. Use a smaller one, or paste a link to it.");
}

function RowShell({ children, onRemove }: { children: React.ReactNode; onRemove: () => void }) {
  return (
    <div
      className="flex items-start gap-2 rounded-md border p-2"
      style={{ borderColor: "var(--border-hairline)", background: "var(--surface-1)" }}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">{children}</div>
      <MiniBtn title="Remove row" danger onClick={onRemove}>
        ✕
      </MiniBtn>
    </div>
  );
}

/* ---------- per-type forms ---------- */

function HeadingForm({ block, onChange }: { block: HeadingBlock; onChange: (b: Block) => void }) {
  return (
    <>
      <Field label="Level">
        <Select<"1" | "2" | "3">
          value={String(block.level) as "1" | "2" | "3"}
          options={[
            { value: "1", label: "H1 — Section title" },
            { value: "2", label: "H2 — Subsection" },
            { value: "3", label: "H3 — Minor / eyebrow" },
          ]}
          onChange={(v) => onChange({ ...block, level: Number(v) as 1 | 2 | 3 })}
        />
      </Field>
      <Field label="Eyebrow (optional)">
        <TextInput value={block.eyebrow ?? ""} onChange={(v) => onChange({ ...block, eyebrow: v || undefined })} placeholder="Small label above heading" />
      </Field>
      <Field label="Text">
        <TextInput value={block.text} onChange={(v) => onChange({ ...block, text: v })} />
      </Field>
    </>
  );
}

function RichTextForm({ block, onChange }: { block: RichTextBlock; onChange: (b: Block) => void }) {
  return (
    <Field label="Content">
      <RichTextEditor key={block.id} html={block.html} onChange={(html) => onChange({ ...block, html })} />
    </Field>
  );
}

function KpiGridForm({ block, onChange }: { block: KpiGridBlock; onChange: (b: Block) => void }) {
  const setItem = (i: number, patch: Partial<KpiItem>) =>
    onChange({ ...block, items: replaceAt(block.items, i, { ...block.items[i], ...patch }) });
  return (
    <>
      <Field label="Title (optional)">
        <TextInput value={block.title ?? ""} onChange={(v) => onChange({ ...block, title: v || undefined })} />
      </Field>
      <div className="flex flex-col gap-2">
        {block.items.map((it, i) => (
          <RowShell key={i} onRemove={() => onChange({ ...block, items: removeAt(block.items, i) })}>
            <div className="grid grid-cols-2 gap-1.5">
              <TextInput value={it.value} ariaLabel="Value" onChange={(v) => setItem(i, { value: v })} placeholder="Value" />
              <TextInput value={it.delta ?? ""} ariaLabel="Delta" onChange={(v) => setItem(i, { delta: v || undefined })} placeholder="Delta e.g. +12%" />
            </div>
            <TextInput value={it.label} ariaLabel="Label" onChange={(v) => setItem(i, { label: v })} placeholder="Label" />
            <TextInput value={it.hint ?? ""} ariaLabel="Hint" onChange={(v) => setItem(i, { hint: v || undefined })} placeholder="Hint (optional)" />
          </RowShell>
        ))}
      </div>
      <Btn onClick={() => onChange({ ...block, items: [...block.items, { label: "Metric", value: "" }] })}>+ Add metric</Btn>
    </>
  );
}

function ChartDataForm({
  title,
  label,
  data,
  onTitle,
  onData,
}: {
  title: string | undefined;
  label: string;
  data: ChartDatum[];
  onTitle: (v: string | undefined) => void;
  onData: (d: ChartDatum[]) => void;
}) {
  const setDatum = (i: number, patch: Partial<ChartDatum>) => onData(replaceAt(data, i, { ...data[i], ...patch }));
  return (
    <>
      <Field label="Title (optional)">
        <TextInput value={title ?? ""} onChange={(v) => onTitle(v || undefined)} />
      </Field>
      <div className="flex flex-col gap-2">
        {data.map((d, i) => (
          <RowShell key={i} onRemove={() => onData(removeAt(data, i))}>
            <div className="grid grid-cols-[1fr_80px_auto] items-center gap-1.5">
              <TextInput value={d.label} ariaLabel="Label" onChange={(v) => setDatum(i, { label: v })} placeholder="Label" />
              <NumberInput value={d.value} ariaLabel="Value" onChange={(v) => setDatum(i, { value: v })} />
              <input
                type="color"
                aria-label="Color"
                title="Series color"
                value={toHex(d.color) ?? "#4f46e5"}
                onChange={(e) => setDatum(i, { color: e.target.value })}
                className="h-8 w-9 cursor-pointer rounded border"
                style={{ borderColor: "var(--border-hairline)" }}
              />
            </div>
          </RowShell>
        ))}
      </div>
      <Btn onClick={() => onData([...data, { label, value: 0, color: seriesColor(data.length) }])}>+ Add {label.toLowerCase()}</Btn>
    </>
  );
}

/** A var(--series-*) token has no hex value for the color input, so fall back to a default swatch. */
function toHex(color: string | undefined): string | undefined {
  if (!color) return undefined;
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color.trim()) ? color.trim() : undefined;
}

function LineChartForm({ block, onChange }: { block: LineChartBlock; onChange: (b: Block) => void }) {
  const setLine = (i: number, patch: Partial<ChartLine>) =>
    onChange({ ...block, lines: replaceAt(block.lines, i, { ...block.lines[i], ...patch }) });
  return (
    <>
      <Field label="Title (optional)">
        <TextInput value={block.title ?? ""} onChange={(v) => onChange({ ...block, title: v || undefined })} />
      </Field>
      <Field label="X-axis labels (comma separated)">
        <ListInput initial={listToText(block.xLabels)} onText={(v) => onChange({ ...block, xLabels: textToList(v) })} placeholder="M1, M2, M3" />
      </Field>
      <div className="flex flex-col gap-2">
        {block.lines.map((ln, i) => (
          <RowShell key={i} onRemove={() => onChange({ ...block, lines: removeAt(block.lines, i) })}>
            <div className="flex items-center gap-1.5">
              <TextInput value={ln.label} ariaLabel="Series label" onChange={(v) => setLine(i, { label: v })} placeholder="Series name" />
              <input
                type="color"
                aria-label="Line color"
                title="Line color"
                value={toHex(ln.color) ?? seriesHex(i)}
                onChange={(e) => setLine(i, { color: e.target.value })}
                className="h-8 w-9 flex-none cursor-pointer rounded border"
                style={{ borderColor: "var(--border-hairline)" }}
              />
            </div>
            <ListInput initial={numsToText(ln.points)} ariaLabel="Points" onText={(v) => setLine(i, { points: textToNums(v) })} placeholder="10, 18, 27" />
          </RowShell>
        ))}
      </div>
      <Btn onClick={() => onChange({ ...block, lines: [...block.lines, { label: "Series", points: [], color: seriesColor(block.lines.length) }] })}>
        + Add line
      </Btn>
    </>
  );
}

const SERIES_HEX = ["#4f46e5", "#0ea5e9", "#14b8a6", "#f59e0b", "#ec4899", "#8b5cf6"];
const seriesHex = (i: number) => SERIES_HEX[i % SERIES_HEX.length];

function TableForm({ block, onChange }: { block: TableBlock; onChange: (b: Block) => void }) {
  const setColumn = (ci: number, name: string) => onChange({ ...block, columns: replaceAt(block.columns, ci, name) });
  const removeColumn = (ci: number) =>
    onChange({ ...block, columns: removeAt(block.columns, ci), rows: block.rows.map((r) => removeAt(r, ci)) });
  const addColumn = () => onChange({ ...block, columns: [...block.columns, `Column ${block.columns.length + 1}`], rows: block.rows.map((r) => [...r, ""]) });
  const setCell = (ri: number, ci: number, value: TableCell) =>
    onChange({ ...block, rows: replaceAt(block.rows, ri, replaceAt(block.rows[ri], ci, value)) });
  const addRow = () => onChange({ ...block, rows: [...block.rows, block.columns.map(() => "")] });
  const removeRow = (ri: number) => onChange({ ...block, rows: removeAt(block.rows, ri) });

  return (
    <>
      <Field label="Title (optional)">
        <TextInput value={block.title ?? ""} onChange={(v) => onChange({ ...block, title: v || undefined })} />
      </Field>
      <Field label="Columns">
        <div className="flex flex-col gap-1.5">
          {block.columns.map((c, ci) => (
            <div key={ci} className="flex items-center gap-1.5">
              <TextInput value={c} ariaLabel={`Column ${ci + 1}`} onChange={(v) => setColumn(ci, v)} />
              <MiniBtn title="Remove column" danger disabled={block.columns.length <= 1} onClick={() => removeColumn(ci)}>
                ✕
              </MiniBtn>
            </div>
          ))}
        </div>
      </Field>
      <Btn onClick={addColumn}>+ Add column</Btn>

      <div className="mt-1 flex flex-col gap-2">
        {block.rows.map((row, ri) => (
          <RowShell key={ri} onRemove={() => removeRow(ri)}>
            {block.columns.map((col, ci) => (
              <TextInput
                key={ci}
                value={row[ci] === null || row[ci] === undefined ? "" : String(row[ci])}
                ariaLabel={`${col} — row ${ri + 1}`}
                onChange={(v) => setCell(ri, ci, v)}
                placeholder={col}
              />
            ))}
          </RowShell>
        ))}
      </div>
      <Btn onClick={addRow}>+ Add row</Btn>
      <Field label="Note (optional)">
        <TextInput value={block.note ?? ""} onChange={(v) => onChange({ ...block, note: v || undefined })} />
      </Field>
    </>
  );
}

function CalloutForm({ block, onChange }: { block: CalloutBlock; onChange: (b: Block) => void }) {
  return (
    <>
      <Field label="Tone">
        <Select<"info" | "success" | "warn">
          value={block.tone}
          options={[
            { value: "info", label: "Info" },
            { value: "success", label: "Success" },
            { value: "warn", label: "Warning" },
          ]}
          onChange={(v) => onChange({ ...block, tone: v })}
        />
      </Field>
      <Field label="Title (optional)">
        <TextInput value={block.title ?? ""} onChange={(v) => onChange({ ...block, title: v || undefined })} />
      </Field>
      <Field label="Body">
        <TextArea value={block.body} onChange={(v) => onChange({ ...block, body: v })} />
      </Field>
    </>
  );
}

function CtaForm({ block, onChange }: { block: CtaBlock; onChange: (b: Block) => void }) {
  return (
    <>
      <Field label="Headline">
        <TextInput value={block.headline} onChange={(v) => onChange({ ...block, headline: v })} />
      </Field>
      <Field label="Body (optional)">
        <TextArea value={block.body ?? ""} rows={2} onChange={(v) => onChange({ ...block, body: v || undefined })} />
      </Field>
      <Field label="Button label (optional)">
        <TextInput value={block.buttonLabel ?? ""} onChange={(v) => onChange({ ...block, buttonLabel: v || undefined })} />
      </Field>
      <Field label="Button link (optional)">
        <TextInput value={block.buttonHref ?? ""} onChange={(v) => onChange({ ...block, buttonHref: v || undefined })} placeholder="https://…" />
      </Field>
    </>
  );
}

function ImageForm({ block, onChange }: { block: ImageBlock; onChange: (b: Block) => void }) {
  const [error, setError] = useState<string | null>(null);
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      onChange({ ...block, src: await imageDataUrl(file) });
    } catch (err) {
      setError(err instanceof Error && err.message.startsWith("That picture") ? err.message : "That file couldn't be read as a picture.");
    }
  }
  const uploaded = block.src.startsWith("data:");
  return (
    <>
      <Field label="Upload an image">
        <input type="file" accept="image/*" onChange={(e) => void onFile(e)} className="text-xs" style={{ color: "var(--text-secondary)" }} />
      </Field>
      {error ? (
        <p role="alert" className="text-xs" style={{ color: "var(--status-critical, #D64545)" }}>
          {error}
        </p>
      ) : null}
      <Field label="Or link to one" hint={uploaded ? "Using the uploaded picture. A link here replaces it." : undefined}>
        <TextInput value={uploaded ? "" : block.src} onChange={(v) => onChange({ ...block, src: v })} placeholder="https://…" />
      </Field>
      <Field label="Alt text">
        <TextInput value={block.alt ?? ""} onChange={(v) => onChange({ ...block, alt: v || undefined })} />
      </Field>
      <Field label="Caption (optional)">
        <TextInput value={block.caption ?? ""} onChange={(v) => onChange({ ...block, caption: v || undefined })} />
      </Field>
    </>
  );
}

function SpacerForm({ block, onChange }: { block: SpacerBlock; onChange: (b: Block) => void }) {
  return (
    <Field label="Size">
      <Select<"sm" | "md" | "lg">
        value={block.size}
        options={[
          { value: "sm", label: "Small" },
          { value: "md", label: "Medium" },
          { value: "lg", label: "Large" },
        ]}
        onChange={(v) => onChange({ ...block, size: v })}
      />
    </Field>
  );
}

function LegacyForm({ block, onChange }: { block: LegacySectionBlock; onChange: (b: Block) => void }) {
  return (
    <>
      <Field label="Label">
        <TextInput value={block.label} onChange={(v) => onChange({ ...block, label: v })} />
      </Field>
      <Field label="HTML" hint="Advanced — raw section markup, sanitized on save.">
        <TextArea value={block.html} rows={8} onChange={(v) => onChange({ ...block, html: v })} />
      </Field>
    </>
  );
}

const TYPE_LABEL: Record<Block["type"], string> = {
  heading: "Heading",
  richtext: "Rich text",
  kpiGrid: "KPI grid",
  barChart: "Bar chart",
  donutChart: "Donut chart",
  lineChart: "Line chart",
  table: "Table",
  callout: "Callout",
  cta: "Call to action",
  image: "Image",
  divider: "Divider",
  spacer: "Spacer",
  legacySection: "Legacy section",
};

const DATA_TYPES: ReadonlySet<Block["type"]> = new Set(["kpiGrid", "barChart", "donutChart", "lineChart", "table"]);

/** Mount with key={block.id}: some fields hold their own text while it is being typed. */
export function BlockInspector({ block, onChange }: { block: Block; onChange: (b: Block) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
          {TYPE_LABEL[block.type]}
        </h3>
      </div>
      {block.type === "heading" ? <HeadingForm block={block} onChange={onChange} /> : null}
      {block.type === "richtext" ? <RichTextForm block={block} onChange={onChange} /> : null}
      {block.type === "kpiGrid" ? <KpiGridForm block={block} onChange={onChange} /> : null}
      {block.type === "barChart" ? (
        <ChartDataForm
          title={block.title}
          label="Bar"
          data={block.series}
          onTitle={(t) => onChange({ ...block, title: t } as BarChartBlock)}
          onData={(d) => onChange({ ...block, series: d } as BarChartBlock)}
        />
      ) : null}
      {block.type === "donutChart" ? (
        <ChartDataForm
          title={block.title}
          label="Segment"
          data={block.segments}
          onTitle={(t) => onChange({ ...block, title: t } as DonutChartBlock)}
          onData={(d) => onChange({ ...block, segments: d } as DonutChartBlock)}
        />
      ) : null}
      {block.type === "lineChart" ? <LineChartForm block={block} onChange={onChange} /> : null}
      {block.type === "table" ? <TableForm block={block} onChange={onChange} /> : null}
      {block.type === "callout" ? <CalloutForm block={block} onChange={onChange} /> : null}
      {block.type === "cta" ? <CtaForm block={block} onChange={onChange} /> : null}
      {block.type === "image" ? <ImageForm block={block} onChange={onChange} /> : null}
      {block.type === "spacer" ? <SpacerForm block={block} onChange={onChange} /> : null}
      {block.type === "legacySection" ? <LegacyForm block={block} onChange={onChange} /> : null}
      {block.type === "divider" ? (
        <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
          A horizontal rule. Nothing to configure.
        </p>
      ) : null}
      {DATA_TYPES.has(block.type) ? (
        <Field label="Source" hint="Printed under the block, so the client can see where the numbers come from.">
          <TextInput value={block.source ?? ""} onChange={(v) => onChange({ ...block, source: v || undefined })} placeholder="e.g. Semrush, 12 Dec 2026" />
        </Field>
      ) : null}
    </div>
  );
}

export { TYPE_LABEL };
