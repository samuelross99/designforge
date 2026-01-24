'use client';

import { useState, useCallback, useEffect, useRef } from 'react';

export interface UseCarouselOptions {
  /** Total number of slides */
  totalSlides: number;
  /** Initial slide index (default: 0) */
  initialSlide?: number;
  /** Auto-play interval in ms (default: 5000, set to 0 to disable) */
  autoPlayInterval?: number;
  /** Enable infinite loop (default: true) */
  infinite?: boolean;
  /** Pause on hover (default: true) */
  pauseOnHover?: boolean;
}

export interface UseCarouselReturn {
  /** Current slide index */
  currentSlide: number;
  /** Go to a specific slide */
  goToSlide: (index: number) => void;
  /** Go to next slide */
  nextSlide: () => void;
  /** Go to previous slide */
  prevSlide: () => void;
  /** Whether auto-play is paused */
  isPaused: boolean;
  /** Pause auto-play */
  pause: () => void;
  /** Resume auto-play */
  resume: () => void;
  /** Props to spread on the carousel container for hover pause */
  containerProps: {
    onMouseEnter: () => void;
    onMouseLeave: () => void;
  };
}

/**
 * Hook for managing carousel state and auto-play.
 */
export function useCarousel(options: UseCarouselOptions): UseCarouselReturn {
  const {
    totalSlides,
    initialSlide = 0,
    autoPlayInterval = 5000,
    infinite = true,
    pauseOnHover = true,
  } = options;

  const [currentSlide, setCurrentSlide] = useState(initialSlide);
  const [isPaused, setIsPaused] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval>>();
  const isHoveredRef = useRef(false);

  // Go to a specific slide
  const goToSlide = useCallback((index: number) => {
    if (index < 0) {
      setCurrentSlide(infinite ? totalSlides - 1 : 0);
    } else if (index >= totalSlides) {
      setCurrentSlide(infinite ? 0 : totalSlides - 1);
    } else {
      setCurrentSlide(index);
    }
  }, [totalSlides, infinite]);

  // Go to next slide
  const nextSlide = useCallback(() => {
    goToSlide(currentSlide + 1);
  }, [currentSlide, goToSlide]);

  // Go to previous slide
  const prevSlide = useCallback(() => {
    goToSlide(currentSlide - 1);
  }, [currentSlide, goToSlide]);

  // Pause auto-play
  const pause = useCallback(() => {
    setIsPaused(true);
  }, []);

  // Resume auto-play
  const resume = useCallback(() => {
    setIsPaused(false);
  }, []);

  // Handle mouse enter (for pause on hover)
  const handleMouseEnter = useCallback(() => {
    isHoveredRef.current = true;
    if (pauseOnHover) {
      pause();
    }
  }, [pauseOnHover, pause]);

  // Handle mouse leave
  const handleMouseLeave = useCallback(() => {
    isHoveredRef.current = false;
    if (pauseOnHover) {
      resume();
    }
  }, [pauseOnHover, resume]);

  // Auto-play effect
  useEffect(() => {
    if (autoPlayInterval <= 0 || isPaused) {
      return;
    }

    intervalRef.current = setInterval(() => {
      if (!isHoveredRef.current) {
        nextSlide();
      }
    }, autoPlayInterval);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [autoPlayInterval, isPaused, nextSlide]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []);

  return {
    currentSlide,
    goToSlide,
    nextSlide,
    prevSlide,
    isPaused,
    pause,
    resume,
    containerProps: {
      onMouseEnter: handleMouseEnter,
      onMouseLeave: handleMouseLeave,
    },
  };
}
