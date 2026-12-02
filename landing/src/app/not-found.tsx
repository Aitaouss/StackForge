import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-20">
      <h1 className="text-3xl font-bold">Page not found</h1>
      <p className="mt-4 text-zinc-400">This StackForge page may have moved or been removed.</p>
      <Link href="/" className="mt-6 inline-block text-emerald-400 underline">
        Back to StackForge
      </Link>
    </main>
  );
}
