/**
 * DesignForge Navigation Extractor
 *
 * Extracts nested navigation structures including dropdown menus,
 * CTA buttons, and mobile menu configuration.
 *
 * @module designforge/lib/clone/extractors/navigation-extractor
 */

import {
  BaseExtractor,
  type ExtractionContext,
  type ExtractorConfig,
  resolveUrl,
} from './base-extractor';
import type { NavigationItem, ExtractedNavigation } from '../../types/clone';

// =============================================================================
// Types
// =============================================================================

export interface NavigationExtractionResult extends ExtractedNavigation {
  /** Raw nav items before processing */
  rawItems?: number;
  /** Extraction source (header, nav, etc) */
  source?: string;
}

export interface NavigationExtractorOptions {
  /** Maximum depth for nested menus */
  maxDepth?: number;
  /** Extract mobile menu colors */
  extractMobileColors?: boolean;
  /** Detect CTA buttons */
  detectCTA?: boolean;
  /** Enable hover-triggered submenu detection for JS-based menus */
  hoverDetection?: boolean;
  /** Timeout in ms for hover submenu detection */
  hoverTimeout?: number;
}

interface RawNavItem {
  label: string;
  href: string;
  classes: string;
  hasChildren: boolean;
  children: RawNavItem[];
  isCTA: boolean;
}

interface RawNavData {
  logo: {
    src: string | null;
    alt: string | null;
    text: string | null;
    href: string;
  } | null;
  items: RawNavItem[];
  isSticky: boolean;
  mobileMenuBg: string | null;
  mobileMenuText: string | null;
  source: string;
}

// =============================================================================
// Navigation Extractor
// =============================================================================

export class NavigationExtractor extends BaseExtractor<NavigationExtractionResult> {
  private extractOptions: Required<NavigationExtractorOptions>;

  constructor(config?: Partial<ExtractorConfig & { extractOptions?: NavigationExtractorOptions }>) {
    super({
      name: 'navigation',
      enabled: true,
      ...config,
    });
    this.extractOptions = {
      maxDepth: config?.extractOptions?.maxDepth ?? 3,
      extractMobileColors: config?.extractOptions?.extractMobileColors ?? true,
      detectCTA: config?.extractOptions?.detectCTA ?? true,
      hoverDetection: config?.extractOptions?.hoverDetection ?? true,
      hoverTimeout: config?.extractOptions?.hoverTimeout ?? 1000, // Increased for slower menus
    };
  }

