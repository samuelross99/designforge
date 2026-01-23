/**
 * DesignForge Build-Time Instrumentation Plugin
 *
 * Babel plugin that injects `data-component` and `data-source` attributes
 * on JSX elements for runtime code-awareness correlation.
 *
 * @module designforge/lib/code-awareness/babel-plugin
 */

import type { PluginObj, NodePath, types as t } from '@babel/core';

/**
 * Plugin options for configuring instrumentation behavior.
 */
export interface InstrumentationPluginOptions {
  /**
   * Enable instrumentation (default: true in development, false in production).
   * When false, the plugin is a no-op.
   */
  enabled?: boolean;

  /**
   * Include file path in data-source attribute (default: true).
   */
  includeFilePath?: boolean;

  /**
   * Include line number in data-source attribute (default: true).
   */
  includeLineNumber?: boolean;

  /**
   * Include column number in data-source attribute (default: false).
   */
  includeColumn?: boolean;

  /**
   * Patterns for files to exclude from instrumentation.
   * Paths matching any pattern will not be instrumented.
   * Default: ['node_modules', '.next', 'dist', 'build']
   */
  excludePatterns?: (string | RegExp)[];

  /**
   * Patterns for files to include in instrumentation.
   * If specified, only paths matching at least one pattern will be instrumented.
   * Default: undefined (all non-excluded files)
   */
  includePatterns?: (string | RegExp)[];

  /**
   * Base directory for relative path calculation.
   * Default: process.cwd()
   */
  baseDir?: string;

  /**
   * Tag names to exclude from instrumentation.
   * Default: ['Fragment', 'Suspense', 'StrictMode', 'Profiler']
   */
  excludeTags?: string[];

  /**
   * Only instrument elements that are capitalized (component references).
   * When true, skips lowercase DOM elements like div, span, etc.
   * Default: false
   */
  componentsOnly?: boolean;
}

/**
 * Default patterns to exclude from instrumentation.
 */
const DEFAULT_EXCLUDE_PATTERNS: (string | RegExp)[] = [
  'node_modules',
  '.next',
  'dist',
  'build',
  '__tests__',
  '.test.',
  '.spec.',
];

/**
 * Default React internal tags to exclude from instrumentation.
 */
const DEFAULT_EXCLUDE_TAGS = [
  'Fragment',
  'Suspense',
  'StrictMode',
  'Profiler',
  'Provider',
  'Consumer',
];

/**
 * Check if a path matches any of the given patterns.
 */
function matchesPatterns(
  filePath: string,
  patterns: (string | RegExp)[]
): boolean {
  // Normalize path for consistent matching (handle Windows drive letters)
  const normalizedPath = filePath
    .replace(/\\/g, '/')
    .replace(/^[A-Za-z]:/, '');

  return patterns.some((pattern) => {
    if (typeof pattern === 'string') {
      // Normalize pattern as well
      const normalizedPattern = pattern.replace(/\\/g, '/');
      return normalizedPath.includes(normalizedPattern);
    }
    return pattern.test(normalizedPath) || pattern.test(filePath);
  });
}

/**
 * Get the component name from a JSX element.
 */
function getComponentName(
  path: NodePath<t.JSXOpeningElement>,
  t: typeof import('@babel/types')
): string | null {
  const name = path.node.name;

  if (t.isJSXIdentifier(name)) {
    return name.name;
  }

  if (t.isJSXMemberExpression(name)) {
    // Handle Component.SubComponent
    const parts: string[] = [];
    let current: t.JSXMemberExpression | t.JSXIdentifier = name;

    while (t.isJSXMemberExpression(current)) {
      parts.unshift(current.property.name);
      current = current.object;
    }

    if (t.isJSXIdentifier(current)) {
      parts.unshift(current.name);
    }

    return parts.join('.');
  }

  if (t.isJSXNamespacedName(name)) {
    // Handle namespace:name (rare but valid)
    return `${name.namespace.name}:${name.name.name}`;
  }

  return null;
}

/**
 * Check if an element already has a specific attribute.
 */
function hasAttribute(
  path: NodePath<t.JSXOpeningElement>,
  t: typeof import('@babel/types'),
  attrName: string
): boolean {
  return path.node.attributes.some(
    (attr) => t.isJSXAttribute(attr) && attr.name.name === attrName
  );
}

