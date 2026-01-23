/**
 * DesignForge Profile Manager
 *
 * Manages persistent browser profiles for consistent crawling sessions.
 * Profiles can store cookies, localStorage, and custom settings.
 *
 * @module designforge/lib/browser/profile-manager
 */

import { join } from 'path';
import { mkdir, writeFile, readFile, readdir, rm } from 'fs/promises';
import { existsSync } from 'fs';
import type { BrowserProfile } from './types';

// =============================================================================
// Types
// =============================================================================

export interface StoredProfile extends BrowserProfile {
  /** Profile creation time */
  createdAt: string;
  /** Last used time */
  lastUsedAt?: string;
  /** Usage count */
  usageCount: number;
}

export interface ProfileManagerConfig {
  /** Base directory for profiles */
  baseDir: string;
}

// =============================================================================
// Default Profile Settings
// =============================================================================

const DEFAULT_PROFILE: Omit<BrowserProfile, 'name' | 'path'> = {
  viewport: { width: 1280, height: 720 },
  colorScheme: 'light',
  locale: 'en-US',
  timezone: 'America/New_York',
};

// =============================================================================
// Profile Manager
// =============================================================================

export class ProfileManager {
  private baseDir: string;
  private profilesDir: string;
  private profiles: Map<string, StoredProfile> = new Map();

  constructor(config: ProfileManagerConfig) {
    this.baseDir = config.baseDir;
    this.profilesDir = join(config.baseDir, 'profiles');
  }

  /**
   * Initialize the profile manager.
   */
  async initialize(): Promise<void> {
    await mkdir(this.profilesDir, { recursive: true });
    await this.loadProfiles();
  }

  /**
   * Load all profiles from disk.
   */
  private async loadProfiles(): Promise<void> {
    if (!existsSync(this.profilesDir)) {
      return;
    }

    const entries = await readdir(this.profilesDir, { withFileTypes: true });

    for (const entry of entries) {
      if (entry.isDirectory()) {
        const profilePath = join(this.profilesDir, entry.name, 'profile.json');
        if (existsSync(profilePath)) {
          try {
            const data = await readFile(profilePath, 'utf-8');
            const profile = JSON.parse(data) as StoredProfile;
            this.profiles.set(profile.name, profile);
          } catch (error) {
            console.error(`[ProfileManager] Failed to load profile ${entry.name}:`, error);
          }
        }
      }
    }
  }

  /**
   * Create a new profile.
   */
  async createProfile(
    name: string,
    settings?: Partial<Omit<BrowserProfile, 'name' | 'path'>>
  ): Promise<StoredProfile> {
    if (this.profiles.has(name)) {
      throw new Error(`Profile already exists: ${name}`);
    }

    const profileDir = join(this.profilesDir, name);
    await mkdir(profileDir, { recursive: true });

    const profile: StoredProfile = {
      name,
      path: profileDir,
      ...DEFAULT_PROFILE,
      ...settings,
      createdAt: new Date().toISOString(),
      usageCount: 0,
    };

    await this.saveProfile(profile);
    this.profiles.set(name, profile);

    return profile;
  }

  /**
   * Get a profile by name, creating it if it doesn't exist.
   */
  async getOrCreateProfile(
    name: string,
    settings?: Partial<Omit<BrowserProfile, 'name' | 'path'>>
  ): Promise<StoredProfile> {
    const existing = this.profiles.get(name);
    if (existing) {
      return existing;
    }
    return this.createProfile(name, settings);
  }

  /**
   * Get a profile by name.
   */
  getProfile(name: string): StoredProfile | undefined {
    return this.profiles.get(name);
  }

  /**
   * List all profiles.
   */
  listProfiles(): StoredProfile[] {
    return Array.from(this.profiles.values());
  }

  /**
   * Update a profile's settings.
   */
  async updateProfile(
    name: string,
    settings: Partial<Omit<BrowserProfile, 'name' | 'path'>>
  ): Promise<StoredProfile> {
    const profile = this.profiles.get(name);
    if (!profile) {
      throw new Error(`Profile not found: ${name}`);
    }

    const updated: StoredProfile = {
      ...profile,
      ...settings,
    };

    await this.saveProfile(updated);
    this.profiles.set(name, updated);

    return updated;
  }

  /**
   * Record profile usage.
   */
  async recordUsage(name: string): Promise<void> {
    const profile = this.profiles.get(name);
    if (!profile) {
      return;
    }

    profile.lastUsedAt = new Date().toISOString();
    profile.usageCount++;

    await this.saveProfile(profile);
  }

