// The Earth's three pictures, read once. A second globe then draws at once instead of fading in.

import { loadData, Skia, type SkImage } from '@shopify/react-native-skia';
import { useEffect, useState } from 'react';

type Pictures = { land: SkImage; lights: SkImage; glow: SkImage };

let loaded: Pictures | null = null;
let loading: Promise<Pictures> | null = null;

async function load(): Promise<Pictures> {
  const read = async (source: number) => {
    const image = await loadData(source, (data) => Skia.Image.MakeImageFromEncoded(data));
    if (!image) throw new Error('A picture of the Earth could not be read');
    return image;
  };
  const [land, lights, glow] = await Promise.all([
    read(require('@/assets/globe/land.jpg')),
    read(require('@/assets/globe/lights.jpg')),
    read(require('@/assets/globe/glow.jpg')),
  ]);
  loaded = { land, lights, glow };
  return loaded;
}

/** Null until they are in. */
export function usePictures(): Pictures | null {
  const [pictures, setPictures] = useState(loaded);
  useEffect(() => {
    if (pictures) return;
    let isHere = true;
    loading ??= load();
    loading.then(
      (all) => {
        if (isHere) setPictures(all);
      },
      (error) => {
        loading = null;
        console.error('The globe could not be drawn', error);
      },
    );
    return () => {
      isHere = false;
    };
  }, [pictures]);
  return pictures;
}