  protected async doExtract(
    context: ExtractionContext,
    warnings: string[]
  ): Promise<NavigationExtractionResult> {
    const { client, baseUrl } = context;

    // Extract navigation data in one evaluate call
    const rawData = await client.evaluate((): RawNavData => {
      const result: RawNavData = {
        logo: null,
        items: [],
        isSticky: false,
        mobileMenuBg: null,
        mobileMenuText: null,
        source: 'unknown',
      };

      // Find the main navigation container
      const headerEl = document.querySelector('header') ||
                       document.querySelector('[role="banner"]') ||
                       document.querySelector('nav') ||
                       document.querySelector('.navbar, .nav-container, .header');

      if (!headerEl) {
        return result;
      }

      result.source = headerEl.tagName.toLowerCase();

      // Check if header is sticky/fixed
      const headerStyle = window.getComputedStyle(headerEl);
      result.isSticky = headerStyle.position === 'fixed' ||
                        headerStyle.position === 'sticky' ||
                        headerEl.classList.contains('sticky') ||
                        headerEl.classList.contains('fixed');

      // Extract logo
      const logoSelectors = [
        'a[href="/"] img',
        'a[href="./"] img',
        '.logo img',
        '.brand img',
        '.navbar-brand img',
        'header > a img',
        'a.logo img',
        '[class*="logo"] img',
      ];

      for (const selector of logoSelectors) {
        const logoImg = headerEl.querySelector(selector) as HTMLImageElement;
        if (logoImg) {
          const logoLink = logoImg.closest('a');
          result.logo = {
            src: logoImg.src,
            alt: logoImg.alt || null,
            text: null,
            href: logoLink?.getAttribute('href') || '/',
          };
          break;
        }
      }

      // If no image logo, look for text logo
      if (!result.logo) {
        const textLogoSelectors = [
          '.logo',
          '.brand',
          '.navbar-brand',
          '[class*="logo"]',
          'a[href="/"]',
        ];

        for (const selector of textLogoSelectors) {
          const textLogo = headerEl.querySelector(selector);
          if (textLogo && textLogo.textContent?.trim()) {
            const logoLink = textLogo.closest('a') || textLogo.querySelector('a');
            result.logo = {
              src: null,
              alt: null,
              text: textLogo.textContent.trim(),
              href: logoLink?.getAttribute('href') || (textLogo as HTMLAnchorElement).href || '/',
            };
            break;
          }
        }
      }

      // Extract navigation items - try mobile menu first as it often has complete nested structure
      // WordPress Responsive Menu Pro and similar plugins store full menu in separate containers
      const mobileMenuContainerSelectors = [
        '#rmp_menu_wrap',              // WordPress Responsive Menu Pro
        '#rmp-container',              // Responsive Menu Pro alt
        '.mobile-menu-container',
        '.off-canvas-menu',
        '.slide-menu',
        '[class*="responsive-menu"]',
        '#mobile-nav',
        '.nav-mobile',
      ];

      // Standard nav selectors
      const navSelectors = [
        // Mobile menu selectors (check first)
        ':scope ul.rmp-menu > li',
        ':scope .rmp-menu > li',
        // Standard selectors
        ':scope > ul > li',
        ':scope nav > ul > li',
        ':scope .nav > li',
        ':scope .menu > li',
        ':scope .navigation > li',
        ':scope ul.nav > li',
        ':scope ul.menu > li',
      ];

      // Helper to find nav items in an element
      function findNavItems(el: Element): NodeListOf<Element> | null {
        for (const selector of navSelectors) {
          const items = el.querySelectorAll(selector);
          if (items.length > 0) return items;
        }
        // Fallback: find any ul inside
        const ul = el.querySelector('ul');
        if (ul) {
          return ul.querySelectorAll(':scope > li');
        }
        return null;
      }

      // Try mobile menu first
      let mobileMenuEl: Element | null = null;
      let navItems: NodeListOf<Element> | null = null;

      for (const selector of mobileMenuContainerSelectors) {
        const el = document.querySelector(selector);
        if (el) {
          const items = findNavItems(el);
          if (items && items.length > 0) {
            mobileMenuEl = el;
            navItems = items;
            result.source = 'mobile-menu';
            break;
          }
        }
      }

      // If no mobile menu found or no items, fall back to header nav
      if (!navItems || navItems.length === 0) {
        const navEl = headerEl.querySelector('nav') || headerEl;
        navItems = findNavItems(navEl);
      }

      // Parse navigation items recursively
      function parseNavItem(li: Element, depth: number = 0): RawNavItem | null {
        if (depth > 3) return null;

        const link = li.querySelector(':scope > a') || li.querySelector('a');
        if (!link) return null;

        const label = link.textContent?.trim() || '';
        const href = (link as HTMLAnchorElement).getAttribute('href') || '#';
        const classes = li.className;

        // Check if this looks like a CTA button
        const linkClasses = link.className.toLowerCase();
        const labelLower = label.toLowerCase();

        // CTA detection: check classes AND common CTA text patterns
        // Normalize apostrophes (curly ' to straight ')
        const normalizedLabel = labelLower.replace(/[\u2018\u2019\u201B\u0060\u00B4]/g, "'");
        const ctaTextPatterns = [
          "let's talk", "lets talk", "get started", "contact us", "contact",
          "book a call", "schedule", "free trial", "sign up", "get in touch",
          "request", "demo", "try free", "start now", "join", "subscribe"
        ];
        const hasCtaText = ctaTextPatterns.some(pattern => normalizedLabel.includes(pattern));
        const hasCtaClass = linkClasses.includes('btn') ||
                           linkClasses.includes('button') ||
                           linkClasses.includes('cta') ||
                           link.classList.contains('btn') ||
                           link.classList.contains('button');
        const isCTA = hasCtaClass || hasCtaText;

        // Check for submenu indicator class (WordPress pattern)
        const hasChildrenIndicator = classes.includes('menu-item-has-children') ||
                                     classes.includes('has-children') ||
                                     classes.includes('has-dropdown') ||
                                     classes.includes('dropdown');

        // Look for nested submenu with expanded selectors
        const submenuSelectors = [
          ':scope > ul',
          ':scope > .submenu',
          ':scope > .dropdown-menu',
          ':scope > .dropdown',
          ':scope > div > ul',
          ':scope > .sub-menu',
          // WordPress Responsive Menu Pro patterns
          ':scope > .rmp-submenu',
          ':scope > ul.rmp-submenu',
          ':scope > nav > ul',
          // Additional common patterns
          ':scope > .menu-dropdown',
          ':scope > .nav-dropdown',
          ':scope > [class*="submenu"]',
          ':scope > [class*="dropdown"]',
        ];

        let submenu: Element | null = null;
        for (const selector of submenuSelectors) {
          submenu = li.querySelector(selector);
          if (submenu) break;
        }

        // If no submenu found but has indicator class, try broader search
        if (!submenu && hasChildrenIndicator) {
          // Look for any nested ul that contains li elements
          const anyUl = li.querySelector('ul');
          if (anyUl && anyUl.querySelector('li')) {
            submenu = anyUl;
          }
        }

        const item: RawNavItem = {
          label,
          href,
          classes,
          hasChildren: !!submenu || hasChildrenIndicator,
          children: [],
          isCTA,
        };

        if (submenu && depth < 3) {
          const subItems = submenu.querySelectorAll(':scope > li');
          subItems.forEach((subLi) => {
            const child = parseNavItem(subLi, depth + 1);
            if (child) {
              item.children.push(child);
            }
          });
        }

        return item;
      }

      if (navItems) {
        navItems.forEach((li) => {
          const item = parseNavItem(li);
          if (item) {
            result.items.push(item);
          }
        });
      }

      // Also look for standalone CTA buttons
      const ctaSelectors = [
        '.btn-primary',
        '.btn-cta',
        '.cta-button',
        'a.button',
        '[class*="cta"]',
        'a.btn',
      ];

      for (const selector of ctaSelectors) {
        const ctas = headerEl.querySelectorAll(selector);
        ctas.forEach((cta) => {
          const href = (cta as HTMLAnchorElement).getAttribute('href') || '#';
          const label = cta.textContent?.trim() || '';

          // Don't add duplicates
          if (label && !result.items.some(item => item.label === label)) {
            result.items.push({
              label,
              href,
              classes: cta.className,
              hasChildren: false,
              children: [],
              isCTA: true,
            });
          }
        });
      }

      // Try to extract mobile menu colors
      const mobileMenuColorSelectors = [
        '.mobile-menu',
        '.mobile-nav',
        '.off-canvas',
        '.slide-menu',
        '[class*="mobile-menu"]',
        '[class*="mobile-nav"]',
      ];

      for (const selector of mobileMenuColorSelectors) {
        const mobileMenu = document.querySelector(selector);
        if (mobileMenu) {
          const style = window.getComputedStyle(mobileMenu);
          result.mobileMenuBg = style.backgroundColor;
          result.mobileMenuText = style.color;
          break;
        }
      }

      // If no mobile menu found, try to get from header or common theme colors
      if (!result.mobileMenuBg) {
        // Look for brand/accent color in CSS variables
        const rootStyle = window.getComputedStyle(document.documentElement);
        const primaryColor = rootStyle.getPropertyValue('--primary-color') ||
                            rootStyle.getPropertyValue('--brand-color') ||
                            rootStyle.getPropertyValue('--accent-color');
        if (primaryColor) {
          result.mobileMenuBg = primaryColor.trim();
        }
      }

      return result;
    });

    // Process raw data into structured navigation
    const mainNav: NavigationItem[] = [];
    const ctaButtons: NavigationItem[] = [];

    let idCounter = 0;
    const generateId = () => `nav-${++idCounter}`;

    const processItem = (raw: RawNavItem): NavigationItem => {
      const item: NavigationItem = {
        id: generateId(),
        label: raw.label,
        href: resolveUrl(raw.href, baseUrl),
        isCTA: raw.isCTA,
        originalClasses: raw.classes,
      };

      if (raw.children.length > 0) {
        item.children = raw.children.map(processItem);
      }

      return item;
    };

    for (const raw of rawData.items) {
      const item = processItem(raw);

      if (raw.isCTA && this.extractOptions.detectCTA) {
        ctaButtons.push(item);
      } else {
        mainNav.push(item);
      }
    }

    // Hover-triggered submenu detection for JavaScript-based menus
    if (this.extractOptions.hoverDetection) {
      await this.detectHoverSubmenus(client, mainNav, rawData.items, warnings);
    }

    // Build result
    const result: NavigationExtractionResult = {
      mainNav,
      isSticky: rawData.isSticky,
      rawItems: rawData.items.length,
      source: rawData.source,
    };

    if (rawData.logo) {
      result.logo = {
        src: rawData.logo.src ? resolveUrl(rawData.logo.src, baseUrl) : undefined,
        alt: rawData.logo.alt || undefined,
        text: rawData.logo.text || undefined,
        href: resolveUrl(rawData.logo.href, baseUrl),
      };
    }

    if (ctaButtons.length > 0) {
      result.ctaButtons = ctaButtons;
    }

    if (this.extractOptions.extractMobileColors && (rawData.mobileMenuBg || rawData.mobileMenuText)) {
      result.mobileConfig = {
        backgroundColor: rawData.mobileMenuBg || undefined,
        textColor: rawData.mobileMenuText || undefined,
      };
    }

    // Add warnings for empty navigation
    if (mainNav.length === 0) {
      warnings.push('No navigation items found');
    }

    return result;
  }

