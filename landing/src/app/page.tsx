import { ResourceShowcase } from "@/components/resource-showcase";
import { Architecture } from "@/components/architecture";
import { CliFlags } from "@/components/cli-flags";
import { Features } from "@/components/features";
import { TechStack } from "@/components/tech-stack";
import { FinalCallToAction } from "@/components/footer";
import { Hero } from "@/components/hero";
import { UsageDocs } from "@/components/usage-docs";
import { fetchNpmWeeklyDownloads } from "@/lib/npm-downloads";
import { JsonLd } from "@/components/json-ld";
import { pageMetadata, publicPages, siteName, siteUrl } from "@/lib/seo";

export const metadata = pageMetadata("/");
const homepageUrl = new URL("/", siteUrl).href;

export default async function HomePage() {
  const npmStats = await fetchNpmWeeklyDownloads();
  const weeklyDownloads = npmStats?.downloads ?? null;

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebSite",
              name: siteName,
              alternateName: ["StackForge CLI", "create-stackforge-app"],
              url: homepageUrl,
            },
            {
              "@type": "SoftwareSourceCode",
              name: "create-stackforge-app",
              description: publicPages["/"].description,
              codeRepository: "https://github.com/Aitaouss/StackForge",
              programmingLanguage: "TypeScript",
              url: homepageUrl,
              image: new URL("/apple-icon.png", siteUrl).href,
              author: {
                "@type": "Person",
                name: "Aimen Taoussi",
                url: "https://github.com/Aitaouss",
              },
            },
          ],
        }}
      />
      <main id="main-content">
        <Hero weeklyDownloads={weeklyDownloads} />
        <TechStack />
        <Features />
        <ResourceShowcase />
        <Architecture />
        <CliFlags />
        <UsageDocs />
        <FinalCallToAction />
      </main>
    </>
  );
}
