'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

/**
 * Template category configuration
 */
export const TEMPLATE_CATEGORIES = [
  {
    id: 'website',
    name: 'Website',
    description: 'Web page color schemes',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
      </svg>
    ),
    href: '/brand-kits/inspire?template=website',
    colors: 5,
  },
  {
    id: 'gradient',
    name: 'Gradient',
    description: 'Smooth gradient combinations',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
      </svg>
    ),
    href: '/brand-kits/inspire?template=gradient',
    colors: 3,
  },
  {
    id: 'gradient-bg',
    name: 'Gradient + BG',
    description: 'Gradient with background color',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2" />
      </svg>
    ),
    href: '/brand-kits/inspire?template=gradient-bg',
    colors: 4,
  },
  {
    id: 'illustration',
    name: 'Illustration',
    description: 'Multi-color illustration palettes',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    ),
    href: '/brand-kits/inspire?template=illustration',
    colors: 8,
  },
  {
    id: 'bootstrap',
    name: 'Bootstrap',
    description: 'Bootstrap-compatible themes',
    icon: (
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
        <path d="M5.5 2A3.5 3.5 0 002 5.5v13A3.5 3.5 0 005.5 22h13a3.5 3.5 0 003.5-3.5v-13A3.5 3.5 0 0018.5 2h-13zm3.3 5.7c0-.3.3-.7.7-.7h2.7c1 0 1.7.2 2.2.5.5.4.7.9.7 1.5 0 .5-.1.9-.4 1.2-.2.2-.4.4-.7.5.4.1.8.3 1 .6.3.4.5.9.5 1.5 0 .5-.1 1-.4 1.3-.2.3-.5.6-.9.8-.4.2-.8.3-1.3.4-.5 0-1 .1-1.5.1H9.5c-.4 0-.7-.3-.7-.7V7.7zm2 2.5h1.2c.4 0 .7 0 .9-.2.2-.1.3-.4.3-.7 0-.3-.1-.5-.3-.6-.2-.2-.5-.2-.9-.2h-1.2v1.7zm0 2.8h1.4c.5 0 .8-.1 1-.3.2-.2.4-.5.4-.8 0-.4-.1-.6-.4-.8-.2-.2-.6-.3-1-.3h-1.4V13z" />
      </svg>
    ),
    href: '/brand-kits/bootstrap',
    colors: 8,
  },
  {
    id: 'brand',
    name: 'Brand',
    description: 'Brand identity systems',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
      </svg>
    ),
    href: '/brand-kits/inspire?template=brand',
    colors: 6,
  },
  {
    id: 'recolor',
    name: 'Recolorize',
    description: 'Upload and recolor images',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
      </svg>
    ),
    href: '/brand-kits/recolorize',
    colors: 0,
  },
] as const;

export type TemplateId = typeof TEMPLATE_CATEGORIES[number]['id'];

interface TemplateSidebarProps {
  /** Currently selected template */
  selected?: TemplateId;
  /** Callback when template is selected */
  onSelect?: (template: TemplateId) => void;
  /** Whether sidebar is collapsed */
  collapsed?: boolean;
  /** Callback when collapse state changes */
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Additional class names */
  className?: string;
}

/**
 * TemplateSidebar - Navigation sidebar for template categories
 */
