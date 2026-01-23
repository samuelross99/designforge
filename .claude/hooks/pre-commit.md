# Pre-Commit Hook

Before committing changes, verify:

1. **React Best Practices**: Check that modified React/Next.js files follow vercel-react-best-practices rules:
   - No request waterfalls
   - Dynamic imports for heavy components
   - Proper Suspense boundaries
   - No problematic barrel imports

2. **UI Changes**: If UI components were modified:
   - Run accessibility checks
   - Verify responsive design
   - Check semantic HTML

3. **Copy Changes**: If marketing copy was modified:
   - Verify headlines follow copywriting best practices
   - Check CTA clarity
   - Ensure value propositions are compelling

4. **TypeScript**: Ensure no type errors in modified files

## Trigger Files
- `app/**/*.tsx`
- `lib/**/*.ts`
- `remotion/**/*.tsx`
