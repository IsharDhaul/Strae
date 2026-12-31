// What a quick clip looks like: each shot with its words, and a small wordmark at the end. Shorts from
// before styles have an end card instead. The music is added afterwards by FFmpeg.

import { loadFont } from '@remotion/fonts';
import { Video } from '@remotion/media';
import type { ReactNode } from 'react';
import { AbsoluteFill, Easing, interpolate, Sequence, Series, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';

import { styled, video } from '../config.ts';
import { colors, fadeSeconds, FONTS, label, middle, shade, smallWordmark, text, textArea, wordmark, type VideoProps } from './layout.ts';

// Rendering waits for both, and fails if one is missing.
void loadFont({ family: 'Newsreader', url: staticFile(FONTS.text), weight: '200 800' });
void loadFont({ family: 'Newsreader Italic', url: staticFile(FONTS.brand), weight: '200 800' });

export function QuickClip({ shots, endCardFrames, cityLabel, isLabelOnLast = false, isStyled = false }: VideoProps) {
  const { durationInFrames, fps } = useVideoConfig();
  const WordsOver = isStyled ? MiddleWords : Words;
  return (
    <AbsoluteFill style={{ backgroundColor: colors.bg }}>
      <Series>
        {shots.map((shot, index) => (
          <Series.Sequence key={shot.file} durationInFrames={shot.frames}>
            <Video src={staticFile(shot.file)} muted disallowFallbackToOffthreadVideo style={{ width: '100%', height: '100%' }} />
            <WordsOver text={shot.text} city={index === (isLabelOnLast ? shots.length - 1 : 0) ? cityLabel : null} />
          </Series.Sequence>
        ))}
        {endCardFrames > 0 && (
          <Series.Sequence durationInFrames={endCardFrames}>
            <EndCard />
          </Series.Sequence>
        )}
      </Series>
      {isStyled && (
        <Sequence from={durationInFrames - Math.round(styled.wordmarkSeconds * fps)}>
          <SmallWordmark />
        </Sequence>
      )}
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

const dark = `rgba(0, 0, 0, ${shade})`;
/** One soft dark patch, with no edge to see. It reaches so far past the words that all of them are on its full darkness, and can be read on a white clip. */
function SoftShade() {
  return <div style={{ position: 'absolute', inset: -middle.reach, borderRadius: middle.reach, backgroundColor: dark, filter: `blur(${middle.blur}px)` }} />;
}
const front = { position: 'relative' } as const;

/** The words of a short with a style, with the city's name above them. No fade, because the first words have to be there in the first frame, and the same words go on over the next picture. */
function MiddleWords({ text: words, city }: { text: string | null; city: string | null }) {
  if (words === null && city === null) return null;
  return (
    <div style={{ position: 'absolute', left: middle.left, width: middle.right - middle.left, top: middle.center, transform: 'translateY(-50%)', display: 'flex', justifyContent: 'center' }}>
      <div style={{ ...front, textAlign: 'center', color: colors.ink, fontFamily: 'Newsreader', textWrap: 'balance', overflowWrap: 'anywhere' }}>
        <SoftShade />
        {city !== null && (
          <div style={{ ...front, fontSize: label.size, lineHeight: `${label.line}px`, fontVariationSettings: `'opsz' ${label.opticalSize}, 'wght' ${label.weight}` }}>{city}</div>
        )}
        {words !== null && (
          <div style={{ ...front, fontSize: text.size, lineHeight: `${text.line}px`, fontVariationSettings: `'opsz' ${text.opticalSize}, 'wght' ${text.weight}`, fontVariantNumeric: 'lining-nums' }}>{words}</div>
        )}
      </div>
    </div>
  );
}

/** Over the last second, so the short can start again without a black pause. */
function SmallWordmark() {
  return (
    <FadeIn>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: video.height - smallWordmark.bottom, display: 'flex', justifyContent: 'center' }}>
        <div style={{ ...front, color: colors.ink, fontFamily: 'Newsreader Italic', fontSize: smallWordmark.size, lineHeight: `${smallWordmark.line}px`, fontVariationSettings: `'opsz' ${smallWordmark.opticalSize}, 'wght' ${smallWordmark.weight}` }}>
          <SoftShade />
          <span style={front}>stræ</span>
        </div>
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
