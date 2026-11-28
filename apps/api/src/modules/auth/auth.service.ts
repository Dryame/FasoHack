    // 2. Vérifier le mot de passe
    const isPasswordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Identifiants invalides.');
    }

    // --- AJOUT DE SÉCURITÉ ---
    // 3. Vérifier si le compte est actif et non supprimé
    if (user.status !== 'ACTIVE' || user.deletedAt !== null) {
      throw new UnauthorizedException('Ce compte est suspendu, non vérifié ou a été supprimé.');
    }

    // 4. RG04 : Bloquer si 2FA obligatoire et non configuré
    // (Garde ce code existant)
    if ((user.globalRole === 'CLIENT_ADMIN' || user.globalRole === 'SUPER_ADMIN') && !user.twoFactorEnabled) {
        throw new UnauthorizedException('La double authentification (2FA) est obligatoire pour ce compte.');
    }