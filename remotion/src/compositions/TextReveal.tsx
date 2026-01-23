/**
 * TextReveal Composition
 *
 * Dramatic text reveal animation, great for quotes, stats, or key messages.
 *
 * FOLLOWS REMOTION BEST PRACTICES:
 * - Uses <Sequence> with premountFor for all child components
 * - Times animations in seconds, multiplied by fps
 * - All animations driven by useCurrentFrame()
 * - Uses proper spring configs
 * - Always clamps interpolation extrapolation
 * - NO CSS transitions or animations
 */

import React from 'react';
import { AbsoluteFill, Sequence, useVideoConfig, interpolate, useCurrentFrame, spring } from 'remotion';
import { GradientBackground } from '../components/GradientBackground';

export interface TextRevealProps {
  /** Main text to reveal */
  text: string;
  /** Subtitle or context */
  subtitle?: string;
  /** Primary brand color */
  primaryColor?: string;
  /** Secondary brand color */
  secondaryColor?: string;
  /** Heading font family */
  headingFont?: string;
  /** Body font family */
  bodyFont?: string;
  /** Text size */
  fontSize?: number;
  /** Animation style */
  animation?: 'word-by-word' | 'letter-by-letter' | 'line-reveal';
}

/**
 * Spring configurations following Remotion best practices
 */
const SPRING_CONFIGS = {
  smooth: { damping: 200 }, // Smooth, no bounce
  snappy: { damping: 20, stiffness: 200 }, // Snappy, minimal bounce
  wordReveal: { damping: 20, stiffness: 100, mass: 0.5 }, // Word reveal effect
};

const AnimatedWord: React.FC<{
  word: string;
  index: number;
  fontSize: number;
  fontFamily: string;
  totalWords: number;
}> = ({ word, index, fontSize, fontFamily, totalWords }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Stagger timing per word - time in seconds multiplied by fps
  const delayFrames = index * Math.floor(0.27 * fps); // ~8 frames at 30fps
  const animationFrame = Math.max(0, frame - delayFrames);

  const springVal = spring({
    frame: animationFrame,
    fps,
    config: SPRING_CONFIGS.wordReveal,
  });

  // Always clamp both extrapolateRight AND extrapolateLeft per best practices
  const opacity = interpolate(animationFrame, [0, Math.floor(0.33 * fps)], [0, 1], {
    extrapolateRight: 'clamp',
    extrapolateLeft: 'clamp',
  });
  const translateY = interpolate(springVal, [0, 1], [30, 0]);
  const blur = interpolate(animationFrame, [0, Math.floor(0.27 * fps)], [8, 0], {
    extrapolateRight: 'clamp',
    extrapolateLeft: 'clamp',
  });

  return (
    <span
      style={{
        display: 'inline-block',
        fontFamily,
        fontSize,
        fontWeight: 700,
        color: '#ffffff',
        marginRight: fontSize * 0.3,
        opacity,
        transform: `translateY(${translateY}px)`,
        filter: `blur(${blur}px)`,
      }}
    >
      {word}
    </span>
  );
};

export const TextReveal: React.FC<TextRevealProps> = ({
  text,
  subtitle,
  primaryColor = '#6366f1',
  secondaryColor = '#8b5cf6',
  headingFont = 'Inter, system-ui, sans-serif',
  bodyFont = 'Inter, system-ui, sans-serif',
  fontSize = 72,
  animation = 'word-by-word',
}) => {
  const { fps, durationInFrames } = useVideoConfig();
  const frame = useCurrentFrame();

  const words = text.split(' ');

  // Timing in seconds, converted to frames
  const textStart = 0;
  const subtitleStart = Math.floor((words.length * 0.27 + 0.67) * fps); // After words finish
  const premountDuration = Math.floor(1 * fps); // 1 second premount

  // Subtitle animation - with proper clamping
  const subtitleFrame = Math.max(0, frame - subtitleStart);
  const subtitleOpacity = interpolate(subtitleFrame, [0, Math.floor(0.67 * fps)], [0, 1], {
    extrapolateRight: 'clamp',
    extrapolateLeft: 'clamp',
  });
  const subtitleY = interpolate(subtitleFrame, [0, Math.floor(0.5 * fps)], [20, 0], {
    extrapolateRight: 'clamp',
    extrapolateLeft: 'clamp',
  });

  return (
    <AbsoluteFill>
      {/* Background */}
      <GradientBackground
        colors={[primaryColor, secondaryColor]}
        direction={135}
      />

      {/* Dark overlay */}
      <AbsoluteFill style={{ background: 'rgba(0, 0, 0, 0.4)' }} />

      {/* Content */}
      <AbsoluteFill
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 80,
        }}
      >
        {/* Main text - with premountFor per best practices */}
        <Sequence
          from={textStart}
          durationInFrames={durationInFrames - textStart}
          premountFor={premountDuration}
          layout="none"
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              maxWidth: 1000,
              lineHeight: 1.2,
            }}
          >
            {words.map((word, index) => (
              <AnimatedWord
                key={index}
                word={word}
                index={index}
                fontSize={fontSize}
                fontFamily={headingFont}
                totalWords={words.length}
              />
            ))}
          </div>
        </Sequence>

        {/* Subtitle - with premountFor per best practices */}
        {subtitle && (
          <Sequence
            from={subtitleStart}
            durationInFrames={durationInFrames - subtitleStart}
            premountFor={premountDuration}
            layout="none"
          >
            <div
              style={{
                marginTop: 40,
                fontFamily: bodyFont,
                fontSize: 24,
                fontWeight: 400,
                color: 'rgba(255, 255, 255, 0.8)',
                opacity: subtitleOpacity,
                transform: `translateY(${subtitleY}px)`,
              }}
            >
              {subtitle}
            </div>
          </Sequence>
        )}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export default TextReveal;
