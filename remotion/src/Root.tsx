/**
 * Root Composition
 *
 * Registers all Remotion compositions with their default props.
 * Brand context can be passed as props to customize colors, fonts, etc.
 */

import React from 'react';
import { Composition, staticFile } from 'remotion';
import { BrandIntro, BrandIntroProps } from './compositions/BrandIntro';
import { FeatureShowcase, FeatureShowcaseProps } from './compositions/FeatureShowcase';
import { TextReveal, TextRevealProps } from './compositions/TextReveal';

// =============================================================================
// Default Props
// =============================================================================

const defaultBrandIntroProps: BrandIntroProps = {
  brandName: 'Your Brand',
  tagline: 'Transform the way you work with our innovative solutions.',
  primaryColor: '#6366f1',
  secondaryColor: '#8b5cf6',
  accentColor: '#ec4899',
  headingFont: 'Inter, system-ui, sans-serif',
  bodyFont: 'Inter, system-ui, sans-serif',
};

const defaultFeatureShowcaseProps: FeatureShowcaseProps = {
  title: 'Why Choose Us',
  features: [
    {
      icon: '🚀',
      title: 'Fast & Reliable',
      description: 'Lightning-fast performance with 99.9% uptime guarantee.',
    },
    {
      icon: '🔒',
      title: 'Secure',
      description: 'Enterprise-grade security to protect your data.',
    },
    {
      icon: '💡',
      title: 'Innovative',
      description: 'Cutting-edge technology that keeps you ahead.',
    },
  ],
  primaryColor: '#6366f1',
  secondaryColor: '#8b5cf6',
  headingFont: 'Inter, system-ui, sans-serif',
  bodyFont: 'Inter, system-ui, sans-serif',
  backgroundStyle: 'gradient',
};

const defaultTextRevealProps: TextRevealProps = {
  text: 'The Future of Business Starts Here',
  subtitle: 'Join 10,000+ companies already using our platform',
  primaryColor: '#6366f1',
  secondaryColor: '#8b5cf6',
  headingFont: 'Inter, system-ui, sans-serif',
  bodyFont: 'Inter, system-ui, sans-serif',
  fontSize: 72,
};

// =============================================================================
// Root Component
// =============================================================================

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* Brand Introduction - 5 seconds */}
      <Composition
        id="BrandIntro"
        component={BrandIntro}
        durationInFrames={150}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={defaultBrandIntroProps}
        calculateMetadata={({ props }) => {
          return {
            durationInFrames: 150,
            props,
          };
        }}
      />

      {/* Brand Introduction - Square (Instagram/Social) */}
      <Composition
        id="BrandIntro-Square"
        component={BrandIntro}
        durationInFrames={150}
        fps={30}
        width={1080}
        height={1080}
        defaultProps={defaultBrandIntroProps}
      />

      {/* Brand Introduction - Vertical (TikTok/Reels) */}
      <Composition
        id="BrandIntro-Vertical"
        component={BrandIntro}
        durationInFrames={150}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={defaultBrandIntroProps}
      />

      {/* Feature Showcase - 6 seconds */}
      <Composition
        id="FeatureShowcase"
        component={FeatureShowcase}
        durationInFrames={180}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={defaultFeatureShowcaseProps}
      />

      {/* Feature Showcase - Square */}
      <Composition
        id="FeatureShowcase-Square"
        component={FeatureShowcase}
        durationInFrames={180}
        fps={30}
        width={1080}
        height={1080}
        defaultProps={defaultFeatureShowcaseProps}
      />

      {/* Text Reveal - 5 seconds */}
      <Composition
        id="TextReveal"
        component={TextReveal}
        durationInFrames={150}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={defaultTextRevealProps}
      />

      {/* Text Reveal - Square */}
      <Composition
        id="TextReveal-Square"
        component={TextReveal}
        durationInFrames={150}
        fps={30}
        width={1080}
        height={1080}
        defaultProps={{
          ...defaultTextRevealProps,
          fontSize: 56,
        }}
      />

      {/* Text Reveal - Vertical */}
      <Composition
        id="TextReveal-Vertical"
        component={TextReveal}
        durationInFrames={150}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          ...defaultTextRevealProps,
          fontSize: 48,
        }}
      />
    </>
  );
};

export default RemotionRoot;
