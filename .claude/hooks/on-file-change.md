# On File Change Hook

Automatically triggered when files matching specific patterns are modified.

## Trigger Rules

### React/Next.js Components
**Pattern:** `app/**/*.tsx`, `app/components/**/*.tsx`
**Skills:** vercel-react-best-practices, web-design-guidelines
**Action:**
- Check for request waterfalls
- Validate dynamic imports for heavy components
- Verify Suspense boundaries
- Check accessibility compliance

### Remotion Video Files
**Pattern:** `remotion/**/*.tsx`, `remotion/**/*.ts`
**Skills:** remotion
**Action:**
- Validate composition patterns
- Check animation timing
- Verify proper use of useCurrentFrame/useVideoConfig

### Agent Files
**Pattern:** `lib/agents/*.ts`
**Skills:** vercel-react-best-practices
**Plugins:** code-review
**Action:**
- Ensure SkillLoader is properly integrated
- Validate skill injection in buildPrompt()
- Check for proper error handling

### Marketing/Landing Pages
**Pattern:** `app/**/page.tsx` (when path contains: home, landing, pricing, features)
**Skills:** copywriting, page-cro, marketing-psychology
**Action:**
- Review headlines and CTAs
- Check value proposition clarity
- Validate social proof elements

### API Routes
**Pattern:** `app/api/**/*.ts`
**Skills:** vercel-react-best-practices (server-* rules)
**Action:**
- Check proper caching strategies
- Validate error handling
- Ensure no sensitive data exposure

## Enforcement Level
- **Blocking:** TypeScript errors, security issues
- **Warning:** Style violations, missing optimizations
- **Advisory:** Best practice suggestions
