'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { fetchApi } from '../../lib/api/client';

interface UserPayload {
  sub: string;
  email: string;
  role: string;
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Appel à la route protégée par le JwtAuthGuard
    fetchApi<{ user: UserPayload }>('/auth/me')
      .then((data) => {
        setUser(data.user);
      })
      .catch((err) => {
        setError('Session introuvable. Veuillez vous reconnecter.');
        // Si le cookie est invalide, on renvoie vers le login
        setTimeout(() => router.push('/login'), 2000);
      });
  }, [router]);

  if (error) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <div className="bg-red-50 text-red-600 p-6 rounded-lg text-center">
          {error}
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <p className="text-gray-500">Chargement de votre profil...</p>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6">
      <div className="w-full max-w-md bg-white rounded-lg shadow-md p-8 text-center">
        <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
          {user.email.charAt(0).toUpperCase()}
        </div>
        <h1 className="text-2xl font-bold mb-2">Bienvenue !</h1>
        <p className="text-gray-500 mb-6">Vous êtes connecté en tant que <strong>{user.role}</strong></p>
        
        <div className="bg-gray-50 p-4 rounded-lg text-left text-sm mb-6">
          <p><strong>Email :</strong> {user.email}</p>
          <p><strong>ID :</strong> {user.sub}</p>
        </div>

        <button 
          onClick={() => {
            // On supprimera le cookie proprement plus tard
            router.push('/');
          }}
          className="text-blue-600 hover:underline text-sm"
        >
          Retour à l'accueil
        </button>
      </div>
    </main>
  );
}
