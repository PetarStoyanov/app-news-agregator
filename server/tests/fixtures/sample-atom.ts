// A small Atom 1.0 feed. rss-parser normalizes Atom <entry> into the same item
// shape (title, link, isoDate, contentSnippet), which the pipeline relies on.
export const SAMPLE_ATOM = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Science Wire</title>
  <link href="https://science.example.com" />
  <updated>2026-06-18T10:00:00Z</updated>
  <entry>
    <title>Mars mission update</title>
    <link href="https://science.example.com/mars-update" />
    <id>https://science.example.com/mars-update</id>
    <updated>2026-06-18T08:00:00Z</updated>
    <summary>The rover sends back new images.</summary>
  </entry>
  <entry>
    <title>Quantum computing milestone</title>
    <link href="https://science.example.com/quantum" />
    <id>https://science.example.com/quantum</id>
    <updated>2026-06-17T14:00:00Z</updated>
    <content type="html">&lt;p&gt;A new qubit record was set.&lt;/p&gt;</content>
  </entry>
</feed>`;
