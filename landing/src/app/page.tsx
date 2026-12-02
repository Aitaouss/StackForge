import { Architecture } from "@/components/architecture";
import { CliFlags } from "@/components/cli-flags";
import { Features } from "@/components/features";
import { TechStack } from "@/components/tech-stack";
import { Footer } from "@/components/footer";
import { Hero } from "@/components/hero";
import { Navbar } from "@/components/navbar";
import { StackForgeChatbot } from "@/components/chatbot/stackforge-chatbot";
import { UsageDocs } from "@/components/usage-docs";
import { fetchNpmWeeklyDownloads } from "@/lib/npm-downloads";
import { JsonLd } from "@/components/json-ld";
import { pageMetadata, publicPages, siteUrl } from "@/lib/seo";

export const metadata = pageMetadata("/");

export default async function HomePage() {
  const npmStats = await fetchNpmWeeklyDownloads();
  const weeklyDownloads = npmStats?.downloads ?? null;

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            { "@type": "WebSite", name: "StackForge", url: new URL("/", siteUrl).href },
            {
              "@type": "SoftwareSourceCode",
              name: "create-stackforge-app",
              description: publicPages["/"].description,
              codeRepository: "https://github.com/Aitaouss/StackForge",
              programmingLanguage: "TypeScript",
              url: new URL("/", siteUrl).href,
            },
          ],
        }}
      />
      <Navbar weeklyDownloads={weeklyDownloads} />
      <main>
        <Hero />
        <TechStack />
        <Features />
        <Architecture />
        <CliFlags />
        <UsageDocs />
      </main>
      <Footer />
      <StackForgeChatbot />
    </>
  );
}
