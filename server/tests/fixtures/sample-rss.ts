// A small but realistic RSS 2.0 feed used by the pipeline tests. Includes an
// enclosure image, a content:encoded body with an inline <img>, and a duplicate
// item (same link with tracking params) to exercise dedup.
export const SAMPLE_RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>Tech Daily</title>
    <link>https://tech.example.com</link>
    <description>Tech news</description>
    <item>
      <title>AI breakthrough announced</title>
      <link>https://tech.example.com/articles/ai-breakthrough</link>
      <description>Researchers reveal a new model.</description>
      <pubDate>Tue, 17 Jun 2026 09:00:00 GMT</pubDate>
      <enclosure url="https://tech.example.com/img/ai.jpg" type="image/jpeg" length="12345" />
    </item>
    <item>
      <title>Climate summit recap</title>
      <link>https://tech.example.com/articles/climate-summit</link>
      <content:encoded xmlns:content="http://purl.org/rss/1.0/modules/content/"><![CDATA[<p>Leaders met to discuss <b>climate</b> policy.</p><img src="https://tech.example.com/img/climate.png" />]]></content:encoded>
      <pubDate>Mon, 16 Jun 2026 12:30:00 GMT</pubDate>
    </item>
    <item>
      <title>AI breakthrough announced</title>
      <link>https://tech.example.com/articles/ai-breakthrough?utm_source=newsletter&amp;utm_medium=email</link>
      <description>Duplicate of the first item via a tracked URL.</description>
      <pubDate>Tue, 17 Jun 2026 09:05:00 GMT</pubDate>
    </item>
  </channel>
</rss>`;
