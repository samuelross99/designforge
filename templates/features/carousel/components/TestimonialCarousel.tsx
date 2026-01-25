'use client';

import React from 'react';
import { Carousel } from './Carousel';

export interface Testimonial {
  id: string;
  quote: string;
  author: string;
  role?: string;
  company?: string;
  avatar?: string;
  rating?: number;
}

export interface TestimonialCarouselProps {
  /** Array of testimonials */
  testimonials: Testimonial[];
  /** Auto-play interval in ms (default: 5000) */
  autoPlayInterval?: number;
  /** Show star ratings (default: true if testimonials have ratings) */
  showRatings?: boolean;
  /** Additional container classes */
  className?: string;
}

export function TestimonialCarousel({
  testimonials,
  autoPlayInterval = 5000,
  showRatings,
  className = '',
}: TestimonialCarouselProps) {
  const hasRatings = testimonials.some((t) => t.rating !== undefined);
  const displayRatings = showRatings ?? hasRatings;

  if (testimonials.length === 0) {
    return null;
  }

  return (
    <div className={`bg-gray-50 py-12 ${className}`}>
      <div className="container mx-auto max-w-4xl px-4">
        <Carousel
          autoPlayInterval={autoPlayInterval}
          showArrows={testimonials.length > 1}
          showDots={testimonials.length > 1}
          className="pb-12"
        >
          {testimonials.map((testimonial) => (
            <TestimonialSlide
              key={testimonial.id}
              testimonial={testimonial}
              showRating={displayRatings}
            />
          ))}
        </Carousel>
      </div>
    </div>
  );
}

interface TestimonialSlideProps {
  testimonial: Testimonial;
  showRating: boolean;
}

function TestimonialSlide({ testimonial, showRating }: TestimonialSlideProps) {
  return (
    <div className="text-center px-8 py-4">
      {/* Quote Icon */}
      <div className="mb-6">
        <svg
          className="w-12 h-12 mx-auto text-primary-200"
          fill="currentColor"
          viewBox="0 0 24 24"
        >
          <path d="M14.017 21v-7.391c0-5.704 3.731-9.57 8.983-10.609l.995 2.151c-2.432.917-3.995 3.638-3.995 5.849h4v10h-9.983zm-14.017 0v-7.391c0-5.704 3.748-9.57 9-10.609l.996 2.151c-2.433.917-3.996 3.638-3.996 5.849h3.983v10h-9.983z" />
        </svg>
      </div>

      {/* Rating Stars */}
      {showRating && testimonial.rating !== undefined && (
        <div className="flex justify-center gap-1 mb-4">
          {[1, 2, 3, 4, 5].map((star) => (
            <svg
              key={star}
              className={`w-5 h-5 ${
                star <= testimonial.rating!
                  ? 'text-yellow-400'
                  : 'text-gray-300'
              }`}
              fill="currentColor"
              viewBox="0 0 24 24"
            >
              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
            </svg>
          ))}
        </div>
      )}

      {/* Quote Text */}
      <blockquote className="text-xl text-gray-700 mb-6 leading-relaxed italic">
        "{testimonial.quote}"
      </blockquote>

      {/* Author Info */}
      <div className="flex items-center justify-center gap-4">
        {/* Avatar */}
        {testimonial.avatar ? (
          <img
            src={testimonial.avatar}
            alt={testimonial.author}
            className="w-14 h-14 rounded-full object-cover"
          />
        ) : (
          <div className="w-14 h-14 rounded-full bg-primary-100 flex items-center justify-center">
            <span className="text-xl font-semibold text-primary-600">
              {testimonial.author.charAt(0)}
            </span>
          </div>
        )}

        <div className="text-left">
          <div className="font-semibold text-gray-900">
            {testimonial.author}
          </div>
          {(testimonial.role || testimonial.company) && (
            <div className="text-sm text-gray-500">
              {testimonial.role}
              {testimonial.role && testimonial.company && ', '}
              {testimonial.company}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Example testimonials for template usage.
 */
export const exampleTestimonials: Testimonial[] = [
  {
    id: '1',
    quote: 'Working with this team has been an absolute pleasure. They delivered exactly what we needed, on time and within budget.',
    author: 'Sarah Johnson',
    role: 'CEO',
    company: 'TechStart Inc.',
    rating: 5,
  },
  {
    id: '2',
    quote: 'The attention to detail and quality of work exceeded our expectations. Highly recommended for any project.',
    author: 'Michael Chen',
    role: 'Director of Operations',
    company: 'Global Solutions',
    rating: 5,
  },
  {
    id: '3',
    quote: 'Professional, responsive, and incredibly talented. They transformed our vision into reality.',
    author: 'Emily Rodriguez',
    role: 'Marketing Manager',
    company: 'Creative Agency',
    rating: 5,
  },
];