  /**
   * Delete a profile.
   */
  async deleteProfile(name: string): Promise<boolean> {
    const profile = this.profiles.get(name);
    if (!profile) {
      return false;
    }

    try {
      await rm(profile.path, { recursive: true, force: true });
      this.profiles.delete(name);
      return true;
    } catch (error) {
      console.error(`[ProfileManager] Failed to delete profile ${name}:`, error);
      return false;
    }
  }

  /**
   * Clone a profile.
   */
  async cloneProfile(sourceName: string, targetName: string): Promise<StoredProfile> {
    const source = this.profiles.get(sourceName);
    if (!source) {
      throw new Error(`Source profile not found: ${sourceName}`);
    }

    if (this.profiles.has(targetName)) {
      throw new Error(`Target profile already exists: ${targetName}`);
    }

    const { name, path, createdAt, lastUsedAt, usageCount, ...settings } = source;

    return this.createProfile(targetName, settings);
  }

  /**
   * Set cookies for a profile.
   */
  async setCookies(
    name: string,
    cookies: Array<{
      name: string;
      value: string;
      domain: string;
      path?: string;
    }>
  ): Promise<void> {
    const profile = this.profiles.get(name);
    if (!profile) {
      throw new Error(`Profile not found: ${name}`);
    }

    if (!profile.storageState) {
      profile.storageState = { cookies: [] };
    }

    profile.storageState.cookies = cookies.map((c) => ({
      name: c.name,
      value: c.value,
      domain: c.domain,
      path: c.path || '/',
    }));

    await this.saveProfile(profile);
  }

  /**
   * Set localStorage for a profile.
   */
  async setLocalStorage(
    name: string,
    localStorage: Record<string, string>
  ): Promise<void> {
    const profile = this.profiles.get(name);
    if (!profile) {
      throw new Error(`Profile not found: ${name}`);
    }

    if (!profile.storageState) {
      profile.storageState = { cookies: [] };
    }

    profile.storageState.localStorage = localStorage;

    await this.saveProfile(profile);
  }

  /**
   * Export a profile's storage state for Playwright.
   */
  async exportStorageState(name: string): Promise<string | undefined> {
    const profile = this.profiles.get(name);
    if (!profile?.storageState) {
      return undefined;
    }

    const stateFile = join(profile.path, 'storage-state.json');

    // Convert to Playwright storage state format
    const playwrightState = {
      cookies: profile.storageState.cookies.map((c) => ({
        name: c.name,
        value: c.value,
        domain: c.domain,
        path: c.path,
        expires: -1,
        httpOnly: false,
        secure: false,
        sameSite: 'Lax' as const,
      })),
      origins: profile.storageState.localStorage
        ? [
            {
              origin: 'http://localhost:3000', // Default origin
              localStorage: Object.entries(profile.storageState.localStorage).map(
                ([name, value]) => ({ name, value })
              ),
            },
          ]
        : [],
    };

    await writeFile(stateFile, JSON.stringify(playwrightState, null, 2));
    return stateFile;
  }

  /**
   * Import storage state from a Playwright state file.
   */
  async importStorageState(name: string, stateFile: string): Promise<void> {
    const profile = this.profiles.get(name);
    if (!profile) {
      throw new Error(`Profile not found: ${name}`);
    }

    const data = await readFile(stateFile, 'utf-8');
    const state = JSON.parse(data);

    profile.storageState = {
      cookies: (state.cookies || []).map((c: any) => ({
        name: c.name,
        value: c.value,
        domain: c.domain,
        path: c.path || '/',
      })),
      localStorage: {},
    };

    // Import localStorage from first origin
    if (state.origins && state.origins.length > 0) {
      const origin = state.origins[0];
      if (origin.localStorage) {
        for (const item of origin.localStorage) {
          profile.storageState.localStorage![item.name] = item.value;
        }
      }
    }

    await this.saveProfile(profile);
  }

  /**
   * Save a profile to disk.
   */
  private async saveProfile(profile: StoredProfile): Promise<void> {
    const profilePath = join(profile.path, 'profile.json');
    await writeFile(profilePath, JSON.stringify(profile, null, 2));
  }

  /**
   * Get profile directory.
   */
  getProfileDir(name: string): string | undefined {
    const profile = this.profiles.get(name);
    return profile?.path;
  }
}

/**
 * Create a profile manager instance.
 */
export async function createProfileManager(
  baseDir: string
): Promise<ProfileManager> {
  const manager = new ProfileManager({ baseDir });
  await manager.initialize();
  return manager;
}

// =============================================================================
// Singleton instance for global access
// =============================================================================

let globalProfileManager: ProfileManager | null = null;

/**
 * Get the global profile manager instance.
 */
export async function getProfileManager(
  baseDir: string = 'qa/browser-profiles'
): Promise<ProfileManager> {
  if (!globalProfileManager) {
    globalProfileManager = await createProfileManager(baseDir);
  }
  return globalProfileManager;
}
