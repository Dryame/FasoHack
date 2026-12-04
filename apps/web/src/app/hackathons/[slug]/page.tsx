import type { Metadata } from 'next';
import { HackathonDetailClient } from './hackathon-detail-client';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const res = await fetch(`${API_BASE}/public/hackathons/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error('Not found');
    }
    const h = (await res.json()) as {
      slug: string;
      bannerUrl?: string | null;
      resolvedTranslation?: { title?: string; theme?: string; description?: string } | null;
      translations?: Array<{ title?: string; theme?: string; description?: string }>;
    };
    const tr = h.resolvedTranslation ?? h.translations?.[0];
    const title = tr?.title ? `${tr.title} — FasoHack` : `${slug} — FasoHack`;
    const description =
      tr?.description?.slice(0, 160) ||
      tr?.theme ||
      'Découvrez et participez à ce hackathon au Burkina Faso sur FasoHack.';
    return {
      title,
      description,
      openGraph: {
        title,
        description,
        type: 'website',
        ...(h.bannerUrl ? { images: [{ url: h.bannerUrl }] } : {}),
      },
      twitter: {
        card: h.bannerUrl ? 'summary_large_image' : 'summary',
        title,
        description,
      },
    };
  } catch {
    return {
      title: 'Hackathon — FasoHack',
      description: 'Découvrez les hackathons organisés au Burkina Faso sur FasoHack.',
    };
  }
}

export default async function HackathonDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <HackathonDetailClient slug={slug} />;
}
