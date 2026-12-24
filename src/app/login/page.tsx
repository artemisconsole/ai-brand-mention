import type { Metadata } from "next";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  // Only a path on this site: "//host" and "/\host" would leave it.
  const target = typeof next === "string" && /^\/(?![/\\])/.test(next) ? next : "/proposal-pitching";
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-5 px-4 py-16">
      <h1 className="text-2xl font-semibold" style={{ color: "var(--text-primary)" }}>
        AI Brand Mention
      </h1>
      <LoginForm target={target} />
    </main>
  );
}
