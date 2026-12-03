import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main-content" className="sf-shell sf-inner-page">
      <h1 className="sf-page-title">Page not found</h1>
      <p className="sf-lead">This StackForge page may have moved or been removed.</p>
      <Link href="/" className="sf-action mt-6">
        Back to StackForge
      </Link>
    </main>
  );
}
