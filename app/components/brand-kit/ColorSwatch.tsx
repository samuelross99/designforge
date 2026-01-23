'use client';

import { useState, useRef, useEffect } from 'react';

/**
 * Color roles available for swatches
 */
export const COLOR_ROLES = [
  { id: 'primary', label: 'Primary', description: 'Main brand color' },
  { id: 'secondary', label: 'Secondary', description: 'Supporting brand color' },
  { id: 'accent', label: 'Accent', description: 'Highlight and emphasis' },
  { id: 'background', label: 'Background', description: 'Page/section backgrounds' },
  { id: 'text', label: 'Text', description: 'Body text color' },
  { id: 'muted', label: 'Muted', description: 'Subtle backgrounds and borders' },
  { id: 'success', label: 'Success', description: 'Positive actions and states' },
  { id: 'warning', label: 'Warning', description: 'Caution indicators' },
  { id: 'danger', label: 'Danger', description: 'Error states and destructive actions' },
  { id: 'info', label: 'Info', description: 'Informational highlights' },
] as const;

export type ColorRole = typeof COLOR_ROLES[number]['id'];

interface ColorSwatchProps {
  /** Hex color value */
  color: string;
  /** Color name */
  name?: string;
  /** Color role */
  role?: ColorRole;
  /** Whether the color is locked */
  locked?: boolean;
  /** Size variant */
  size?: 'sm' | 'md' | 'lg';
  /** Whether to show the lock button */
  showLock?: boolean;
  /** Whether to show the role dropdown */
  showRoleDropdown?: boolean;
  /** Whether to show color info tooltip */
  showTooltip?: boolean;
  /** Callback when lock state changes */
  onLockChange?: (locked: boolean) => void;
  /** Callback when role changes */
  onRoleChange?: (role: ColorRole) => void;
  /** Callback when color is clicked */
  onClick?: () => void;
  /** Callback when color value is changed via picker */
  onColorChange?: (color: string) => void;
  /** Additional class names */
  className?: string;
}

/**
 * Determine if text should be light or dark based on background
 */
function getContrastColor(hex: string): 'white' | 'black' {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5 ? 'black' : 'white';
}

/**
 * Copy text to clipboard
 */
async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * ColorSwatch - Enhanced color swatch with lock and role controls
 */
