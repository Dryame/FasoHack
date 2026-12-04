import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvConfig, S3SseMode } from '../../config/env.validation';

const UPLOAD_URL_TTL_SECONDS = 900;
const DOWNLOAD_URL_TTL_SECONDS = 300;

@Injectable()
export class StorageService {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly sseMode: S3SseMode;
  private bucketVerified = false;

  constructor(configService: ConfigService<EnvConfig, true>) {
    this.bucket = configService.get('S3_BUCKET', { infer: true });
    this.sseMode = configService.get('S3_SSE_MODE', { infer: true }) ?? 'NONE';
    this.client = new S3Client({
      region: configService.get('S3_REGION', { infer: true }),
      endpoint: configService.get('S3_ENDPOINT', { infer: true }),
      forcePathStyle: configService.get('S3_FORCE_PATH_STYLE', { infer: true }),
      credentials: {
        accessKeyId: configService.get('S3_ACCESS_KEY', { infer: true }),
        secretAccessKey: configService.get('S3_SECRET_KEY', { infer: true }),
      },
    });
  }

  async ensureBucket(): Promise<void> {
    if (this.bucketVerified) {
      return;
    }
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      this.bucketVerified = true;
    } catch {
      try {
        await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
        this.bucketVerified = true;
      } catch {
        throw new ServiceUnavailableException('Service de stockage objet indisponible.');
      }
    }
  }

  async createSignedUploadUrl(
    storageKey: string,
    mimeType: string,
    sizeBytes: number,
  ): Promise<{ uploadUrl: string; expiresInSeconds: number }> {
    await this.ensureBucket();
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: storageKey,
      ContentType: mimeType,
      ContentLength: sizeBytes,
      ...(this.sseMode === 'AES256' ? { ServerSideEncryption: 'AES256' } : {}),
    });
    const uploadUrl = await getSignedUrl(this.client, command, {
      expiresIn: UPLOAD_URL_TTL_SECONDS,
    });
    return { uploadUrl, expiresInSeconds: UPLOAD_URL_TTL_SECONDS };
  }

  async createSignedDownloadUrl(
    storageKey: string,
    fileName: string,
  ): Promise<{ downloadUrl: string; expiresInSeconds: number }> {
    await this.ensureBucket();
    const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: storageKey,
      ResponseContentDisposition: `attachment; filename="${safeName}"`,
    });
    const downloadUrl = await getSignedUrl(this.client, command, {
      expiresIn: DOWNLOAD_URL_TTL_SECONDS,
    });
    return { downloadUrl, expiresInSeconds: DOWNLOAD_URL_TTL_SECONDS };
  }

  async getObjectMetadata(storageKey: string): Promise<{ sizeBytes: number; contentType: string | null }> {
    await this.ensureBucket();
    try {
      const head = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: storageKey }),
      );
      return {
        sizeBytes: head.ContentLength ?? 0,
        contentType: head.ContentType ?? null,
      };
    } catch {
      throw new ServiceUnavailableException('Objet introuvable dans le stockage.');
    }
  }

  async getObjectBuffer(storageKey: string): Promise<Buffer> {
    await this.ensureBucket();
    const response = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: storageKey }),
    );
    if (!response.Body) {
      throw new ServiceUnavailableException('Contenu du fichier illisible.');
    }
    const bytes = await response.Body.transformToByteArray();
    return Buffer.from(bytes);
  }
}
