import { DocsContent } from "@/components/docs-content";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { StackForgeChatbot } from "@/components/chatbot/stackforge-chatbot";
import { fetchNpmWeeklyDownloads } from "@/lib/npm-downloads";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/docs");

export default async function DocsPage() {
  const npmStats = await fetchNpmWeeklyDownloads();
  const weeklyDownloads = npmStats?.downloads ?? null;

  return (
    <>
      <Navbar weeklyDownloads={weeklyDownloads} />
      <main className="border-t border-white/10 px-4 py-16 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <Breadcrumbs label="Documentation" path="/docs" />
        </div>
        <DocsContent />
      </main>
      <Footer />
      <StackForgeChatbot />
    </>
  );
}
