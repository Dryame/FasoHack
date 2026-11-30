import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'FasoHack - Plateforme de gestion des hackathons',
  description: 'La plateforme centrale pour l\'organisation et la participation aux hackathons au Burkina Faso.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr">
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