  /**
   * Detect submenus that appear on hover (JavaScript-based menus).
   * Uses Playwright to hover over menu items and extract revealed submenus.
   */
  private async detectHoverSubmenus(
    client: import('../../browser').AgentBrowserClient,
    mainNav: NavigationItem[],
    rawItems: RawNavItem[],
    warnings: string[]
  ): Promise<void> {
    const page = client.getPage();
    if (!page) {
      warnings.push('Hover detection skipped: no Playwright page available');
      return;
    }

    // Find items that might have children but none were detected
    // Check ALL items without children - hover detection is best-effort
    const itemsToCheck: Array<{ navItem: NavigationItem; rawItem: RawNavItem; index: number }> = [];

    for (let i = 0; i < mainNav.length; i++) {
      const navItem = mainNav[i];
      const rawItem = rawItems.find(r => r.label === navItem.label);

      if (!rawItem) continue;

      // Check all items without children (not just those with indicator classes)
      // Many sites use JS-based menus without indicator classes
      const noChildrenExtracted = !navItem.children || navItem.children.length === 0;

      // Skip items that are likely not dropdown parents (CTAs, contact links, etc.)
      const labelLower = navItem.label.toLowerCase();
      const isLikelyLeaf = labelLower.includes('contact') ||
                          labelLower.includes('login') ||
                          labelLower.includes('sign') ||
                          labelLower.includes('cart') ||
                          labelLower.includes('search');

      if (noChildrenExtracted && !isLikelyLeaf) {
        itemsToCheck.push({ navItem, rawItem, index: i });
      }
    }

    if (itemsToCheck.length === 0) {
      return; // No items need hover detection
    }

    // Only log if there are items to check
    if (itemsToCheck.length > 0) {
      console.log(`[NavigationExtractor] Checking ${itemsToCheck.length} items for hidden submenus`);
    }

    // Process each item that might have hidden submenus
    for (const { navItem, rawItem, index } of itemsToCheck) {
      try {
        // Escape special characters in label for CSS selector
        const escapedLabel = navItem.label.replace(/"/g, '\\"');

        // Try multiple selectors to find the menu item
        const selectors = [
          `header li a:text-is("${escapedLabel}")`,
          `nav li a:text-is("${escapedLabel}")`,
          `header li a:has-text("${escapedLabel}")`,
          `nav li a:has-text("${escapedLabel}")`,
          `.menu li a:has-text("${escapedLabel}")`,
        ];

        let itemToHover = null;
        for (const selector of selectors) {
          try {
            itemToHover = await page.$(selector);
            if (itemToHover) break;
          } catch {
            continue; // Selector might be invalid, try next
          }
        }

        if (!itemToHover) {
          continue; // Could not find element
        }

        await itemToHover.hover();

        // Wait for submenu to potentially appear
        await page.waitForTimeout(this.extractOptions.hoverTimeout);

        // Desktop menus often don't have submenus in the DOM - they're only in mobile menu
        // Try to find matching item in mobile menu and extract its children
        const mobileChildren = await page.evaluate((label: string) => {
          // Look for mobile menu containers
          const mobileSelectors = [
            '#rmp_menu_wrap',
            '#rmp-container',
            '#rmp-menu',
            '.rmp-menu',
            '#responsive-menu-container',
            '#mobile-menu',
            '.mobile-menu',
            '.off-canvas-menu',
          ];

          let mobileMenu: Element | null = null;
          for (const selector of mobileSelectors) {
            mobileMenu = document.querySelector(selector);
            if (mobileMenu) break;
          }

          if (!mobileMenu) return { found: false, items: [] };

          // Find the matching item in mobile menu
          const mobileLinks = Array.from(mobileMenu.querySelectorAll('a'));
          const matchingLink = mobileLinks.find(a => a.textContent?.trim() === label);

          if (!matchingLink) return { found: true, menuFound: true, items: [] };

          const li = matchingLink.closest('li');
          if (!li) return { found: true, menuFound: true, linkFound: true, items: [] };

          // Look for submenu
          const submenu = li.querySelector('ul, .rmp-submenu, .sub-menu, [class*="submenu"]');
          if (!submenu) return { found: true, menuFound: true, linkFound: true, noSubmenu: true, items: [] };

          // Extract children
          const items: Array<{ label: string; href: string; classes: string }> = [];
          const subItems = submenu.querySelectorAll(':scope > li');

          subItems.forEach((subLi) => {
            const subLink = subLi.querySelector('a');
            if (subLink) {
              const subLabel = subLink.textContent?.trim() || '';
              const subHref = (subLink as HTMLAnchorElement).getAttribute('href') || '#';
              if (subLabel) {
                items.push({
                  label: subLabel,
                  href: subHref,
                  classes: subLi.className,
                });
              }
            }
          });

          return { found: true, menuFound: true, linkFound: true, hasSubmenu: true, items };
        }, navItem.label);

        if (mobileChildren.items && mobileChildren.items.length > 0) {
          console.log(`[NavigationExtractor] Found ${mobileChildren.items.length} children for "${navItem.label}" from mobile menu`);
          navItem.children = mobileChildren.items.map((child: { label: string; href: string; classes: string }, idx: number) => ({
            id: `${navItem.id}-child-${idx + 1}`,
            label: child.label,
            href: child.href.startsWith('http') ? child.href : new URL(child.href, page.url()).href,
            originalClasses: child.classes,
          }));
          continue; // Skip regular hover detection since we found mobile menu children
        }

        // Extract submenu children that appeared after hover
        const children = await page.evaluate((label: string) => {
          // Helper to check if element is visible
          const isVisible = (el: Element): boolean => {
            const style = window.getComputedStyle(el);
            const rect = el.getBoundingClientRect();
            return style.display !== 'none' &&
                   style.visibility !== 'hidden' &&
                   parseFloat(style.opacity) > 0 &&
                   rect.width > 0 &&
                   rect.height > 0;
          };

          // Find the hovered menu item
          const links = Array.from(document.querySelectorAll('header li a, nav li a, .menu li a'));
          const link = links.find(a => a.textContent?.trim() === label);
          if (!link) return [];

          const li = link.closest('li');
          if (!li) return [];

          // Look for submenu in multiple locations
          let submenu: Element | null = null;

          // 1. Direct child selectors
          const submenuSelectors = [
            ':scope > ul',
            ':scope > .submenu',
            ':scope > .dropdown-menu',
            ':scope > .sub-menu',
            ':scope > .rmp-submenu',
            ':scope > [class*="submenu"]',
            ':scope > [class*="dropdown"]',
            ':scope > div > ul',  // Some themes wrap in div
          ];

          for (const selector of submenuSelectors) {
            const el = li.querySelector(selector);
            if (el && isVisible(el)) {
              submenu = el;
              break;
            }
          }

          // 2. Any descendant ul that's now visible
          if (!submenu) {
            const allUls = Array.from(li.querySelectorAll('ul'));
            for (const ul of allUls) {
              if (isVisible(ul)) {
                submenu = ul;
                break;
              }
            }
          }

          // 3. Look for a globally positioned submenu that might have appeared
          // (some JS menus create dropdown outside the menu structure)
          if (!submenu) {
            // Check for any visible dropdown/submenu that wasn't visible before
            const globalSubmenus = document.querySelectorAll(
              '.dropdown-menu:not([style*="display: none"]), ' +
              '.submenu:not([style*="display: none"]), ' +
              '.sub-menu:not([style*="display: none"]), ' +
              '[class*="dropdown-content"]:not([style*="display: none"])'
            );

            for (const gsm of globalSubmenus) {
              if (isVisible(gsm)) {
                // Check if this submenu relates to our hovered item
                // by checking if it's near the hovered element
                const liRect = li.getBoundingClientRect();
                const smRect = gsm.getBoundingClientRect();

                // Submenu should be roughly below or beside the menu item
                const isNearby = Math.abs(smRect.left - liRect.left) < 200 ||
                                 Math.abs(smRect.top - liRect.bottom) < 50;

                if (isNearby) {
                  submenu = gsm;
                  break;
                }
              }
            }
          }

          if (!submenu) return [];

          // Extract submenu items
          const items: Array<{ label: string; href: string; classes: string }> = [];

          // Try direct li children first, then any li descendants
          let subItems = submenu.querySelectorAll(':scope > li');
          if (subItems.length === 0) {
            subItems = submenu.querySelectorAll('li');
          }

          subItems.forEach((subLi) => {
            const subLink = subLi.querySelector(':scope > a') || subLi.querySelector('a');
            if (subLink) {
              const subLabel = subLink.textContent?.trim() || '';
              const subHref = (subLink as HTMLAnchorElement).getAttribute('href') || '#';
              if (subLabel) {
                items.push({
                  label: subLabel,
                  href: subHref,
                  classes: subLi.className,
                });
              }
            }
          });

          return items;
        }, navItem.label);

        // Add children to nav item if found
        if (children.length > 0) {
          console.log(`[NavigationExtractor] Found ${children.length} submenu items for "${navItem.label}": ${children.map(c => c.label).join(', ')}`);
          navItem.children = children.map((child, idx) => ({
            id: `${navItem.id}-child-${idx + 1}`,
            label: child.label,
            href: child.href.startsWith('http') ? child.href : new URL(child.href, page.url()).href,
            originalClasses: child.classes,
          }));
        }

        // Move mouse away to close submenu before checking next item
        await page.mouse.move(0, 0);
        await page.waitForTimeout(100);

      } catch (error) {
        // Log but don't fail - hover detection is best-effort
        warnings.push(`Hover detection failed for "${navItem.label}": ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }
}

/**
 * Create a navigation extractor with default options.
 */
export function createNavigationExtractor(
  options?: NavigationExtractorOptions
): NavigationExtractor {
  return new NavigationExtractor({
    extractOptions: options,
  });
}