export function TemplateSidebar({
  selected,
  onSelect,
  collapsed = false,
  onCollapsedChange,
  className = '',
}: TemplateSidebarProps) {
  const pathname = usePathname();

  // Determine selected from URL if not provided
  const activeTemplate = selected || TEMPLATE_CATEGORIES.find(
    cat => pathname?.includes(cat.href.split('?')[0]) ||
           (pathname?.includes('/inspire') && cat.href.includes(`template=${cat.id}`))
  )?.id;

  const handleSelect = (template: TemplateId) => {
    onSelect?.(template);
  };

  return (
    <aside
      className={`bg-gray-900 border-r border-gray-800 flex flex-col transition-all duration-200 ${
        collapsed ? 'w-16' : 'w-56'
      } ${className}`}
    >
      {/* Header */}
      <div className="p-4 border-b border-gray-800 flex items-center justify-between">
        {!collapsed && (
          <h2 className="font-semibold text-sm text-gray-300">Templates</h2>
        )}
        {onCollapsedChange && (
          <button
            onClick={() => onCollapsedChange(!collapsed)}
            className="p-1 hover:bg-gray-800 rounded text-gray-400 hover:text-white"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <svg
              className={`w-4 h-4 transition-transform ${collapsed ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
            </svg>
          </button>
        )}
      </div>

      {/* Template Categories */}
      <nav className="flex-1 overflow-y-auto py-2">
        {TEMPLATE_CATEGORIES.map((category) => {
          const isActive = activeTemplate === category.id;

          return (
            <Link
              key={category.id}
              href={category.href}
              onClick={() => handleSelect(category.id)}
              className={`flex items-center gap-3 px-4 py-3 transition-colors ${
                isActive
                  ? 'bg-blue-600/20 text-blue-400 border-r-2 border-blue-500'
                  : 'text-gray-400 hover:bg-gray-800 hover:text-white'
              }`}
              title={collapsed ? category.name : undefined}
            >
              <span className={`flex-shrink-0 ${isActive ? 'text-blue-400' : ''}`}>
                {category.icon}
              </span>
              {!collapsed && (
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm">{category.name}</div>
                  <div className="text-xs text-gray-500 truncate">{category.description}</div>
                </div>
              )}
              {!collapsed && category.colors > 0 && (
                <span className="text-xs bg-gray-700 text-gray-400 px-1.5 py-0.5 rounded">
                  {category.colors}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      {!collapsed && (
        <div className="p-4 border-t border-gray-800">
          <Link
            href="/brand-kits"
            className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to Brand Kits
          </Link>
        </div>
      )}
    </aside>
  );
}

/**
 * TemplateCard - Card for template selection in grid view
 */
interface TemplateCardProps {
  template: typeof TEMPLATE_CATEGORIES[number];
  selected?: boolean;
  onClick?: () => void;
  previewColors?: string[];
}

export function TemplateCard({
  template,
  selected = false,
  onClick,
  previewColors,
}: TemplateCardProps) {
  const defaultColors = ['#3B82F6', '#8B5CF6', '#EC4899', '#F59E0B', '#10B981'];

  return (
    <button
      onClick={onClick}
      className={`p-4 rounded-xl text-left transition-all ${
        selected
          ? 'bg-blue-600/20 border-2 border-blue-500'
          : 'bg-gray-800 border-2 border-transparent hover:border-gray-600'
      }`}
    >
      {/* Color Preview */}
      <div className="h-16 rounded-lg overflow-hidden flex mb-3">
        {(previewColors || defaultColors).slice(0, template.colors || 5).map((color, i) => (
          <div key={i} className="flex-1" style={{ backgroundColor: color }} />
        ))}
      </div>

      {/* Template Info */}
      <div className="flex items-start gap-3">
        <span className={`flex-shrink-0 ${selected ? 'text-blue-400' : 'text-gray-400'}`}>
          {template.icon}
        </span>
        <div>
          <div className="font-medium text-sm">{template.name}</div>
          <div className="text-xs text-gray-500">{template.description}</div>
        </div>
      </div>
    </button>
  );
}

/**
 * TemplateSelector - Grid of template options
 */
interface TemplateSelectorProps {
  selected?: TemplateId;
  onSelect: (template: TemplateId) => void;
  className?: string;
}

export function TemplateSelector({
  selected,
  onSelect,
  className = '',
}: TemplateSelectorProps) {
  return (
    <div className={`grid grid-cols-2 md:grid-cols-3 gap-4 ${className}`}>
      {TEMPLATE_CATEGORIES.map((template) => (
        <TemplateCard
          key={template.id}
          template={template}
          selected={selected === template.id}
          onClick={() => onSelect(template.id)}
        />
      ))}
    </div>
  );
}

export default TemplateSidebar;
