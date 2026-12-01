import React, { Suspense } from 'react';
import { RegisterForm } from '../../../components/auth/register-form';

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Chargement...</div>}>
      <RegisterForm />
    </Suspense>
  );
}
