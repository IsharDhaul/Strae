// What a quick clip looks like: each shot with its line of text, then the end card. The music is
// added afterwards by FFmpeg.

import { loadFont } from '@remotion/fonts';
import { Video } from '@remotion/media';
import type { ReactNode } from 'react';
import { AbsoluteFill, Easing, interpolate, Series, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';

import { video } from '../config.ts';
import { colors, fadeSeconds, FONTS, label, shade, text, textArea, wordmark, type VideoProps } from './layout.ts';

// Rendering waits for both, and fails if one is missing.
void loadFont({ family: 'Newsreader', url: staticFile(FONTS.text), weight: '200 800' });
void loadFont({ family: 'Newsreader Italic', url: staticFile(FONTS.brand), weight: '200 800' });

export function QuickClip({ shots, endCardFrames, cityLabel }: VideoProps) {
  return (
    <AbsoluteFill style={{ backgroundColor: colors.bg }}>
      <Series>
        {shots.map((shot, index) => (
          <Series.Sequence key={shot.file} durationInFrames={shot.frames}>
            <Video src={staticFile(shot.file)} muted disallowFallbackToOffthreadVideo style={{ width: '100%', height: '100%' }} />
            <Words text={shot.text} city={index === 0 ? cityLabel : null} />
          </Series.Sequence>
        ))}
        <Series.Sequence durationInFrames={endCardFrames}>
          <EndCard />
        </Series.Sequence>
      </Series>
    </AbsoluteFill>
  );
}

/**
 * The city's name and Claude's words, or either one alone, at the bottom of the text area. The shade is as tall as the words, however many lines there
 * are, and fades out above and below them. The app has its own shade at the bottom.
 */
function Words({ text: words, city }: { text: string | null; city: string | null }) {
  if (words === null && city === null) return null;
  const dark = `rgba(0, 0, 0, ${shade})`;
  const fade = { position: 'absolute', left: 0, right: 0 } as const;
  return (
    <FadeIn>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: video.height - textArea.bottom,
          padding: `0 ${video.width - textArea.right}px 0 ${textArea.left}px`,
          backgroundColor: dark,
          color: colors.ink,
          fontFamily: 'Newsreader',
          fontSize: text.size,
          lineHeight: `${text.line}px`,
          fontVariationSettings: `'opsz' ${text.opticalSize}, 'wght' ${text.weight}`,
          fontVariantNumeric: 'lining-nums',
          textWrap: 'balance',
          overflowWrap: 'anywhere',
        }}>
        <div style={{ ...fade, bottom: '100%', height: 360, background: `linear-gradient(to top, ${dark}, transparent)` }} />
        {city !== null && (
          <div
            style={{
              fontSize: label.size,
              lineHeight: `${label.line}px`,
              fontVariationSettings: `'opsz' ${label.opticalSize}, 'wght' ${label.weight}`,
              marginBottom: words === null ? 0 : label.gap,
            }}>
            {city}
          </div>
        )}
        {words}
        <div style={{ ...fade, top: '100%', height: 700, background: `linear-gradient(to bottom, ${dark}, transparent)` }} />
      </div>
    </FadeIn>
  );
}

/** The wordmark alone, spelled with its joined æ. */
function EndCard() {
  return (
    <AbsoluteFill style={{ backgroundColor: colors.bg }}>
      <FadeIn>
        <AbsoluteFill
          style={{
            alignItems: 'center',
            justifyContent: 'center',
            color: colors.ink,
            fontFamily: 'Newsreader Italic',
            fontSize: wordmark.size,
            fontVariationSettings: `'opsz' ${wordmark.opticalSize}, 'wght' ${wordmark.weight}`,
          }}>
          stræ
        </AbsoluteFill>
      </FadeIn>
    </AbsoluteFill>
  );
}

function FadeIn({ children }: { children: ReactNode }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const opacity = interpolate(frame, [0, fadeSeconds * fps], [0, 1], { easing: Easing.out(Easing.ease), extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ opacity }}>{children}</AbsoluteFill>
  );
}
