import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type { AppSettings } from '../../../lib/server/types';
import { DEFAULT_APP_SETTINGS } from '../../../lib/server/types';

const SETTINGS_FILE = path.join(process.cwd(), 'qa', 'settings.json');

/**
 * Load settings from disk.
 */
function loadSettings(): AppSettings {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const data = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf-8'));
      // Merge with defaults to ensure all fields exist
      return {
        crawler: { ...DEFAULT_APP_SETTINGS.crawler, ...data.crawler },
        capture: { ...DEFAULT_APP_SETTINGS.capture, ...data.capture },
        review: { ...DEFAULT_APP_SETTINGS.review, ...data.review },
        defaults: { ...DEFAULT_APP_SETTINGS.defaults, ...data.defaults },
        version: data.version || DEFAULT_APP_SETTINGS.version,
        updatedAt: data.updatedAt || DEFAULT_APP_SETTINGS.updatedAt,
      };
    }
  } catch (error) {
    console.error('[Settings] Failed to load settings:', error);
  }
  return { ...DEFAULT_APP_SETTINGS };
}

/**
 * Save settings to disk.
 */
function saveSettings(settings: AppSettings): void {
  try {
    const dir = path.dirname(SETTINGS_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
  } catch (error) {
    console.error('[Settings] Failed to save settings:', error);
    throw error;
  }
}

/**
 * GET /api/settings - Get current settings
 */
export async function GET() {
  try {
    const settings = loadSettings();
    return NextResponse.json({
      success: true,
      data: settings,
    });
  } catch (error) {
    console.error('[Settings API] Error loading settings:', error);
    return NextResponse.json(
      { error: 'Failed to load settings' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/settings - Update settings
 */
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();

    // Load current settings and merge with updates
    const currentSettings = loadSettings();
    const updatedSettings: AppSettings = {
      crawler: body.crawler ? { ...currentSettings.crawler, ...body.crawler } : currentSettings.crawler,
      capture: body.capture ? { ...currentSettings.capture, ...body.capture } : currentSettings.capture,
      review: body.review ? { ...currentSettings.review, ...body.review } : currentSettings.review,
      defaults: body.defaults ? { ...currentSettings.defaults, ...body.defaults } : currentSettings.defaults,
      version: currentSettings.version,
      updatedAt: new Date().toISOString(),
    };

    // Save to disk
    saveSettings(updatedSettings);

    return NextResponse.json({
      success: true,
      data: updatedSettings,
    });
  } catch (error) {
    console.error('[Settings API] Error saving settings:', error);
    return NextResponse.json(
      { error: 'Failed to save settings' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/settings/reset - Reset settings to defaults
 */
export async function POST(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const action = url.searchParams.get('action');

    if (action === 'reset') {
      const defaultSettings = {
        ...DEFAULT_APP_SETTINGS,
        updatedAt: new Date().toISOString(),
      };
      saveSettings(defaultSettings);
      return NextResponse.json({
        success: true,
        data: defaultSettings,
        message: 'Settings reset to defaults',
      });
    }

    return NextResponse.json(
      { error: 'Unknown action' },
      { status: 400 }
    );
  } catch (error) {
    console.error('[Settings API] Error:', error);
    return NextResponse.json(
      { error: 'Failed to process request' },
      { status: 500 }
    );
  }
}
