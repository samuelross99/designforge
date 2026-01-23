/**
 * GradientBackground Component
 *
 * A customizable gradient background with optional animation.
 *
 * FOLLOWS REMOTION BEST PRACTICES:
 * - All animations driven by useCurrentFrame()
 * - NO CSS transitions or animations
 * - Frame-based gradient rotation
 */

import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';

interface GradientBackgroundProps {
  /** Gradient colors (array of hex colors) */
  colors?: string[];
  /** Gradient direction in degrees */
  direction?: number;
  /** Animate the gradient rotation */
  animate?: boolean;
  /** Animation speed (degrees per frame) */
  animationSpeed?: number;
  /** Opacity */
  opacity?: number;
  /** Children to render on top */
  children?: React.ReactNode;
}

export const GradientBackground: React.FC<GradientBackgroundProps> = ({
  colors = ['#6366f1', '#8b5cf6', '#ec4899'],
  direction = 135,
  animate = false,
  animationSpeed = 0.5,
  opacity = 1,
  children,
}) => {
  const frame = useCurrentFrame();

  // Calculate gradient direction (animated or static)
  const currentDirection = animate
    ? (direction + frame * animationSpeed) % 360
    : direction;

  // Build gradient string
  const gradientStops = colors
    .map((color, index) => {
      const position = (index / (colors.length - 1)) * 100;
      return `${color} ${position}%`;
    })
    .join(', ');

  const gradient = `linear-gradient(${currentDirection}deg, ${gradientStops})`;

  return (
    <AbsoluteFill
      style={{
        background: gradient,
        opacity,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

export default GradientBackground;
