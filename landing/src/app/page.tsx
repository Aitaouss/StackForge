import { Architecture } from "@/components/architecture";
import { CliFlags } from "@/components/cli-flags";
import { Features } from "@/components/features";
import { TechStack } from "@/components/tech-stack";
import { FinalCallToAction } from "@/components/footer";
import { Hero } from "@/components/hero";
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
      <main id="main-content">
        <Hero weeklyDownloads={weeklyDownloads} />
        <TechStack />
        <Features />
        <Architecture />
        <CliFlags />
        <UsageDocs />
        <FinalCallToAction />
      </main>
    </>
  );
}
