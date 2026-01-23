/**
 * FeatureShowcase Composition
 *
 * Showcases multiple features or services with animated cards.
 * Great for product demos or service overviews.
 *
 * FOLLOWS REMOTION BEST PRACTICES:
 * - Uses <Sequence> with premountFor for all child components
 * - Times animations in seconds, multiplied by fps
 * - All animations driven by useCurrentFrame()
 * - Uses proper spring configs
 * - NO CSS transitions or animations
 */

import React from 'react';
import { AbsoluteFill, Sequence, useVideoConfig, interpolate, useCurrentFrame, spring } from 'remotion';
import { BrandText } from '../components/BrandText';
import { GradientBackground } from '../components/GradientBackground';

interface Feature {
  icon: string;
  title: string;
  description: string;
}

export interface FeatureShowcaseProps {
  /** Main title */
  title: string;
  /** Features to showcase */
  features: Feature[];
  /** Primary brand color */
  primaryColor?: string;
  /** Secondary brand color */
  secondaryColor?: string;
  /** Heading font family */
  headingFont?: string;
  /** Body font family */
  bodyFont?: string;
  /** Background style */
  backgroundStyle?: 'gradient' | 'dark' | 'light';
}

/**
 * Spring configurations following Remotion best practices
 */
const SPRING_CONFIGS = {
  smooth: { damping: 200 },
  snappy: { damping: 20, stiffness: 200 },
};

/**
 * FeatureCard Component - Internal
 * All animations driven by useCurrentFrame()
 */
const FeatureCard: React.FC<{
  feature: Feature;
  index: number;
  primaryColor: string;
  bodyFont: string;
}> = ({ feature, index, primaryColor, bodyFont }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Stagger timing per card - delay in frames
  const delayFrames = index * Math.floor(0.33 * fps); // 0.33 seconds between each
  const animationFrame = Math.max(0, frame - delayFrames);

  // Spring animation with smooth config
  const springVal = spring({
    frame: animationFrame,
    fps,
    config: SPRING_CONFIGS.smooth,
  });

  // Calculate animation values (frame-driven, NOT CSS)
  const opacity = interpolate(animationFrame, [0, Math.floor(0.5 * fps)], [0, 1], {
    extrapolateRight: 'clamp',
    extrapolateLeft: 'clamp',
  });
  const translateX = interpolate(springVal, [0, 1], [50, 0]);
  const scale = interpolate(springVal, [0, 1], [0.9, 1]);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: 30,
        background: 'rgba(255, 255, 255, 0.1)',
        borderRadius: 16,
        backdropFilter: 'blur(10px)',
        border: '1px solid rgba(255, 255, 255, 0.2)',
        width: 280,
        opacity,
        transform: `translateX(${translateX}px) scale(${scale})`,
      }}
    >
      {/* Icon */}
      <div style={{ fontSize: 48, marginBottom: 16 }}>
        {feature.icon}
      </div>

      {/* Title */}
      <div
        style={{
          fontFamily: bodyFont,
          fontSize: 20,
          fontWeight: 600,
          color: '#ffffff',
          marginBottom: 8,
          textAlign: 'center',
        }}
      >
        {feature.title}
      </div>

      {/* Description */}
      <div
        style={{
          fontFamily: bodyFont,
          fontSize: 14,
          fontWeight: 400,
          color: 'rgba(255, 255, 255, 0.8)',
          textAlign: 'center',
          lineHeight: 1.5,
        }}
      >
        {feature.description}
      </div>
    </div>
  );
};

export const FeatureShowcase: React.FC<FeatureShowcaseProps> = ({
  title,
  features,
  primaryColor = '#6366f1',
  secondaryColor = '#8b5cf6',
  headingFont = 'Inter, system-ui, sans-serif',
  bodyFont = 'Inter, system-ui, sans-serif',
  backgroundStyle = 'gradient',
}) => {
  const { fps, durationInFrames } = useVideoConfig();

  // Timing in seconds, converted to frames
  const titleStart = 0;
  const featuresStart = Math.floor(0.5 * fps); // 0.5 seconds
  const premountDuration = Math.floor(1 * fps); // 1 second premount

  const backgroundColor =
    backgroundStyle === 'dark'
      ? '#0f172a'
      : backgroundStyle === 'light'
      ? '#f8fafc'
      : undefined;

  const textColor = backgroundStyle === 'light' ? '#0f172a' : '#ffffff';

  return (
    <AbsoluteFill>
      {/* Background */}
      {backgroundStyle === 'gradient' ? (
        <GradientBackground
          colors={[primaryColor, secondaryColor]}
          direction={135}
          animate
          animationSpeed={0.2}
        />
      ) : (
        <AbsoluteFill style={{ background: backgroundColor }} />
      )}

      {/* Overlay for gradient */}
      {backgroundStyle === 'gradient' && (
        <AbsoluteFill style={{ background: 'rgba(0, 0, 0, 0.2)' }} />
      )}

      {/* Content */}
      <AbsoluteFill
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 60,
        }}
      >
        {/* Title - with premountFor per best practices */}
        <Sequence
          from={titleStart}
          durationInFrames={durationInFrames - titleStart}
          premountFor={premountDuration}
          layout="none"
        >
          <BrandText
            fontFamily={headingFont}
            fontSize={56}
            fontWeight={700}
            color={textColor}
            animation="slide-up"
            delay={0}
            style={{ marginBottom: 50 }}
          >
            {title}
          </BrandText>
        </Sequence>

        {/* Features - with premountFor per best practices */}
        <Sequence
          from={featuresStart}
          durationInFrames={durationInFrames - featuresStart}
          premountFor={premountDuration}
          layout="none"
        >
          <div
            style={{
              display: 'flex',
              gap: 24,
              flexWrap: 'wrap',
              justifyContent: 'center',
            }}
          >
            {features.slice(0, 3).map((feature, index) => (
              <FeatureCard
                key={index}
                feature={feature}
                index={index}
                primaryColor={primaryColor}
                bodyFont={bodyFont}
              />
            ))}
          </div>
        </Sequence>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export default FeatureShowcase;
