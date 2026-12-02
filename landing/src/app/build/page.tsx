import { CommandBuilder } from "@/components/command-builder";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { StackForgeChatbot } from "@/components/chatbot/stackforge-chatbot";
import { fetchNpmWeeklyDownloads } from "@/lib/npm-downloads";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/build");

export default async function BuildCommandPage() {
  const npmStats = await fetchNpmWeeklyDownloads();
  const weeklyDownloads = npmStats?.downloads ?? null;

  return (
    <>
      <Navbar weeklyDownloads={weeklyDownloads} />
      <main className="border-t border-white/10 px-4 py-10 sm:px-6 sm:py-14">
        <div className="mx-auto max-w-6xl">
          <Breadcrumbs label="Build your command" path="/build" />
          <CommandBuilder variant="page" />
        </div>
      </main>
      <Footer />
      <StackForgeChatbot />
    </>
  );
}
