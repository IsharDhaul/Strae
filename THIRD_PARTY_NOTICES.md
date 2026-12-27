# Third-party notices

The starter app in this repo came from Expo's default template, which is under the license below. It covers Expo's template code only, not the rest of Strae.

The MIT License (MIT)

Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## GeoNames

The city list in `src/lib/cities/cities.json` is made from [GeoNames](https://www.geonames.org/) data, under the [Creative Commons Attribution 4.0 license](https://creativecommons.org/licenses/by/4.0/). We changed it: small places and the suburbs of big cities are left out, and each city has a radius we worked out from its population.

## Overture Maps

The four sample places in `pipeline/shorts/fixtures/places.json` come from [Overture Maps](https://overturemaps.org/) places data, from Meta, under the [CDLA Permissive 2.0 license](https://cdla.dev/permissive-2-0/).

## Fonts

Newsreader and B612 Mono are in `assets/fonts/`, unmodified, under the SIL Open Font License 1.1. The full licenses sit beside them:

- Newsreader: `assets/fonts/newsreader-license.txt`
- B612 Mono: `assets/fonts/b612-mono-license.txt`

## Icons

Phosphor, through `phosphor-react-native`, under the MIT License. Copyright (c) 2020 Phosphor Icons.

## The globe

- The pictures in `assets/globe/` are made from NASA Earth Observatory's Blue Marble and Black Marble images, which NASA gives away free. We made them grey, shrank them, and blurred one for the glow around cities. NASA does not endorse Strae.
- React Native Skia, through `@shopify/react-native-skia`, draws it, under the MIT License. Copyright 2026-present, William Candillon. Copyright 2021-2026, Shopify Inc.

## Photographs

- `assets/images/plus-post-a-clip.jpg`: "Osaka - Osaka194.jpg" by lumoplank, CC0, cropped and resized. https://commons.wikimedia.org/wiki/File:Osaka_-_Osaka194.jpg
