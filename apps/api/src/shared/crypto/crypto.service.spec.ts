import { ConfigService } from '@nestjs/config';
import type { EnvConfig } from '../../config/env.validation';
import { CryptoService } from './crypto.service';

describe('CryptoService (§9.5 AES-256-GCM + HMAC)', () => {
  const keyV1 = '1'.repeat(64);
  const keyV2 = '2'.repeat(64);

  function makeService(version = 2): CryptoService {
    const mockConfig = {
      get: (key: keyof EnvConfig) => {
        const values: Partial<EnvConfig> = {
          ENCRYPTION_KEY_VERSION: version,
          ENCRYPTION_MASTER_KEY: version === 2 ? keyV2 : keyV1,
          ENCRYPTION_PREVIOUS_KEYS: version === 2 ? { 1: keyV1 } : {},
          HMAC_BLIND_INDEX_KEY: '3'.repeat(64),
        };
        return values[key];
      },
    } as ConfigService<EnvConfig, true>;

    return new CryptoService(mockConfig);
  }

  it('chiffre et déchiffre avec un nonce unique par opération', () => {
    const service = makeService();
    const first = service.encrypt('JBSWY3DPEHPK3PXP');
    const second = service.encrypt('JBSWY3DPEHPK3PXP');

    expect(first.ciphertext).not.toBe(second.ciphertext);
    expect(service.decrypt(first.ciphertext)).toBe('JBSWY3DPEHPK3PXP');
    expect(service.decrypt(second.ciphertext)).toBe('JBSWY3DPEHPK3PXP');
  });

  it('détecte toute altération du texte chiffré (authTag GCM)', () => {
    const service = makeService();
    const { ciphertext } = service.encrypt('secret-totp');
    const tampered = ciphertext.slice(0, -2) + 'AA';

    expect(() => service.decrypt(tampered)).toThrow();
  });

  it('supporte la rotation de clé (déchiffrement v1 avec service v2)', () => {
    const v1Service = makeService(1);
    const v2Service = makeService(2);
    const encryptedV1 = v1Service.encrypt('old-secret');

    expect(v2Service.decrypt(encryptedV1.ciphertext)).toBe('old-secret');
  });

  it('produit un index aveugle HMAC déterministe', () => {
    const service = makeService();
    expect(service.blindIndex('user@fasohack.bf')).toBe(service.blindIndex('user@fasohack.bf'));
    expect(service.blindIndex('user@fasohack.bf')).not.toBe(service.blindIndex('other@fasohack.bf'));
  });
});
