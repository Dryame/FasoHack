import type { Metadata } from 'next';
import { OrganizationPublicClient } from './organization-public-client';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const res = await fetch(`${API_BASE}/public/organizations/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error('Not found');
    }
    const org = (await res.json()) as {
      name: string;
      description?: string | null;
      logoUrl?: string | null;
    };
    const title = `${org.name} — FasoHack`;
    const description =
      org.description?.slice(0, 160) || `Organisation partenaire sur FasoHack.`;
    return {
      title,
      description,
      openGraph: {
        title,
        description,
        type: 'website',
        ...(org.logoUrl ? { images: [{ url: org.logoUrl }] } : {}),
      },
    };
  } catch {
    return {
      title: 'Organisation — FasoHack',
      description: 'Profil public organisation sur FasoHack.',
    };
  }
}

export default async function OrganizationPublicPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <OrganizationPublicClient slug={slug} />;
}
