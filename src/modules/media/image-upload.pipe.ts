import { ParseFilePipeBuilder } from '@nestjs/common';

export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;

export const imageUploadPipe = new ParseFilePipeBuilder()
  .addMaxSizeValidator({ maxSize: MAX_IMAGE_SIZE_BYTES })
  .addFileTypeValidator({
    fileType: /^image\/(jpeg|png|webp|gif)$/,
    overrideMimeType: true,
  })
  .build({ fileIsRequired: true });

export const optionalImageUploadPipe = new ParseFilePipeBuilder()
  .addMaxSizeValidator({ maxSize: MAX_IMAGE_SIZE_BYTES })
  .addFileTypeValidator({
    fileType: /^image\/(jpeg|png|webp|gif)$/,
    overrideMimeType: true,
  })
  .build({ fileIsRequired: false });
