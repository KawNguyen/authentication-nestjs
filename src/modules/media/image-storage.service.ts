import {
  BadRequestException,
  Injectable,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';

const imageExtensions = {
  'image/gif': 'gif',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const;

type ImageMimeType = keyof typeof imageExtensions;
export type ImageUploadFile = {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
};

function isImageMimeType(value: string): value is ImageMimeType {
  return Object.prototype.hasOwnProperty.call(imageExtensions, value);
}

function getMimeType(fileName: string): ImageMimeType {
  const extension = fileName.match(/\.([a-z]+)$/i)?.[1]?.toLowerCase();
  const entry = Object.entries(imageExtensions).find(
    ([, supportedExtension]) => supportedExtension === extension,
  );
  if (!entry) {
    throw new NotFoundException('Image not found');
  }
  return entry[0] as ImageMimeType;
}

function assertGeneratedFileName(fileName: string) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp|gif)$/i.test(
      fileName,
    )
  ) {
    throw new NotFoundException('Image not found');
  }
}

function getDisplayFileName(originalName: string) {
  const fileName = basename(originalName.replaceAll('\\', '/'));
  return (
    Array.from(fileName)
      .filter((character) => {
        const codePoint = character.codePointAt(0);
        return (
          codePoint !== undefined &&
          codePoint >= 32 &&
          (codePoint < 127 || codePoint > 159)
        );
      })
      .join('')
      .slice(0, 255) || 'image'
  );
}

@Injectable()
export class ImageStorageService {
  private readonly uploadDirectory = resolve(
    process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads'),
  );
  private readonly baseUrl: string;

  constructor(config: ConfigService) {
    this.baseUrl = config.getOrThrow<string>('app.baseUrl');
  }

  async storeAvatar(file: ImageUploadFile) {
    return this.store(file, join(this.uploadDirectory, 'avatars'), [
      'media',
      'avatars',
    ]);
  }

  async storeConversationImage(conversationId: string, file: ImageUploadFile) {
    return this.store(
      file,
      join(this.uploadDirectory, 'conversations', conversationId),
      ['media', 'conversations', conversationId],
    );
  }

  async getAvatar(fileName: string) {
    assertGeneratedFileName(fileName);
    return this.stream(
      join(this.uploadDirectory, 'avatars', fileName),
      fileName,
    );
  }

  async getConversationImage(conversationId: string, fileName: string) {
    assertGeneratedFileName(fileName);
    return this.stream(
      join(this.uploadDirectory, 'conversations', conversationId, fileName),
      fileName,
    );
  }

  private async store(
    file: ImageUploadFile,
    directory: string,
    urlParts: string[],
  ) {
    if (!file.buffer?.length || !isImageMimeType(file.mimetype)) {
      throw new BadRequestException('A supported image file is required');
    }

    const fileName = `${randomUUID()}.${imageExtensions[file.mimetype]}`;
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, fileName), file.buffer, { flag: 'wx' });

    const url = new URL(
      `/api/v1/${[...urlParts, fileName].map(encodeURIComponent).join('/')}`,
      this.baseUrl,
    );
    return {
      url: url.toString(),
      fileName: getDisplayFileName(file.originalname),
    };
  }

  private async stream(path: string, fileName: string) {
    const mimeType = getMimeType(fileName);
    let fileStats: Awaited<ReturnType<typeof stat>>;

    try {
      fileStats = await stat(path);
    } catch (error) {
      if (
        error instanceof Error &&
        'code' in error &&
        error.code === 'ENOENT'
      ) {
        throw new NotFoundException('Image not found');
      }
      throw error;
    }

    if (!fileStats.isFile()) {
      throw new NotFoundException('Image not found');
    }

    return new StreamableFile(createReadStream(path), {
      type: mimeType,
      disposition: 'inline',
      length: fileStats.size,
    });
  }
}
