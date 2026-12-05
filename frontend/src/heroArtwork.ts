/** Retain only the active/next scene's decoded assets and a small allowance for shared logos. */
export function createArtworkCache<T>(decode: (url: string) => Promise<T | null>, limit = 7) {
  const entries = new Map<string, Promise<T | null>>();
  return (url: string) => {
    const previous = entries.get(url);
    const asset = previous ?? decode(url);
    entries.delete(url);
    entries.set(url, asset);
    if (entries.size > limit) {
      const oldest = entries.keys().next().value;
      if (oldest !== undefined) entries.delete(oldest);
    }
    return asset;
  };
}

export function decodeHeroImage(url: string): Promise<HTMLImageElement | null> {
  const image = new Image();
  image.fetchPriority = 'high';
  return new Promise(resolve => {
    const timeout = window.setTimeout(() => {
      image.removeAttribute('src');
      resolve(null);
    }, 8500);
    image.src = url;
    image.decode().then(() => resolve(image), () => resolve(null)).finally(() => window.clearTimeout(timeout));
  });
}
