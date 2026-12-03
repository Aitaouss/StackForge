export async function fetchGitHubStars(): Promise<number | null> {
  try {
    const response = await fetch("https://api.github.com/repos/Aitaouss/StackForge", {
      headers: { Accept: "application/vnd.github+json" },
      next: { revalidate: 3600 },
    });
    if (!response.ok) return null;

    const { stargazers_count: count } = await response.json();
    return Number.isSafeInteger(count) && count >= 0 ? count : null;
  } catch {
    return null;
  }
}
