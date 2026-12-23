/**
 * Report Studio — public live view 404 boundary.
 *
 * Rendered when `/r/[id]` is missing, has an invalid id, or is unpublished. Deliberately generic ("not
 * found OR not published") so an unpublished report doesn't leak its existence. Pure server component,
 * self-contained styles (the live view's theme CSS isn't loaded on this boundary).
 */
export default function ReportNotFound() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px 16px",
        background: "#eef1f6",
        fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
      }}
    >
      <div style={{ textAlign: "center", maxWidth: 420 }}>
        <div
          style={{
            width: 48,
            height: 48,
            margin: "0 auto 18px",
            borderRadius: 14,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#fff",
            border: "1px solid #e2e8f0",
            fontSize: 22,
          }}
          aria-hidden="true"
        >
          🔍
        </div>
        <h1 style={{ fontSize: 20, fontWeight: 700, color: "#0f172a", margin: "0 0 8px" }}>
          Report not found or not published
        </h1>
        <p style={{ fontSize: 14, color: "#64748b", margin: 0, lineHeight: 1.5 }}>
          This link may be incorrect, or the report hasn&apos;t been published yet. Check with whoever
          shared it with you.
        </p>
        <p style={{ fontSize: 12, color: "#94a3b8", marginTop: 28 }}>Made with Report Studio</p>
      </div>
    </div>
  );
}
