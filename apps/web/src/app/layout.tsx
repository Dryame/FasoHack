import type { Metadata } from 'next';
import './globals.css';
import { AppProvider } from '../lib/context/app-context';
import { AppShell } from '../components/layout/app-shell';

export const metadata: Metadata = {
  title: 'FasoHack — Plateforme de gestion des hackathons',
  description: "La plateforme centrale pour l'organisation et la participation aux hackathons au Burkina Faso.",
  manifest: '/manifest.webmanifest',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body className="antialiased">
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
