/**
 * Report Studio — block registry (render).
 *
 * Pure, isomorphic React: no "use client", no hooks, no window — so the SAME component renders a block
 * in the editor preview, the public /r/{id} server component, the embed iframe, and the print/PDF path.
 * Charts are inline SVG (no chart library) and reference the studio `--series-*` / `--p-*` theme vars.
 *
 * Trust: `richtext` and `legacySection` HTML is sanitized at save time (server), so rendering it here
 * with dangerouslySetInnerHTML is safe. This component never sanitizes — keep it dependency-free.
 */

import type {
  BarChartBlock,
  Block,
  CalloutBlock,
  CtaBlock,
  DonutChartBlock,
  HeadingBlock,
  ImageBlock,
  KpiGridBlock,
  LegacySectionBlock,
  LineChartBlock,
  RichTextBlock,
  SpacerBlock,
  TableBlock,
} from "@/lib/report-builder/document";
import { studioSeriesVar } from "@/lib/report-builder/theme";

function colorFor(explicit: string | undefined, i: number): string {
  return explicit && explicit.trim() ? explicit : studioSeriesVar(i);
}

function Heading({ block }: { block: HeadingBlock }) {
  const cls = block.level === 1 ? "rs-h1" : block.level === 3 ? "rs-h3" : "rs-h2";
  return (
    <div className="rs-block">
      {block.eyebrow ? <p className="rs-eyebrow">{block.eyebrow}</p> : null}
      {block.level === 1 ? (
        <h2 className={cls}>{block.text}</h2>
      ) : block.level === 3 ? (
        <h4 className={cls}>{block.text}</h4>
      ) : (
        <h3 className={cls}>{block.text}</h3>
      )}
    </div>
  );
}

function RichText({ block }: { block: RichTextBlock }) {
  return <div className="rs-block rs-richtext" dangerouslySetInnerHTML={{ __html: block.html }} />;
}

