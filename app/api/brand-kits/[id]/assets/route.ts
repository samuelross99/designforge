import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type { BrandKit, BrandKitAsset } from '../../../../../lib/types/brand-kit';

const BRAND_KITS_DIR = path.join(process.cwd(), 'qa', 'brand-kits');

function getBrandKitDir(id: string): string {
  return path.join(BRAND_KITS_DIR, id);
}

function getBrandKitFilePath(id: string): string {
  return path.join(getBrandKitDir(id), 'brand-kit.json');
}

function getAssetsDir(id: string): string {
  return path.join(getBrandKitDir(id), 'assets');
}

function loadBrandKit(id: string): BrandKit | null {
  const filePath = getBrandKitFilePath(id);
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[BrandKit] Failed to load brand kit ${id}:`, error);
  }
  return null;
}

function saveBrandKit(brandKit: BrandKit): void {
  const filePath = getBrandKitFilePath(brandKit.id);
  fs.writeFileSync(filePath, JSON.stringify(brandKit, null, 2));
}

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
}

// Allowed MIME types for brand assets
const ALLOWED_MIME_TYPES: Record<string, string[]> = {
  image: [
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/gif',
    'image/svg+xml',
    'image/webp',
  ],
  document: [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation', // pptx
    'application/vnd.ms-powerpoint', // ppt
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // docx
  ],
  vector: [
    'image/svg+xml',
    'application/postscript', // eps
    'application/eps',
    'image/x-eps',
  ],
  font: [
    'font/ttf',
    'font/otf',
    'font/woff',
    'font/woff2',
    'application/x-font-ttf',
    'application/x-font-otf',
  ],
};

const ALL_ALLOWED_MIMES = [
  ...ALLOWED_MIME_TYPES.image,
  ...ALLOWED_MIME_TYPES.document,
  ...ALLOWED_MIME_TYPES.vector,
  ...ALLOWED_MIME_TYPES.font,
];

/**
 * GET /api/brand-kits/[id]/assets
 * List all assets for a brand kit
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const brandKit = loadBrandKit(id);

    if (!brandKit) {
      return NextResponse.json(
        { success: false, error: 'Brand kit not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: brandKit.assets,
    });
  } catch (error) {
    console.error('[BrandKit Assets API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to list assets' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/brand-kits/[id]/assets
 * Upload a brand asset (logo, image, document, font)
 * Expects multipart/form-data with: file, name, type, usage
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const brandKit = loadBrandKit(id);

    if (!brandKit) {
      return NextResponse.json(
        { success: false, error: 'Brand kit not found' },
        { status: 404 }
      );
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const assetName = (formData.get('name') as string) || 'Unnamed Asset';
    const assetType = (formData.get('type') as BrandKitAsset['type']) || 'image';
    const usage = (formData.get('usage') as string) || '';
    const variants = formData.get('variants') as string;

    if (!file) {
      return NextResponse.json(
        { success: false, error: 'No file provided' },
        { status: 400 }
      );
    }

    // Validate file type
    if (!ALL_ALLOWED_MIMES.includes(file.type)) {
      return NextResponse.json(
        {
          success: false,
          error: `File type ${file.type} not allowed`,
          allowedTypes: ALL_ALLOWED_MIMES,
        },
        { status: 400 }
      );
    }

    // Ensure assets directory exists
    const assetsDir = getAssetsDir(id);
    if (!fs.existsSync(assetsDir)) {
      fs.mkdirSync(assetsDir, { recursive: true });
    }

    // Generate unique filename
    const ext = path.extname(file.name) || `.${file.type.split('/')[1]}`;
    const assetId = generateId();
    const filename = `${assetId}${ext}`;
    const filePath = path.join(assetsDir, filename);

    // Save file
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    fs.writeFileSync(filePath, buffer);

    // Create asset record
    const asset: BrandKitAsset = {
      id: assetId,
      name: assetName,
      type: assetType,
      filePath: `assets/${filename}`,
      originalFilename: file.name,
      mimeType: file.type,
      fileSize: buffer.length,
      usage: usage || undefined,
      variants: variants ? variants.split(',').map(v => v.trim()) : undefined,
      uploadedAt: new Date().toISOString(),
    };

    // Add to brand kit
    brandKit.assets.push(asset);
    brandKit.updatedAt = new Date().toISOString();

    saveBrandKit(brandKit);

    return NextResponse.json({
      success: true,
      data: asset,
    });
  } catch (error) {
    console.error('[BrandKit Assets API] Error uploading:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to upload asset' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/brand-kits/[id]/assets?assetId=xxx
 * Delete a brand asset
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const url = new URL(request.url);
    const assetId = url.searchParams.get('assetId');

    if (!assetId) {
      return NextResponse.json(
        { success: false, error: 'Asset ID is required' },
        { status: 400 }
      );
    }

    const brandKit = loadBrandKit(id);
    if (!brandKit) {
      return NextResponse.json(
        { success: false, error: 'Brand kit not found' },
        { status: 404 }
      );
    }

    const assetIndex = brandKit.assets.findIndex(a => a.id === assetId);
    if (assetIndex === -1) {
      return NextResponse.json(
        { success: false, error: 'Asset not found' },
        { status: 404 }
      );
    }

    // Delete the file
    const asset = brandKit.assets[assetIndex];
    const fullFilePath = path.join(getBrandKitDir(id), asset.filePath);
    if (fs.existsSync(fullFilePath)) {
      fs.unlinkSync(fullFilePath);
    }

    // Remove from array
    brandKit.assets.splice(assetIndex, 1);
    brandKit.updatedAt = new Date().toISOString();

    saveBrandKit(brandKit);

    return NextResponse.json({
      success: true,
      message: 'Asset deleted',
    });
  } catch (error) {
    console.error('[BrandKit Assets API] Error deleting:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete asset' },
      { status: 500 }
    );
  }
}
