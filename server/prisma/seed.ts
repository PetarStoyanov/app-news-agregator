import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

// Standalone seed: uses its own client and disconnects at the end. Idempotent
// via upsert so it can be re-run safely. For manual testing only.
const prisma = new PrismaClient();

async function main(): Promise<void> {
  const email = 'demo@example.com';
  const passwordHash = await bcrypt.hash('password123', 12);

  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, passwordHash },
  });

  const sources = [
    { url: 'http://feeds.bbci.co.uk/news/rss.xml', title: 'BBC News' },
    { url: 'https://feeds.arstechnica.com/arstechnica/index', title: 'Ars Technica' },
  ];
  for (const source of sources) {
    await prisma.source.upsert({
      where: { userId_url: { userId: user.id, url: source.url } },
      update: { title: source.title },
      create: { userId: user.id, url: source.url, title: source.title },
    });
  }

  const keywords = ['ai', 'climate', 'space'];
  for (const keyword of keywords) {
    await prisma.topic.upsert({
      where: { userId_keyword: { userId: user.id, keyword } },
      update: {},
      create: { userId: user.id, keyword },
    });
  }

  console.log(`Seeded user ${email} with ${sources.length} sources and ${keywords.length} topics.`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
