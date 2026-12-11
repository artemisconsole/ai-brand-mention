"use client";

/**
 * Report Studio editor — per-block inspector (typed edit forms).
 *
 * Pure controlled forms: every change produces a NEW block object handed up via `onChange` (never
 * mutates the incoming block), which keeps the React-compiler lint happy and autosave honest.
 */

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
import { seriesColor } from "@/lib/report-builder/document";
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
    .map((p) => Number(p.trim()))
    .filter((n) => Number.isFinite(n));
const listToText = (xs: string[]) => xs.join(", ");
const textToList = (t: string): string[] => t.split(",").map((p) => p.trim()).filter(Boolean);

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
      <Btn onClick={() => onChange({ ...block, items: [...block.items, { label: "Metric", value: "0" }] })}>+ Add metric</Btn>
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
        <TextInput value={listToText(block.xLabels)} onChange={(v) => onChange({ ...block, xLabels: textToList(v) })} placeholder="M1, M2, M3" />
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
            <TextInput value={numsToText(ln.points)} ariaLabel="Points" onChange={(v) => setLine(i, { points: textToNums(v) })} placeholder="10, 18, 27" />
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
  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => onChange({ ...block, src: String(reader.result) });
    reader.readAsDataURL(file);
  }
  return (
    <>
      <Field label="Image URL or data URL">
        <TextInput value={block.src} onChange={(v) => onChange({ ...block, src: v })} placeholder="https://… or upload below" />
      </Field>
      <Field label="Upload an image" hint="Reads the file into a data URL stored with the block.">
        <input type="file" accept="image/*" onChange={onFile} className="text-xs" style={{ color: "var(--text-secondary)" }} />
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

export function BlockInspector({ block, onChange }: { block: Block; onChange: (b: Block) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
          {TYPE_LABEL[block.type]}
        </h3>
        <span className="text-[11px] tabular-nums" style={{ color: "var(--text-secondary)" }}>
          {block.id}
        </span>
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
    </div>
  );
}

export { TYPE_LABEL };
