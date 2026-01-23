/**
 * BrandText Component
 *
 * A text component that uses brand typography and can animate in.
 * FOLLOWS REMOTION BEST PRACTICES:
 * - All animations driven by useCurrentFrame()
 * - Uses spring() for natural motion
 * - Uses interpolate() with proper clamping
 * - NO CSS transitions or animations
 */

import React from 'react';
import { interpolate, useCurrentFrame, spring, useVideoConfig } from 'remotion';

interface BrandTextProps {
  children: React.ReactNode;
  /** Font family to use */
  fontFamily?: string;
  /** Font size in pixels */
  fontSize?: number;
  /** Font weight */
  fontWeight?: number | string;
  /** Text color */
  color?: string;
  /** Animation style */
  animation?: 'none' | 'fade-in' | 'slide-up' | 'scale' | 'typewriter';
  /** Delay in frames before animation starts */
  delay?: number;
  /** Text alignment */
  align?: 'left' | 'center' | 'right';
  /** Additional styles - NO transition or animate properties allowed */
  style?: React.CSSProperties;
}

/**
 * Spring configurations following Remotion best practices
 */
const SPRING_CONFIGS = {
  smooth: { damping: 200 }, // Smooth, no bounce (subtle reveals)
  snappy: { damping: 20, stiffness: 200 }, // Snappy, minimal bounce (UI elements)
  bouncy: { damping: 8 }, // Bouncy entrance (playful animations)
  heavy: { damping: 15, stiffness: 80, mass: 2 }, // Heavy, slow, small bounce
};

export const BrandText: React.FC<BrandTextProps> = ({
  children,
  fontFamily = 'Inter, system-ui, sans-serif',
  fontSize = 48,
  fontWeight = 600,
  color = '#ffffff',
  animation = 'fade-in',
  delay = 0,
  align = 'center',
  style = {},
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Calculate animation progress (in frames, adjusted for delay)
  const animationFrame = Math.max(0, frame - delay);

  // Spring animation for natural motion - using recommended config
  const springProgress = spring({
    frame: animationFrame,
    fps,
    config: SPRING_CONFIGS.smooth, // Use damping: 200 for smooth, no bounce
  });

  // Calculate animation values based on frame (NOT CSS)
  let opacity = 1;
  let translateY = 0;
  let scale = 1;

  switch (animation) {
    case 'fade-in':
      // Fade over 1 second (1 * fps frames)
      opacity = interpolate(animationFrame, [0, 1 * fps], [0, 1], {
        extrapolateRight: 'clamp',
        extrapolateLeft: 'clamp',
      });
      break;

    case 'slide-up':
      // Combine opacity fade with spring-based slide
      opacity = interpolate(animationFrame, [0, 0.3 * fps], [0, 1], {
        extrapolateRight: 'clamp',
        extrapolateLeft: 'clamp',
      });
      translateY = interpolate(springProgress, [0, 1], [40, 0]);
      break;

    case 'scale':
      // Combine opacity fade with spring-based scale
      opacity = interpolate(animationFrame, [0, 0.3 * fps], [0, 1], {
        extrapolateRight: 'clamp',
        extrapolateLeft: 'clamp',
      });
      scale = interpolate(springProgress, [0, 1], [0.8, 1]);
      break;

    case 'typewriter':
      // For typewriter, use string slicing (handled by parent component)
      // This just fades in - actual typewriter effect requires string manipulation
      opacity = interpolate(animationFrame, [0, 0.2 * fps], [0, 1], {
        extrapolateRight: 'clamp',
        extrapolateLeft: 'clamp',
      });
      break;

    case 'none':
    default:
      break;
  }

  return (
    <div
      style={{
        fontFamily,
        fontSize,
        fontWeight,
        color,
        textAlign: align,
        opacity,
        transform: `translateY(${translateY}px) scale(${scale})`,
        // Spread user styles but filter out any forbidden properties
        ...Object.fromEntries(
          Object.entries(style).filter(
            ([key]) => !key.toLowerCase().includes('transition') && !key.toLowerCase().includes('animation')
          )
        ),
      }}
    >
      {children}
    </div>
  );
};

/**
 * TypewriterText Component
 *
 * Implements typewriter effect using string slicing (NOT per-character opacity)
 * per Remotion best practices.
 */
export const TypewriterText: React.FC<{
  text: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number | string;
  color?: string;
  /** Characters per second */
  speed?: number;
  delay?: number;
  showCursor?: boolean;
  cursorColor?: string;
}> = ({
  text,
  fontFamily = 'Inter, system-ui, sans-serif',
  fontSize = 48,
  fontWeight = 600,
  color = '#ffffff',
  speed = 20, // Characters per second
  delay = 0,
  showCursor = true,
  cursorColor = '#ffffff',
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Calculate how many characters to show based on frame
  const animationFrame = Math.max(0, frame - delay);
  const charsPerFrame = speed / fps;
  const charsToShow = Math.floor(animationFrame * charsPerFrame);

  // Slice the string (per best practices - never use per-character opacity)
  const displayedText = text.slice(0, Math.min(charsToShow, text.length));

  // Cursor blink (every 0.5 seconds)
  const cursorVisible = showCursor && Math.floor(frame / (fps * 0.5)) % 2 === 0;

  return (
    <div
      style={{
        fontFamily,
        fontSize,
        fontWeight,
        color,
      }}
    >
      {displayedText}
      {showCursor && charsToShow <= text.length && (
        <span
          style={{
            color: cursorColor,
            opacity: cursorVisible ? 1 : 0,
          }}
        >
          |
        </span>
      )}
    </div>
  );
};

export default BrandText;
