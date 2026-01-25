import React from 'react';

export interface CarouselSlideProps {
  /** Slide content */
  children: React.ReactNode;
  /** Additional classes */
  className?: string;
}

/**
 * Individual slide wrapper for the Carousel component.
 * Provides consistent padding and layout for slide content.
 */
export function CarouselSlide({ children, className = '' }: CarouselSlideProps) {
  return (
    <div className={`px-4 py-8 ${className}`}>
      {children}
    </div>
  );
}
