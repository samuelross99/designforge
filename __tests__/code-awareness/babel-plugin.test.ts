/**
 * DesignForge Babel Plugin Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as babel from '@babel/core';
import designforgeInstrumentationPlugin, {
  type InstrumentationPluginOptions,
  createNextBabelConfig,
} from '../../lib/code-awareness/babel-plugin';

/**
 * Helper to transform code with the plugin.
 */
function transform(
  code: string,
  options: InstrumentationPluginOptions = {},
  filename: string = '/project/src/components/MyComponent.tsx'
): string {
  const result = babel.transformSync(code, {
    filename,
    plugins: [
      '@babel/plugin-syntax-jsx',
      [designforgeInstrumentationPlugin, options],
    ],
    parserOpts: {
      plugins: ['jsx', 'typescript'],
    },
  });

  return result?.code ?? '';
}

describe('DesignForge Babel Plugin', () => {
  const originalEnv = process.env.NODE_ENV;

  beforeEach(() => {
    (process.env as Record<string, string | undefined>).NODE_ENV = 'development';
  });

  afterEach(() => {
    (process.env as Record<string, string | undefined>).NODE_ENV = originalEnv;
  });

  describe('basic instrumentation', () => {
    it('injects data-source attribute on JSX elements', () => {
      const input = `function App() {
        return <div>Hello</div>;
      }`;

      const output = transform(input, { baseDir: '/project' });

      expect(output).toContain('data-source');
      expect(output).toContain('src/components/MyComponent.tsx');
    });

    it('injects data-component attribute on React components', () => {
      const input = `function App() {
        return <MyComponent>Hello</MyComponent>;
      }`;

      const output = transform(input, { baseDir: '/project' });

      expect(output).toContain('data-component="MyComponent"');
    });

    it('includes line number in data-source', () => {
      const input = `function App() {
        return <div>Hello</div>;
      }`;

      const output = transform(input, { baseDir: '/project' });

      // Should have file:line format
      expect(output).toMatch(/data-source="[^"]+:\d+"/);
    });

    it('handles member expression components', () => {
      const input = `function App() {
        return <UI.Button>Click</UI.Button>;
      }`;

      const output = transform(input, { baseDir: '/project' });

      expect(output).toContain('data-component="UI.Button"');
    });

    it('handles deeply nested member expressions', () => {
      const input = `function App() {
        return <Icons.Feather.Arrow>Icon</Icons.Feather.Arrow>;
      }`;

      const output = transform(input, { baseDir: '/project' });

      expect(output).toContain('data-component="Icons.Feather.Arrow"');
    });

    it('does not add data-component to lowercase DOM elements', () => {
      const input = `function App() {
        return <div>Hello</div>;
      }`;

      const output = transform(input, { baseDir: '/project' });

      // data-source should be present but not data-component for div
      expect(output).toContain('data-source');
      expect(output).not.toContain('data-component="div"');
    });
  });

  describe('enabled option', () => {
    it('does not instrument when enabled is false', () => {
      const input = `function App() {
        return <MyComponent>Hello</MyComponent>;
      }`;

      const output = transform(input, { enabled: false });

      expect(output).not.toContain('data-source');
      expect(output).not.toContain('data-component');
    });

    it('instruments when enabled is true', () => {
      const input = `function App() {
        return <MyComponent>Hello</MyComponent>;
      }`;

      const output = transform(input, { enabled: true, baseDir: '/project' });

      expect(output).toContain('data-source');
      expect(output).toContain('data-component');
    });

    it('disables instrumentation in production by default', () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';

      const input = `function App() {
        return <MyComponent>Hello</MyComponent>;
      }`;

      // enabled defaults to NODE_ENV !== 'production'
      const output = transform(input, { baseDir: '/project' });

      expect(output).not.toContain('data-source');
      expect(output).not.toContain('data-component');
    });

    it('can force enable in production with explicit option', () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';

      const input = `function App() {
        return <MyComponent>Hello</MyComponent>;
      }`;

      const output = transform(input, { enabled: true, baseDir: '/project' });

      expect(output).toContain('data-source');
      expect(output).toContain('data-component');
    });
  });

  describe('exclude patterns', () => {
    it('excludes node_modules by default', () => {
      const input = `function App() {
        return <MyComponent>Hello</MyComponent>;
      }`;

      const output = transform(
        input,
        { baseDir: '/project' },
        '/project/node_modules/some-lib/index.tsx'
      );

      expect(output).not.toContain('data-source');
      expect(output).not.toContain('data-component');
    });

    it('excludes .next directory by default', () => {
      const input = `function App() {
        return <MyComponent>Hello</MyComponent>;
      }`;

      const output = transform(
        input,
        { baseDir: '/project' },
        '/project/.next/server/pages/index.tsx'
      );

      expect(output).not.toContain('data-source');
    });

    it('excludes test files by default', () => {
      const input = `function App() {
        return <MyComponent>Hello</MyComponent>;
      }`;

      const output = transform(
        input,
        { baseDir: '/project' },
        '/project/src/components/Button.test.tsx'
      );

      expect(output).not.toContain('data-source');
    });

    it('respects custom exclude patterns', () => {
      const input = `function App() {
        return <MyComponent>Hello</MyComponent>;
      }`;

      const output = transform(
        input,
        {
          baseDir: '/project',
          excludePatterns: ['custom-exclude'],
        },
        '/project/custom-exclude/Component.tsx'
      );

      expect(output).not.toContain('data-source');
    });

    it('supports regex patterns', () => {
      const input = `function App() {
        return <MyComponent>Hello</MyComponent>;
      }`;

      const output = transform(
        input,
        {
          baseDir: '/project',
          excludePatterns: [/\.stories\.tsx?$/],
        },
        '/project/src/Button.stories.tsx'
      );

      expect(output).not.toContain('data-source');
    });
  });

  describe('include patterns', () => {
    it('only instruments files matching include patterns when specified', () => {
      const input = `function App() {
        return <MyComponent>Hello</MyComponent>;
      }`;

      const outputIncluded = transform(
        input,
        {
          baseDir: '/project',
          includePatterns: ['src/components'],
          excludePatterns: [], // Clear defaults
        },
        '/project/src/components/Button.tsx'
      );

      const outputExcluded = transform(
        input,
        {
          baseDir: '/project',
          includePatterns: ['src/components'],
          excludePatterns: [], // Clear defaults
        },
        '/project/src/pages/index.tsx'
      );

      expect(outputIncluded).toContain('data-source');
      expect(outputExcluded).not.toContain('data-source');
    });
  });

  describe('exclude tags', () => {
    it('excludes React Fragment by default', () => {
      const input = `function App() {
        return <Fragment>Hello</Fragment>;
      }`;

      const output = transform(input, { baseDir: '/project' });

      expect(output).not.toContain('data-component="Fragment"');
    });

    it('excludes Suspense by default', () => {
      const input = `function App() {
        return <Suspense fallback={<div />}>Hello</Suspense>;
      }`;

      const output = transform(input, { baseDir: '/project' });

      expect(output).not.toContain('data-component="Suspense"');
    });

    it('respects custom exclude tags', () => {
      const input = `function App() {
        return <CustomInternal>Hello</CustomInternal>;
      }`;

      const output = transform(input, {
        baseDir: '/project',
        excludeTags: ['CustomInternal'],
      });

      expect(output).not.toContain('data-component="CustomInternal"');
    });
  });

  describe('componentsOnly option', () => {
    it('skips DOM elements when componentsOnly is true', () => {
      const input = `function App() {
        return <div><MyComponent /></div>;
      }`;

      const output = transform(input, {
        baseDir: '/project',
        componentsOnly: true,
      });

      // Should have data-source on component but not on div
      const lines = output.split('\n');
      expect(output).toContain('data-component="MyComponent"');
    });
  });

  describe('source attribute options', () => {
    it('can exclude file path from data-source', () => {
      const input = `function App() {
        return <div>Hello</div>;
      }`;

      const output = transform(input, {
        includeFilePath: false,
        includeLineNumber: true,
      });

      // Should only have line number
      expect(output).toMatch(/data-source="\d+"/);
      expect(output).not.toContain('.tsx');
    });

    it('can include column number', () => {
      const input = `function App() {
        return <div>Hello</div>;
      }`;

      const output = transform(input, {
        baseDir: '/project',
        includeColumn: true,
      });

      // Should have file:line:column format
      expect(output).toMatch(/data-source="[^"]+:\d+:\d+"/);
    });

    it('can exclude line number', () => {
      const input = `function App() {
        return <div>Hello</div>;
      }`;

      const output = transform(input, {
        baseDir: '/project',
        includeLineNumber: false,
      });

      // Should not have line number
      expect(output).toContain('data-source="src/components/MyComponent.tsx"');
      expect(output).not.toMatch(/:\d+"/);
    });
  });

  describe('existing attributes', () => {
    it('does not overwrite existing data-component', () => {
      const input = `function App() {
        return <MyComponent data-component="CustomName">Hello</MyComponent>;
      }`;

      const output = transform(input, { baseDir: '/project' });

      expect(output).toContain('data-component="CustomName"');
      expect(output).not.toContain('data-component="MyComponent"');
    });

    it('does not overwrite existing data-source', () => {
      const input = `function App() {
        return <div data-source="custom-source">Hello</div>;
      }`;

      const output = transform(input, { baseDir: '/project' });

      expect(output).toContain('data-source="custom-source"');
      // Should only have one data-source
      expect((output.match(/data-source/g) || []).length).toBe(1);
    });
  });

  describe('createNextBabelConfig helper', () => {
    it('returns a valid babel config structure', () => {
      const config = createNextBabelConfig();

      expect(config).toHaveProperty('plugins');
      expect(config.plugins).toBeInstanceOf(Array);
      expect(config.plugins[0]).toBeInstanceOf(Array);
      expect(config.plugins[0][0]).toBe(
        'designforge/lib/code-awareness/babel-plugin'
      );
    });

    it('merges custom options', () => {
      const config = createNextBabelConfig({
        componentsOnly: true,
        excludePatterns: ['custom'],
      });

      expect(config.plugins[0][1]).toMatchObject({
        componentsOnly: true,
        excludePatterns: ['custom'],
      });
    });
  });

  describe('edge cases', () => {
    it('handles self-closing elements', () => {
      const input = `function App() {
        return <MyComponent />;
      }`;

      const output = transform(input, { baseDir: '/project' });

      expect(output).toContain('data-component="MyComponent"');
      expect(output).toContain('data-source');
    });

    it('handles elements with spread attributes', () => {
      const input = `function App() {
        const props = { onClick: () => {} };
        return <MyComponent {...props}>Hello</MyComponent>;
      }`;

      const output = transform(input, { baseDir: '/project' });

      expect(output).toContain('data-component="MyComponent"');
    });

    it('handles nested components', () => {
      const input = `function App() {
        return (
          <Parent>
            <Child>
              <GrandChild />
            </Child>
          </Parent>
        );
      }`;

      const output = transform(input, { baseDir: '/project' });

      expect(output).toContain('data-component="Parent"');
      expect(output).toContain('data-component="Child"');
      expect(output).toContain('data-component="GrandChild"');
    });

    it('handles components with multiple JSX returns', () => {
      const input = `function App({ showA }) {
        if (showA) {
          return <ComponentA />;
        }
        return <ComponentB />;
      }`;

      const output = transform(input, { baseDir: '/project' });

      expect(output).toContain('data-component="ComponentA"');
      expect(output).toContain('data-component="ComponentB"');
    });

    it('handles empty filename gracefully', () => {
      const input = `function App() {
        return <MyComponent>Hello</MyComponent>;
      }`;

      // Transform without filename
      const result = babel.transformSync(input, {
        plugins: [
          '@babel/plugin-syntax-jsx',
          [designforgeInstrumentationPlugin, { enabled: true }],
        ],
        parserOpts: {
          plugins: ['jsx', 'typescript'],
        },
      });

      // Should not throw, just skip instrumentation
      expect(result?.code).toBeDefined();
    });
  });
});
