'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { fetchApi, ApiError } from '../../../lib/api/client';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      await fetchApi('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Impossible de contacter le serveur.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white font-sans">
      
      {/* --- HEADER / NAV BAR --- */}
      <header className="w-full bg-white h-20 flex items-center px-6 lg:px-12 z-50 relative shrink-0">
        <Link href="/">
          <Image src="/images/logo.png" alt="FasoHack Logo" width={160} height={45} className="object-contain" priority />
        </Link>
      </header>

      {/* --- CONTENU PRINCIPAL --- */}
      <main className="flex-1 flex flex-col lg:flex-row relative">
        
        {/* --- COLONNE GAUCHE (Nouvelle Maquette) --- */}
        <div className="hidden lg:flex lg:w-1/2 flex-col relative bg-[#F8FAFC] overflow-hidden pt-10 px-12">
          
          {/* Forme décorative de fond (simule le design de la maquette) */}
          <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-green-50 rounded-bl-full opacity-50 pointer-events-none"></div>

          {/* Contenu Textuel */}
          <div className="relative z-10 max-w-xl">
            <span className="inline-flex items-center gap-2 bg-white text-green-800 font-bold px-4 py-1.5 rounded-full text-sm mb-6 shadow-sm border border-green-100">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"></path></svg>
              Souveraineté Numérique
            </span>
            
            <h1 className="text-5xl xl:text-6xl font-extrabold text-green-900 leading-[1.1] mb-4">
              Bienvenue sur <br />
              <span className="text-green-700">Faso</span><span className="text-yellow-500">Hack</span>
            </h1>
            
            <p className="text-lg text-gray-800 mb-10 font-medium leading-relaxed max-w-md">
              La plateforme de référence pour découvrir, organiser et participer aux hackathons au Burkina Faso.
            </p>

            {/* Séparateurs et Icônes (style maquette) */}
            <div className="flex items-center gap-6 divide-x divide-gray-300">
              <div className="flex flex-col items-center text-center pr-6">
                <svg className="w-8 h-8 text-green-800 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
                <span className="text-sm font-bold text-gray-800 leading-tight">Innover<br/>ensemble</span>
              </div>
              <div className="flex flex-col items-center text-center px-6">
                <svg className="w-8 h-8 text-green-800 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"></path></svg>
                <span className="text-sm font-bold text-gray-800 leading-tight">Développer<br/>vos talents</span>
              </div>
              <div className="flex flex-col items-center text-center pl-6">
                <svg className="w-8 h-8 text-green-800 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"></path></svg>
                <span className="text-sm font-bold text-gray-800 leading-tight">Construire<br/>le numérique</span>
              </div>
            </div>
          </div>

          {/* Image du bas */}
          <div className="absolute bottom-0 left-0 w-full h-[55%] z-0">
             <Image 
              src="/images/accueil.png" 
              alt="Étudiants FasoHack" 
              fill 
              className="object-cover object-top" 
              priority
            />
            {/* Dégradé pour fondre l'image avec le haut */}
            <div className="absolute top-0 left-0 w-full h-24 bg-gradient-to-b from-[#F8FAFC] to-transparent"></div>
          </div>
        </div>

        {/* --- COLONNE DROITE (Formulaire) --- */}
        <div className="flex-1 flex items-center justify-center p-6 lg:p-12 z-10 bg-white">
          <div className="w-full max-w-md bg-white rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.08)] p-8 lg:p-10 border border-gray-100">
            
            <div className="text-center mb-8">
              <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-green-600" fill="currentColor" viewBox="0 0 20 20"><path d="M9 6a3 3 0 11-6 0 3 3 0 016 0zM17 6a3 3 0 11-6 0 3 3 0 016 0zM12.93 17c.046-.327.07-.66.07-1a6.97 6.97 0 00-1.5-4.33A5 5 0 0119 16v1h-6.07zM6 11a5 5 0 015 5v1H1v-1a5 5 0 015-5z"></path></svg>
              </div>
              <h2 className="text-2xl font-bold text-gray-900">Se connecter</h2>
              <p className="text-gray-500 mt-2 text-sm">Accédez à votre espace pour continuer votre aventure hackathon.</p>
            </div>

            {error && (
              <div className="bg-red-50 text-red-600 p-3 rounded-lg mb-6 text-sm text-center font-medium">
                {error}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-5">
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <svg className="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path></svg>
                </div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="block w-full pl-10 pr-3 py-3 border border-gray-300 rounded-xl focus:ring-green-600 focus:border-green-600 outline-none sm:text-sm transition-colors"
                  placeholder="Adresse e-mail"
                  required
                />
              </div>

              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <svg className="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
                </div>
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="block w-full pl-10 pr-10 py-3 border border-gray-300 rounded-xl focus:ring-green-600 focus:border-green-600 outline-none sm:text-sm transition-colors"
                  placeholder="Mot de passe"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center"
                >
                  <svg className="h-5 w-5 text-gray-400 hover:text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                </button>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <input id="remember-me" type="checkbox" className="h-4 w-4 text-green-700 focus:ring-green-600 border-gray-300 rounded cursor-pointer" />
                  <label htmlFor="remember-me" className="ml-2 block text-sm text-gray-700 font-medium cursor-pointer">Se souvenir de moi</label>
                </div>
                <div className="text-sm">
                  <a href="#" className="font-semibold text-green-800 hover:text-green-700">Mot de passe oublié ?</a>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent rounded-xl shadow-sm text-sm font-bold text-white bg-green-800 hover:bg-green-900 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-600 transition-colors disabled:opacity-50"
              >
                {isLoading ? 'Connexion...' : (
                  <>
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1"></path></svg>
                    Se connecter
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 flex items-center">
              <div className="flex-grow border-t border-gray-200"></div>
              <span className="flex-shrink-0 mx-4 text-gray-400 text-sm font-medium">OU</span>
              <div className="flex-grow border-t border-gray-200"></div>
            </div>

            <button type="button" className="mt-6 w-full flex justify-center items-center gap-2 py-3 px-4 border border-gray-300 rounded-xl shadow-sm bg-white text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors">
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              Continuer avec Google
            </button>

            <div className="mt-8 bg-[#F4F9F4] p-4 rounded-xl flex items-center justify-center gap-3 border border-green-100">
              <svg className="w-6 h-6 text-green-800" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"></path></svg>
              <div className="text-sm text-gray-800">
                Vous n'avez pas de compte ? <br />
                <Link href="/register" className="font-bold text-green-800 hover:underline">
                  Créer un compte →
                </Link>
              </div>
            </div>

          </div>
        </div>
      </main>

      {/* --- FOOTER --- */}
      <footer className="bg-green-900 text-white py-4 px-6 lg:px-12 flex flex-col md:flex-row justify-between items-center text-xs shrink-0 z-50 relative">
        <div className="flex items-center gap-3 mb-4 md:mb-0">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"></path></svg>
          <span className="font-bold tracking-widest">FASOHACK</span>
          <span className="text-green-300 mx-2">|</span>
          <span className="text-green-100">Ensemble, construisons la souveraineté numérique du Burkina Faso.</span>
        </div>
        <div className="flex items-center gap-2 cursor-pointer hover:text-green-300">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"></path></svg>
          <span className="font-medium">Français</span>
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
        </div>
      </footer>
    </div>
  );
}