function KpiGrid({ block }: { block: KpiGridBlock }) {
  return (
    <div className="rs-block">
      {block.title ? <p className="rs-card-title">{block.title}</p> : null}
      <div className="rs-kpi-grid">
        {block.items.map((it, i) => {
          const dir = it.delta?.trim().startsWith("-") ? "down" : "up";
          return (
            <div className="rs-kpi" key={i}>
              <div className="rs-kpi-value">{it.value}</div>
              <div className="rs-kpi-label">{it.label}</div>
              {it.delta ? <div className={`rs-kpi-delta ${dir}`}>{it.delta}</div> : null}
              {it.hint ? <div className="rs-note" style={{ marginTop: 4 }}>{it.hint}</div> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BarChart({ block }: { block: BarChartBlock }) {
  const max = Math.max(1, ...block.series.map((s) => s.value));
  return (
    <div className="rs-block rs-card">
      {block.title ? <p className="rs-card-title">{block.title}</p> : null}
      {block.series.map((s, i) => (
        <div className="rs-bar-row" key={i}>
          <span className="rs-bar-label" title={s.label}>{s.label}</span>
          <span className="rs-bar-track">
            <span className="rs-bar-fill" style={{ width: `${(s.value / max) * 100}%`, background: colorFor(s.color, i) }} />
          </span>
          <span className="rs-bar-val">
            {s.value}
            {block.unit ?? ""}
          </span>
        </div>
      ))}
    </div>
  );
}

function DonutChart({ block }: { block: DonutChartBlock }) {
  const total = block.segments.reduce((a, s) => a + Math.max(0, s.value), 0) || 1;
  const R = 54;
  const C = 2 * Math.PI * R;
  // Precompute each segment's dash length + cumulative start offset without mutating across render.
  const seg = block.segments.reduce<{ items: { dash: number; offset: number; color: string }[]; acc: number }>(
    (state, s, i) => {
      const dash = (Math.max(0, s.value) / total) * C;
      state.items.push({ dash, offset: state.acc, color: colorFor(s.color, i) });
      return { items: state.items, acc: state.acc + dash };
    },
    { items: [], acc: 0 },
  ).items;
  const arcs = seg.map((s, i) => (
    <circle
      key={i}
      cx="70"
      cy="70"
      r={R}
      fill="none"
      stroke={s.color}
      strokeWidth="22"
      strokeDasharray={`${s.dash} ${C - s.dash}`}
      strokeDashoffset={-s.offset}
      transform="rotate(-90 70 70)"
    />
  ));
  return (
    <div className="rs-block rs-card">
      {block.title ? <p className="rs-card-title">{block.title}</p> : null}
      <div className="rs-donut-wrap">
        <svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label={block.title ?? "Donut chart"}>
          {arcs}
          {block.centerLabel ? (
            <text x="70" y="75" textAnchor="middle" fontSize="18" fontWeight="800" fill="var(--rs-ink)">
              {block.centerLabel}
            </text>
          ) : null}
        </svg>
        <div className="rs-legend">
          {block.segments.map((s, i) => (
            <div className="rs-legend-row" key={i}>
              <span className="rs-swatch" style={{ background: colorFor(s.color, i) }} />
              <span>{s.label}</span>
              <strong style={{ marginLeft: "auto", paddingLeft: 12 }}>{Math.round((Math.max(0, s.value) / total) * 100)}%</strong>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function LineChart({ block }: { block: LineChartBlock }) {
  const W = 620;
  const H = 220;
  const padL = 36;
  const padB = 24;
  const padT = 12;
  const padR = 12;
  const allPts = block.lines.flatMap((l) => l.points);
  const max = Math.max(1, ...allPts);
  const min = Math.min(0, ...allPts);
  const n = Math.max(1, block.xLabels.length);
  const x = (i: number) => padL + (i * (W - padL - padR)) / Math.max(1, n - 1);
  const y = (v: number) => padT + (H - padT - padB) * (1 - (v - min) / (max - min || 1));
  const gridY = [0, 0.25, 0.5, 0.75, 1].map((f) => padT + (H - padT - padB) * f);
  return (
    <div className="rs-block rs-card">
      {block.title ? <p className="rs-card-title">{block.title}</p> : null}
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={block.title ?? "Line chart"}>
        {gridY.map((gy, i) => (
          <line key={i} x1={padL} y1={gy} x2={W - padR} y2={gy} stroke="var(--rs-border)" strokeWidth="1" />
        ))}
        {block.lines.map((ln, li) => {
          const d = ln.points.map((p, i) => `${i === 0 ? "M" : "L"} ${x(i).toFixed(1)} ${y(p).toFixed(1)}`).join(" ");
          return <path key={li} d={d} fill="none" stroke={colorFor(ln.color, li)} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />;
        })}
        {block.xLabels.map((lbl, i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--rs-muted)">
            {lbl}
          </text>
        ))}
      </svg>
      {block.lines.length > 1 ? (
        <div className="rs-legend" style={{ flexDirection: "row", gap: 16, marginTop: 8 }}>
          {block.lines.map((ln, i) => (
            <div className="rs-legend-row" key={i}>
              <span className="rs-swatch" style={{ background: colorFor(ln.color, i) }} />
              <span>{ln.label}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Table({ block }: { block: TableBlock }) {
  return (
    <div className="rs-block rs-card">
      {block.title ? <p className="rs-card-title">{block.title}</p> : null}
      <table className="rs-table">
        <thead>
          <tr>
            {block.columns.map((c, i) => (
              <th key={i}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row, ri) => (
            <tr key={ri}>
              {block.columns.map((_, ci) => (
                <td key={ci}>{row[ci] === null || row[ci] === undefined ? "—" : String(row[ci])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {block.note ? <p className="rs-note">{block.note}</p> : null}
    </div>
  );
}

function Callout({ block }: { block: CalloutBlock }) {
  return (
    <div className={`rs-block rs-callout ${block.tone}`}>
      {block.title ? <p className="rs-callout-title">{block.title}</p> : null}
      <p className="rs-callout-body">{block.body}</p>
    </div>
  );
}

function Cta({ block }: { block: CtaBlock }) {
  return (
    <div className="rs-block rs-cta">
      <p className="rs-cta-headline">{block.headline}</p>
      {block.body ? <p className="rs-cta-body">{block.body}</p> : null}
      {block.buttonLabel ? (
        <a className="rs-cta-btn" href={block.buttonHref || "#"}>
          {block.buttonLabel}
        </a>
      ) : null}
    </div>
  );
}

function ImageBlockView({ block }: { block: ImageBlock }) {
  if (!block.src) return null;
  return (
    <figure className="rs-block" style={{ margin: 0 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="rs-img" src={block.src} alt={block.alt ?? ""} />
      {block.caption ? <figcaption className="rs-img-cap">{block.caption}</figcaption> : null}
    </figure>
  );
}

function Spacer({ block }: { block: SpacerBlock }) {
  return <div className={`rs-spacer-${block.size}`} aria-hidden />;
}

function LegacySection({ block }: { block: LegacySectionBlock }) {
  return <div className="rs-block rs-legacy" dangerouslySetInnerHTML={{ __html: block.html }} />;
}

/** Render a single block. Exhaustive over BlockType. */
export function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case "heading":
      return <Heading block={block} />;
    case "richtext":
      return <RichText block={block} />;
    case "kpiGrid":
      return <KpiGrid block={block} />;
    case "barChart":
      return <BarChart block={block} />;
    case "donutChart":
      return <DonutChart block={block} />;
    case "lineChart":
      return <LineChart block={block} />;
    case "table":
      return <Table block={block} />;
    case "callout":
      return <Callout block={block} />;
    case "cta":
      return <Cta block={block} />;
    case "image":
      return <ImageBlockView block={block} />;
    case "divider":
      return <hr className="rs-divider" />;
    case "spacer":
      return <Spacer block={block} />;
    case "legacySection":
      return <LegacySection block={block} />;
    default:
      return null;
  }
}

/** Render the full ordered block list (document body). Used by live view, embed, and PDF. */
export function BlockList({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b) => (
        <BlockView key={b.id} block={b} />
      ))}
    </>
  );
}