/**
 * Create a JSX attribute with a string value.
 */
function createStringAttribute(
  t: typeof import('@babel/types'),
  name: string,
  value: string
): t.JSXAttribute {
  return t.jsxAttribute(t.jsxIdentifier(name), t.stringLiteral(value));
}

/**
 * Get the relative path from baseDir.
 */
function getRelativePath(filePath: string, baseDir: string): string {
  // Normalize paths for cross-platform compatibility
  let normalizedFile = filePath.replace(/\\/g, '/');
  let normalizedBase = baseDir.replace(/\\/g, '/');

  // Handle Windows drive letter prefix (e.g., C:/project vs /project)
  // Remove drive letter from file if base doesn't have one
  const driveLetterMatch = normalizedFile.match(/^([A-Za-z]:)/);
  if (driveLetterMatch && !normalizedBase.match(/^[A-Za-z]:/)) {
    normalizedFile = normalizedFile.slice(driveLetterMatch[1].length);
  }

  // Also handle the case where base has drive letter but file doesn't
  const baseDriveMatch = normalizedBase.match(/^([A-Za-z]:)/);
  if (baseDriveMatch && !normalizedFile.match(/^[A-Za-z]:/)) {
    normalizedBase = normalizedBase.slice(baseDriveMatch[1].length);
  }

  if (normalizedFile.startsWith(normalizedBase)) {
    return normalizedFile.slice(normalizedBase.length).replace(/^\//, '');
  }

  // Try to find the base path somewhere in the file path
  const baseIndex = normalizedFile.indexOf(normalizedBase.replace(/^\//, ''));
  if (baseIndex >= 0) {
    return normalizedFile.slice(baseIndex + normalizedBase.replace(/^\//, '').length).replace(/^\//, '');
  }

  return normalizedFile;
}

/**
 * Create the DesignForge instrumentation Babel plugin.
 *
 * This plugin injects data attributes into JSX elements to enable
 * runtime correlation between rendered DOM and source code.
 *
 * @example
 * ```tsx
 * // Input
 * function MyComponent() {
 *   return <div className="container">Hello</div>;
 * }
 *
 * // Output (with instrumentation enabled)
 * function MyComponent() {
 *   return (
 *     <div
 *       className="container"
 *       data-component="MyComponent"
 *       data-source="src/MyComponent.tsx:3"
 *     >
 *       Hello
 *     </div>
 *   );
 * }
 * ```
 */
export default function designforgeInstrumentationPlugin({
  types: t,
}: {
  types: typeof import('@babel/types');
}): PluginObj {
  return {
    name: 'designforge-instrumentation',

    visitor: {
      JSXOpeningElement(path, state) {
        const opts: InstrumentationPluginOptions = state.opts || {};

        // Check if instrumentation is enabled
        const enabled = opts.enabled ?? process.env.NODE_ENV !== 'production';
        if (!enabled) {
          return;
        }

        // Get file path from state
        const filePath = state.filename || '';
        if (!filePath) {
          return;
        }

        // Check exclude patterns
        const excludePatterns = opts.excludePatterns ?? DEFAULT_EXCLUDE_PATTERNS;
        if (matchesPatterns(filePath, excludePatterns)) {
          return;
        }

        // Check include patterns (if specified)
        if (opts.includePatterns && opts.includePatterns.length > 0) {
          if (!matchesPatterns(filePath, opts.includePatterns)) {
            return;
          }
        }

        // Get component name
        const componentName = getComponentName(path, t);
        if (!componentName) {
          return;
        }

        // Check excluded tags
        const excludeTags = opts.excludeTags ?? DEFAULT_EXCLUDE_TAGS;
        if (excludeTags.includes(componentName)) {
          return;
        }

        // Check if components-only mode
        if (opts.componentsOnly) {
          // Skip lowercase tags (DOM elements)
          const firstChar = componentName.charAt(0);
          if (firstChar === firstChar.toLowerCase()) {
            return;
          }
        }

        // Get location info
        const loc = path.node.loc;
        const line = loc?.start.line ?? 0;
        const column = loc?.start.column ?? 0;

        // Build data-source value
        const baseDir = opts.baseDir ?? process.cwd();
        const relativePath = getRelativePath(filePath, baseDir);

        const includeFilePath = opts.includeFilePath ?? true;
        const includeLineNumber = opts.includeLineNumber ?? true;
        const includeColumn = opts.includeColumn ?? false;

        let sourceValue = '';
        if (includeFilePath) {
          sourceValue = relativePath;
        }
        if (includeLineNumber && line > 0) {
          sourceValue += sourceValue ? `:${line}` : String(line);
        }
        if (includeColumn && column > 0) {
          sourceValue += sourceValue ? `:${column}` : String(column);
        }

        // Add data-component attribute if not present
        if (!hasAttribute(path, t, 'data-component')) {
          // For components (capitalized), use the component name
          // For DOM elements, we could use the tag name or skip
          const firstChar = componentName.charAt(0);
          const isComponent = firstChar === firstChar.toUpperCase();

          if (isComponent) {
            path.node.attributes.push(
              createStringAttribute(t, 'data-component', componentName)
            );
          }
        }

        // Add data-source attribute if not present
        if (sourceValue && !hasAttribute(path, t, 'data-source')) {
          path.node.attributes.push(
            createStringAttribute(t, 'data-source', sourceValue)
          );
        }
      },
    },
  };
}

/**
 * Export plugin options type for external use.
 */
export type { PluginObj };

/**
 * Helper to create plugin configuration for next.config.js
 *
 * @example
 * ```js
 * // next.config.js
 * const { createNextBabelConfig } = require('designforge/lib/code-awareness/babel-plugin');
 *
 * module.exports = {
 *   // ... other config
 *   compiler: {
 *     // If using SWC, you'll need a custom SWC plugin instead
 *   },
 *   // For Babel:
 *   experimental: {
 *     forceSwcTransforms: false, // Disable SWC to use Babel
 *   },
 * };
 * ```
 */
export function createNextBabelConfig(
  options: InstrumentationPluginOptions = {}
): {
  plugins: Array<[string, InstrumentationPluginOptions]>;
} {
  return {
    plugins: [
      [
        // In a real setup, this would be the path to the compiled plugin
        'designforge/lib/code-awareness/babel-plugin',
        {
          enabled: process.env.NODE_ENV !== 'production',
          ...options,
        },
      ],
    ],
  };
}

/**
 * Integration documentation for Next.js projects.
 *
 * ## Setup Instructions
 *
 * ### 1. Create .babelrc.js in project root:
 *
 * ```js
 * module.exports = {
 *   presets: ['next/babel'],
 *   plugins: [
 *     process.env.NODE_ENV !== 'production' && [
 *       './designforge/lib/code-awareness/babel-plugin',
 *       {
 *         enabled: true,
 *         componentsOnly: false, // Set to true to only instrument React components
 *       },
 *     ],
 *   ].filter(Boolean),
 * };
 * ```
 *
 * ### 2. Update next.config.js (if needed):
 *
 * ```js
 * module.exports = {
 *   // Disable SWC to use Babel (if using Babel plugin)
 *   experimental: {
 *     forceSwcTransforms: false,
 *   },
 * };
 * ```
 *
 * ### 3. Environment-based control:
 *
 * The plugin automatically disables itself in production builds.
 * For explicit control, set the `enabled` option or use:
 *
 * ```bash
 * DESIGNFORGE_INSTRUMENTATION=true npm run dev
 * ```
 *
 * ## Verification
 *
 * After building, inspect the rendered HTML to see:
 * - `data-component="ComponentName"` on React components
 * - `data-source="path/to/file.tsx:lineNumber"` for source correlation
 *
 * ## Important Notes
 *
 * - **Production Safety**: The plugin is disabled by default in production
 * - **Third-party Code**: node_modules is excluded by default
 * - **Performance**: Minimal build-time overhead; adds small runtime attributes
 * - **Customization**: Use `includePatterns` and `excludePatterns` for fine control
 */
export const INTEGRATION_DOCS = `
DesignForge Code-Awareness Instrumentation Plugin

Setup Instructions:
1. Create .babelrc.js with the plugin configuration
2. Optionally disable SWC in next.config.js
3. Run development build to verify attributes appear

The plugin injects:
- data-component: Component name for React components
- data-source: File path and line number for source correlation

Production builds automatically skip instrumentation for safety.
`;
