/**
 * BrandIntro Composition
 *
 * A simple brand introduction video with logo and tagline.
 * Perfect for website hero sections or social media.
 *
 * FOLLOWS REMOTION BEST PRACTICES:
 * - Uses <Sequence> with premountFor for all child components
 * - Times animations in seconds, multiplied by fps
 * - All animations driven by useCurrentFrame()
 * - Uses proper spring configs
 * - NO CSS transitions or animations
 */

import React from 'react';
import { AbsoluteFill, Sequence, useVideoConfig } from 'remotion';
import { BrandText } from '../components/BrandText';
import { BrandLogo } from '../components/BrandLogo';
import { GradientBackground } from '../components/GradientBackground';

export interface BrandIntroProps {
  /** Company/brand name */
  brandName: string;
  /** Tagline or value proposition */
  tagline: string;
  /** Logo image URL - use staticFile('logo.png') for local files */
  logoUrl?: string;
  /** Primary brand color */
  primaryColor?: string;
  /** Secondary brand color */
  secondaryColor?: string;
  /** Accent color */
  accentColor?: string;
  /** Heading font family */
  headingFont?: string;
  /** Body font family */
  bodyFont?: string;
}

export const BrandIntro: React.FC<BrandIntroProps> = ({
  brandName,
  tagline,
  logoUrl,
  primaryColor = '#6366f1',
  secondaryColor = '#8b5cf6',
  accentColor = '#ec4899',
  headingFont = 'Inter, system-ui, sans-serif',
  bodyFont = 'Inter, system-ui, sans-serif',
}) => {
  const { fps, durationInFrames } = useVideoConfig();

  // Calculate timing in seconds, then convert to frames
  const logoStart = 0;
  const brandNameStart = Math.floor(0.5 * fps); // 0.5 seconds
  const taglineStart = Math.floor(1 * fps); // 1 second

  // Premount duration - 1 second before each element appears
  const premountDuration = Math.floor(1 * fps);

  return (
    <AbsoluteFill>
      {/* Animated gradient background - full duration, no premount needed */}
      <GradientBackground
        colors={[primaryColor, secondaryColor, accentColor]}
        direction={135}
        animate
        animationSpeed={0.3}
      />

      {/* Dark overlay for better text readability */}
      <AbsoluteFill
        style={{
          background: 'rgba(0, 0, 0, 0.3)',
        }}
      />

      {/* Content container */}
      <AbsoluteFill
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 60,
        }}
      >
        {/* Logo (if provided) - with premountFor per best practices */}
        {logoUrl && (
          <Sequence
            from={logoStart}
            durationInFrames={durationInFrames - logoStart}
            premountFor={premountDuration}
            layout="none"
          >
            <BrandLogo
              src={logoUrl}
              width={180}
              animation="scale"
              delay={0}
            />
          </Sequence>
        )}

        {/* Spacer */}
        <div style={{ height: 40 }} />

        {/* Brand name - with premountFor per best practices */}
        <Sequence
          from={brandNameStart}
          durationInFrames={durationInFrames - brandNameStart}
          premountFor={premountDuration}
          layout="none"
        >
          <BrandText
            fontFamily={headingFont}
            fontSize={72}
            fontWeight={700}
            color="#ffffff"
            animation="slide-up"
            delay={0}
          >
            {brandName}
          </BrandText>
        </Sequence>

        {/* Spacer */}
        <div style={{ height: 20 }} />

        {/* Tagline - with premountFor per best practices */}
        <Sequence
          from={taglineStart}
          durationInFrames={durationInFrames - taglineStart}
          premountFor={premountDuration}
          layout="none"
        >
          <BrandText
            fontFamily={bodyFont}
            fontSize={28}
            fontWeight={400}
            color="rgba(255, 255, 255, 0.9)"
            animation="fade-in"
            delay={0}
            style={{ maxWidth: 600, lineHeight: 1.5 }}
          >
            {tagline}
          </BrandText>
        </Sequence>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export default BrandIntro;