export function ColorSwatch({
  color,
  name,
  role = 'accent',
  locked = false,
  size = 'md',
  showLock = true,
  showRoleDropdown = false,
  showTooltip = true,
  onLockChange,
  onRoleChange,
  onClick,
  onColorChange,
  className = '',
}: ColorSwatchProps) {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [showCopied, setShowCopied] = useState(false);
  const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const colorInputRef = useRef<HTMLInputElement>(null);

  const textColor = getContrastColor(color);
  const sizeClasses = {
    sm: 'w-10 h-10',
    md: 'w-14 h-14',
    lg: 'w-20 h-20',
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleCopyColor = async () => {
    const success = await copyToClipboard(color);
    if (success) {
      setShowCopied(true);
      setTimeout(() => setShowCopied(false), 1500);
    }
  };

  const handleSwatchClick = () => {
    if (onClick) {
      onClick();
    } else if (onColorChange) {
      colorInputRef.current?.click();
    } else {
      handleCopyColor();
    }
  };

  const handleColorInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onColorChange?.(e.target.value);
    setIsColorPickerOpen(false);
  };

  const currentRole = COLOR_ROLES.find(r => r.id === role);

  return (
    <div className={`relative group ${className}`}>
      {/* Main Swatch */}
      <div
        className={`${sizeClasses[size]} rounded-lg shadow-md cursor-pointer transition-transform hover:scale-105 relative overflow-hidden`}
        style={{ backgroundColor: color }}
        onClick={handleSwatchClick}
        title={showTooltip ? `${name || role}: ${color}` : undefined}
      >
        {/* Locked Indicator Overlay */}
        {locked && (
          <div className="absolute inset-0 bg-black/20 flex items-center justify-center">
            <svg
              className={`w-4 h-4 ${textColor === 'white' ? 'text-white' : 'text-gray-800'}`}
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fillRule="evenodd"
                d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z"
                clipRule="evenodd"
              />
            </svg>
          </div>
        )}

        {/* Copied Feedback */}
        {showCopied && (
          <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
            <span className="text-white text-xs font-medium">Copied!</span>
          </div>
        )}

        {/* Hidden color input for picker */}
        {onColorChange && (
          <input
            ref={colorInputRef}
            type="color"
            value={color}
            onChange={handleColorInputChange}
            className="absolute opacity-0 w-0 h-0"
          />
        )}
      </div>

      {/* Lock Button */}
      {showLock && onLockChange && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onLockChange(!locked);
          }}
          className={`absolute -top-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center transition-all ${
            locked
              ? 'bg-blue-600 text-white'
              : 'bg-gray-700 text-gray-400 opacity-0 group-hover:opacity-100'
          }`}
          title={locked ? 'Unlock color' : 'Lock color'}
        >
          {locked ? (
            <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
              <path
                fillRule="evenodd"
                d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z"
                clipRule="evenodd"
              />
            </svg>
          ) : (
            <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
              <path d="M10 2a5 5 0 00-5 5v2a2 2 0 00-2 2v5a2 2 0 002 2h10a2 2 0 002-2v-5a2 2 0 00-2-2H7V7a3 3 0 016 0v1h2V7a5 5 0 00-5-5z" />
            </svg>
          )}
        </button>
      )}

      {/* Role Dropdown */}
      {showRoleDropdown && onRoleChange && (
        <div ref={dropdownRef} className="relative mt-1">
          <button
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            className="w-full px-2 py-1 text-xs bg-gray-700 hover:bg-gray-600 rounded text-left flex items-center justify-between gap-1"
          >
            <span className="truncate">{currentRole?.label || role}</span>
            <svg
              className={`w-3 h-3 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {isDropdownOpen && (
            <div className="absolute z-50 w-40 mt-1 bg-gray-800 rounded-lg shadow-lg border border-gray-700 py-1 max-h-48 overflow-y-auto">
              {COLOR_ROLES.map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    onRoleChange(r.id);
                    setIsDropdownOpen(false);
                  }}
                  className={`w-full px-3 py-2 text-left text-sm hover:bg-gray-700 ${
                    r.id === role ? 'bg-blue-600/20 text-blue-400' : ''
                  }`}
                >
                  <div className="font-medium">{r.label}</div>
                  <div className="text-xs text-gray-400">{r.description}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Color Label (for larger sizes) */}
      {size === 'lg' && name && (
        <div className="mt-1 text-center">
          <div className="text-xs font-medium truncate">{name}</div>
          <div className="text-xs text-gray-400">{color}</div>
        </div>
      )}
    </div>
  );
}

/**
 * ColorSwatchRow - A row of color swatches with unified controls
 */
interface ColorSwatchRowProps {
  colors: Array<{
    id: string;
    hex: string;
    name?: string;
    role?: ColorRole;
    locked?: boolean;
  }>;
  onColorLockChange?: (id: string, locked: boolean) => void;
  onColorRoleChange?: (id: string, role: ColorRole) => void;
  onColorChange?: (id: string, hex: string) => void;
  showLocks?: boolean;
  showRoles?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function ColorSwatchRow({
  colors,
  onColorLockChange,
  onColorRoleChange,
  onColorChange,
  showLocks = true,
  showRoles = false,
  size = 'md',
}: ColorSwatchRowProps) {
  return (
    <div className="flex gap-3 flex-wrap">
      {colors.map((color) => (
        <ColorSwatch
          key={color.id}
          color={color.hex}
          name={color.name}
          role={color.role}
          locked={color.locked}
          size={size}
          showLock={showLocks}
          showRoleDropdown={showRoles}
          onLockChange={
            onColorLockChange
              ? (locked) => onColorLockChange(color.id, locked)
              : undefined
          }
          onRoleChange={
            onColorRoleChange
              ? (role) => onColorRoleChange(color.id, role)
              : undefined
          }
          onColorChange={
            onColorChange
              ? (hex) => onColorChange(color.id, hex)
              : undefined
          }
        />
      ))}
    </div>
  );
}

/**
 * ColorPaletteBand - Horizontal color band for quick preview
 */
interface ColorPaletteBandProps {
  colors: string[];
  height?: number;
  className?: string;
  onClick?: () => void;
}

export function ColorPaletteBand({
  colors,
  height = 32,
  className = '',
  onClick,
}: ColorPaletteBandProps) {
  return (
    <div
      className={`flex rounded-lg overflow-hidden ${onClick ? 'cursor-pointer hover:opacity-90' : ''} ${className}`}
      style={{ height }}
      onClick={onClick}
    >
      {colors.map((color, index) => (
        <div
          key={index}
          className="flex-1"
          style={{ backgroundColor: color }}
        />
      ))}
    </div>
  );
}

export default ColorSwatch;
