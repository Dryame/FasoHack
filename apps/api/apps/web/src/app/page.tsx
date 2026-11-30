import Link from 'next/link';

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
      <h1 className="text-4xl font-bold text-blue-600 mb-4">Bienvenue sur FasoHack</h1>
      <p className="text-gray-600 mb-8 max-w-lg">
        La plateforme centrale pour découvrir, organiser et participer aux hackathons au Burkina Faso.
      </p>
      <div className="flex gap-4">
        <Link 
          href="/login" 
          className="bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 transition-colors"
        >
          Se connecter
        </Link>
        <Link 
          href="/register" 
          className="bg-white text-blue-600 border border-blue-600 px-6 py-3 rounded-lg hover:bg-blue-50 transition-colors"
        >
          Créer un compte
        </Link>
      </div>
    </main>
  );
}
