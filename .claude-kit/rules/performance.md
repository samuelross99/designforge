# Performance Rules

Based on `.claude/skills/vercel-react-best-practices/`

## Priority Levels

### CRITICAL

#### Avoid Request Waterfalls

```typescript
// BAD: Sequential requests
const user = await fetchUser();
const posts = await fetchPosts(user.id);  // Waits for user
const comments = await fetchComments(posts[0].id);  // Waits for posts

// GOOD: Parallel where possible
const user = await fetchUser();
const [posts, profile] = await Promise.all([
  fetchPosts(user.id),
  fetchProfile(user.id),
]);
```

#### Optimize Bundle Size

```typescript
// BAD: Import entire library
import { Button, Card, Modal, Table, ... } from 'ui-library';

// GOOD: Import specific components
import { Button } from 'ui-library/button';
import { Card } from 'ui-library/card';

// GOOD: Dynamic import for heavy components
const Modal = dynamic(() => import('ui-library/modal'));
```

### HIGH

#### Proper Async Patterns

```typescript
// Server Component (default)
export default async function Page() {
  const data = await fetchData();  // Runs on server
  return <Display data={data} />;
}

// Client Component with server action
'use client';
import { submitForm } from './actions';

export function Form() {
  return <form action={submitForm}>...</form>;
}
```

#### Suspense Boundaries

```typescript
import { Suspense } from 'react';

export default function Page() {
  return (
    <div>
      <Header />
      <Suspense fallback={<ChartSkeleton />}>
        <Chart />
      </Suspense>
      <Suspense fallback={<TableSkeleton />}>
        <DataTable />
      </Suspense>
    </div>
  );
}
```

### MEDIUM

#### Client-Side Optimizations

```typescript
// Memoize expensive computations
const processed = useMemo(() =>
  expensiveTransform(data),
  [data]
);

// Memoize callbacks
const handleClick = useCallback(() => {
  doSomething(value);
}, [value]);

// Use transitions for non-urgent updates
const [isPending, startTransition] = useTransition();
startTransition(() => {
  setSearchQuery(query);
});
```

#### Caching Strategies

```typescript
// Cache fetch results
const data = await fetch(url, {
  next: { revalidate: 3600 }  // Revalidate hourly
});

// Use unstable_cache for expensive operations
import { unstable_cache } from 'next/cache';

const getCachedData = unstable_cache(
  async (id: string) => fetchExpensiveData(id),
  ['data-cache'],
  { revalidate: 3600 }
);
```

## Anti-Patterns to Avoid

### Barrel File Imports

```typescript
// BAD: Imports everything in index.ts
import { utility } from './utils';

// GOOD: Direct import
import { utility } from './utils/specific-util';
```

### Unnecessary Client Components

```typescript
// BAD: Making component client-side unnecessarily
'use client';
export function StaticContent() {
  return <div>No interactivity needed</div>;
}

// GOOD: Server Component (default)
export function StaticContent() {
  return <div>No interactivity needed</div>;
}
```

### Inline Functions in Render

```typescript
// BAD: Creates new function every render
<button onClick={() => handleClick(item.id)}>

// GOOD: Memoized callback
const handleItemClick = useCallback((id) => {
  handleClick(id);
}, [handleClick]);

<button onClick={() => handleItemClick(item.id)}>
```

## Measurement

```bash
# Analyze bundle
npm run build
npx @next/bundle-analyzer

# Lighthouse audit
npm run test:e2e -- --project=lighthouse
```
