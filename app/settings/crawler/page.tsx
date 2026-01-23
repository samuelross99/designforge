'use client';

import { useSettings } from '../settings-context';
import { SettingsSection, NumberInput } from '../_components/settings-ui';

export default function CrawlerSettingsPage() {
  const { settings, updateCrawler } = useSettings();

  if (!settings) return null;

  return (
    <SettingsSection
      title="Crawler Settings"
      description="Configure how the link crawler discovers pages on your site"
    >
      <NumberInput
        value={settings.crawler.maxDepth}
        onChange={(v) => updateCrawler({ maxDepth: v })}
        label="Maximum Depth"
        description="How many levels deep to follow links (1-10)"
        min={1}
        max={10}
      />
      <NumberInput
        value={settings.crawler.maxPages}
        onChange={(v) => updateCrawler({ maxPages: v })}
        label="Maximum Pages"
        description="Maximum number of pages to crawl (1-500)"
        min={1}
        max={500}
      />
      <NumberInput
        value={settings.crawler.concurrency}
        onChange={(v) => updateCrawler({ concurrency: v })}
        label="Concurrency"
        description="Number of pages to crawl simultaneously (1-10)"
        min={1}
        max={10}
      />
      <NumberInput
        value={settings.crawler.timeout / 1000}
        onChange={(v) => updateCrawler({ timeout: v * 1000 })}
        label="Page Timeout (seconds)"
        description="Maximum time to wait for a page to load"
        min={5}
        max={120}
      />
    </SettingsSection>
  );
}
