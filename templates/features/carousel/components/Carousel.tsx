'use client';

import React, { useCallback } from 'react';
import { useCarousel } from '../lib/use-carousel';

export interface CarouselProps {
  /** Carousel slides */
  children: React.ReactNode;
  /** Auto-play interval in ms (default: 5000, set to 0 to disable) */
  autoPlayInterval?: number;
  /** Show dot indicators (default: true) */
  showDots?: boolean;
  /** Show arrow controls (default: true) */
  showArrows?: boolean;
  /** Pause on hover (default: true) */
  pauseOnHover?: boolean;
  /** Additional container classes */
  className?: string;
  /** Transition duration in ms (default: 300) */
  transitionDuration?: number;
}

export function Carousel({
  children,
  autoPlayInterval = 5000,
  showDots = true,
  showArrows = true,
  pauseOnHover = true,
  className = '',
  transitionDuration = 300,
}: CarouselProps) {
  const slides = React.Children.toArray(children);
  const totalSlides = slides.length;

  const {
    currentSlide,
    goToSlide,
    nextSlide,
    prevSlide,
    containerProps,
  } = useCarousel({
    totalSlides,
    autoPlayInterval,
    pauseOnHover,
  });

  if (totalSlides === 0) {
    return null;
  }

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      {...containerProps}
    >
      {/* Slides Container */}
      <div
        className="flex transition-transform"
        style={{
          transform: `translateX(-${currentSlide * 100}%)`,
          transitionDuration: `${transitionDuration}ms`,
        }}
      >
        {slides.map((slide, index) => (
          <div
            key={index}
            className="w-full flex-shrink-0"
            aria-hidden={index !== currentSlide}
          >
            {slide}
          </div>
        ))}
      </div>

      {/* Arrow Controls */}
      {showArrows && totalSlides > 1 && (
        <>
          <button
            type="button"
            onClick={prevSlide}
            className="absolute left-4 top-1/2 -translate-y-1/2 z-10 p-2 rounded-full bg-white/80 shadow-md hover:bg-white transition-colors"
            aria-label="Previous slide"
          >
            <svg className="w-5 h-5 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <button
            type="button"
            onClick={nextSlide}
            className="absolute right-4 top-1/2 -translate-y-1/2 z-10 p-2 rounded-full bg-white/80 shadow-md hover:bg-white transition-colors"
            aria-label="Next slide"
          >
            <svg className="w-5 h-5 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </>
      )}

      {/* Dot Indicators */}
      {showDots && totalSlides > 1 && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 z-10">
          {slides.map((_, index) => (
            <button
              key={index}
              type="button"
              onClick={() => goToSlide(index)}
              className={`
                w-2.5 h-2.5 rounded-full transition-all
                ${index === currentSlide
                  ? 'bg-primary-600 w-6'
                  : 'bg-gray-300 hover:bg-gray-400'
                }
              `}
              aria-label={`Go to slide ${index + 1}`}
              aria-current={index === currentSlide}
            />
          ))}
        </div>
      )}
    </div>
  );
}
