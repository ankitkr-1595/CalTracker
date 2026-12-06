import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';

async function resize(uri: string, maxWidth: number, compress: number) {
  // Decode once: the rendered image gives the size and is the source to resize.
  // Explicit dimensions: an auto (null) height breaks the web canvas backend.
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  const context = ImageManipulator.manipulate(original);
  if (original.width > maxWidth) {
    context.resize({ width: maxWidth, height: Math.round((original.height / original.width) * maxWidth) });
  }
  const rendered = await context.renderAsync();
  return rendered.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
}

/** Downscale to keep the upload (and vision tokens) small. Returns base64 JPEG. */
export async function prepareForAnalysis(uri: string): Promise<string> {
  const result = await resize(uri, 1024, 0.7);
  if (!result.base64) throw new Error('Could not read image data');
  return result.base64;
}

/**
 * Store a thumbnail that survives app restarts. Native: a JPEG in the
 * document directory. Web: a small data URI (no persistent file system).
 */
export async function persistImage(uri: string): Promise<string> {
  if (Platform.OS === 'web') {
    const thumb = await resize(uri, 320, 0.6);
    return `data:image/jpeg;base64,${thumb.base64}`;
  }
  const thumb = await resize(uri, 640, 0.75);
  const dir = new Directory(Paths.document, 'meals');
  if (!dir.exists) dir.create({ intermediates: true });
  const dest = new File(dir, `${Date.now()}.jpg`);
  new File(thumb.uri).copy(dest);
  return dest.uri;
}

export function deleteImage(uri: string | undefined) {
  if (!uri || Platform.OS === 'web' || uri.startsWith('data:')) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Best effort; a stray thumbnail is harmless.
  }
}
