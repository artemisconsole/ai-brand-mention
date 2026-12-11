/**
 * Report Studio — embed 404 boundary.
 *
 * Minimal, chrome-free message for the iframe context (missing / invalid / unpublished report).
 */
export default function EmbedNotFound() {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: 160,
        padding: "32px 16px",
        background: "#fff",
        fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
        fontSize: 13,
        color: "#64748b",
        textAlign: "center",
      }}
    >
      Report not found or not published.
    </div>
  );
}
