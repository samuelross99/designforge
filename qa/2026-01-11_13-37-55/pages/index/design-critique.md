# Enhanced Design Critique: http://localhost:3000/

**Page ID:** home-desktop
**Breakpoint:** desktop
**Overall Score:** 82/100
**Timestamp:** 2026-01-11T19:30:00Z

## Top Priorities

1. **Fix color contrast accessibility issues** (high impact, quick-win)
   Test all gold text on dark backgrounds using WebAIM Contrast Checker and adjust values to meet WCAG AA requirements. Lighten body text to #F0D478 or switch to white/light gray (#E5E5E5) for body content, reserving darker gold (#D4AF37) for headings and decorative elements only. This addresses both legal compliance (ADA, WCAG) and improves readability for users with vision impairments.
   _From: Q_accessibility_
2. **Establish clear CTA hierarchy** (high impact, quick-win)
   Reduce primary CTAs from multiple instances to 2 maximum (hero + final conversion section). Style primary CTAs as solid gold buttons with high contrast, convert secondary CTAs (case studies, insights, 'learn more' links) to ghost buttons or text links. This reduces decision paralysis and increases conversion rates by creating clear visual priority.
   _From: F_navigation_
3. **Add client logo bar for immediate credibility** (high impact, moderate)
   Insert a 'Trusted by' client logo bar immediately after the stats section, featuring 6-8 recognizable mining industry company names or investor logos. This establishes credibility within the first screen and provides social proof that resonates with the C-suite audience.
   _From: G_credibility_
4. **Enhance testimonials with full attribution** (high impact, moderate)
   Add author photos, full names, titles, company names with logos, and specific project context to testimonial cards. Include distinct visual treatment (border, subtle shadow, or background color differentiation) to separate quotes. Remove redundant quotation marks if using card-based design. This significantly increases credibility and trust.
   _From: G_credibility_
5. **Add aria-labels and focus indicators for accessibility** (high impact, quick-win)
   Implement aria-label attributes on all capability and audience segment icons (e.g., aria-label='Mining Strategy' with aria-hidden='true' on decorative icons). Add visible focus indicators (2px solid gold outline with 2px offset) on all interactive elements including navigation links, buttons, and form inputs. Critical for screen reader and keyboard-only users.
   _From: Q_accessibility_

## Quick Wins

- Test and adjust gold body text from #D4AF37 to #F0D478 or white (#FFFFFF) on dark backgrounds for WCAG AA contrast compliance (30 minutes)
- Add newsletter form value proposition: 'Quarterly insights on mining M&A, ESG trends, and market intelligence' above email input field (15 minutes)
- Implement primary CTA visual hierarchy: make hero and final section CTAs solid gold buttons, convert inline 'Learn more' CTAs to ghost buttons or text links (30 minutes)
- Add aria-label attributes to capability section icons: aria-label='Mining Strategy' with aria-hidden='true' on decorative icons with adjacent text (30 minutes)
- Add visible focus indicators: 2px solid gold (#D4AF37) outline with 2px offset on all navigation links, buttons, and form inputs (45 minutes)

---

## A. Page Summary

**Purpose Clarity:** clear
**Primary Action:** Contact the firm for mining consultancy services via 'Have a project in mind?' form
**Target Audience:** C-suite executives and decision-makers in mining industry, institutional investors, technical providers, and government officials

## B. Visual Hierarchy

**Eye Flow:** Hero headline with gold accent → Stats bar (35+ Years, C-Suite Rules, Global Reach) → Audience segmentation cards → Capabilities grid → Featured project → Testimonials → Latest thinking → Final CTA. The path is intentional and follows a classic B2B conversion funnel from value proposition through credibility building to conversion.
**Rating:** pass

## Q. Accessibility

**Overall Estimate:** needs-review
**Contrast Issues:**
- Gold body text (#D4AF37) on dark backgrounds (#000000, #1A1A1A) likely fails WCAG AA contrast ratio (4.5:1 for normal text, 3:1 for large text)
- Gold icons (#D4AF37) on dark backgrounds may not meet WCAG AA contrast requirements for graphical elements (3:1)
- Some gray text (#666666) on white backgrounds may have borderline contrast - needs verification
