import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type { KBDocument, KBDocumentType, CompanyKnowledgeBase } from '../../../../../../lib/server/types';
import { createEmptyCompanyKnowledgeBase } from '../../../../../../lib/server/types';

const PROJECTS_DIR = path.join(process.cwd(), 'qa', 'projects');

/**
 * Get the project directory path
 */
function getProjectPath(projectName: string): string {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return path.join(PROJECTS_DIR, slug);
}

/**
 * Get the company KB JSON file path
 */
function getCompanyKBFilePath(projectName: string): string {
  return path.join(getProjectPath(projectName), 'company-kb.json');
}

/**
 * Get the kb-documents directory
 */
function getKBDocumentsDir(projectName: string): string {
  return path.join(getProjectPath(projectName), 'kb-documents');
}

/**
 * Load a project's company knowledge base from disk
 */
function loadCompanyKnowledgeBase(projectName: string): CompanyKnowledgeBase | null {
  const filePath = getCompanyKBFilePath(projectName);
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[CompanyKB] Failed to load KB for ${projectName}:`, error);
  }
  return null;
}

/**
 * Save a project's company knowledge base to disk
 */
function saveCompanyKnowledgeBase(kb: CompanyKnowledgeBase): void {
  const projectDir = getProjectPath(kb.projectName);
  const filePath = getCompanyKBFilePath(kb.projectName);

  if (!fs.existsSync(projectDir)) {
    fs.mkdirSync(projectDir, { recursive: true });
  }

  // Ensure kb-documents dir exists
  const docsDir = getKBDocumentsDir(kb.projectName);
  if (!fs.existsSync(docsDir)) {
    fs.mkdirSync(docsDir, { recursive: true });
  }

  fs.writeFileSync(filePath, JSON.stringify(kb, null, 2));
}

/**
 * Generate a unique ID
 */
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * GET /api/projects/[name]/company-kb/documents
 * Get all documents in the company knowledge base
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const kb = loadCompanyKnowledgeBase(decodedName);

    return NextResponse.json({
      success: true,
      data: kb?.documents || [],
    });
  } catch (error) {
    console.error('[CompanyKB Documents API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load documents' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/projects/[name]/company-kb/documents
 * Upload a new document to the company knowledge base
 * Expects multipart/form-data with: file, name, type
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const docName = formData.get('name') as string || 'Unnamed Document';
    const docType = (formData.get('type') as KBDocumentType) || 'other';

    if (!file) {
      return NextResponse.json(
        { success: false, error: 'No file provided' },
        { status: 400 }
      );
    }

    // Validate file type
    const allowedMimeTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
      'application/vnd.openxmlformats-officedocument.presentationml.presentation', // .pptx
      'application/msword', // .doc
      'application/vnd.ms-powerpoint', // .ppt
      'text/plain',
      'text/markdown',
      'application/rtf',
    ];

    if (!allowedMimeTypes.includes(file.type)) {
      return NextResponse.json(
        { success: false, error: `File type ${file.type} not allowed. Allowed: PDF, DOCX, PPTX, DOC, PPT, TXT, MD, RTF` },
        { status: 400 }
      );
    }

    // Load or create KB
    let kb = loadCompanyKnowledgeBase(decodedName);
    if (!kb) {
      kb = createEmptyCompanyKnowledgeBase(decodedName);
    }

    // Ensure documents directory exists
    const docsDir = getKBDocumentsDir(decodedName);
    if (!fs.existsSync(docsDir)) {
      fs.mkdirSync(docsDir, { recursive: true });
    }

    // Generate unique filename
    const ext = path.extname(file.name) || `.${file.type.split('/')[1]}`;
    const docId = generateId();
    const filename = `${docId}${ext}`;
    const filePath = path.join(docsDir, filename);

    // Save file
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    fs.writeFileSync(filePath, buffer);

    // Create document record
    const doc: KBDocument = {
      id: docId,
      name: docName,
      type: docType,
      filePath: `kb-documents/${filename}`,
      originalFilename: file.name,
      mimeType: file.type,
      fileSize: buffer.length,
      uploadedAt: new Date().toISOString(),
      processingStatus: 'pending',
    };

    // Add to documents array
    kb.documents.push(doc);
    kb.updatedAt = new Date().toISOString();

    saveCompanyKnowledgeBase(kb);

    return NextResponse.json({
      success: true,
      data: doc,
    });
  } catch (error) {
    console.error('[CompanyKB Documents API] Error uploading document:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to upload document' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/projects/[name]/company-kb/documents?id=xxx
 * Delete a document from the company knowledge base
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const url = new URL(request.url);
    const docId = url.searchParams.get('id');

    if (!docId) {
      return NextResponse.json(
        { success: false, error: 'Document ID required' },
        { status: 400 }
      );
    }

    const kb = loadCompanyKnowledgeBase(decodedName);
    if (!kb) {
      return NextResponse.json(
        { success: false, error: 'No company knowledge base found' },
        { status: 404 }
      );
    }

    const docIndex = kb.documents.findIndex(d => d.id === docId);
    if (docIndex === -1) {
      return NextResponse.json(
        { success: false, error: 'Document not found' },
        { status: 404 }
      );
    }

    // Delete file
    const doc = kb.documents[docIndex];
    const filePath = path.join(getProjectPath(decodedName), doc.filePath);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    // Remove from array
    kb.documents.splice(docIndex, 1);
    kb.updatedAt = new Date().toISOString();

    saveCompanyKnowledgeBase(kb);

    return NextResponse.json({
      success: true,
      message: 'Document deleted',
    });
  } catch (error) {
    console.error('[CompanyKB Documents API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete document' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/projects/[name]/company-kb/documents?id=xxx
 * Update a document's metadata (name, type)
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const url = new URL(request.url);
    const docId = url.searchParams.get('id');
    const body = await request.json();

    if (!docId) {
      return NextResponse.json(
        { success: false, error: 'Document ID required' },
        { status: 400 }
      );
    }

    const kb = loadCompanyKnowledgeBase(decodedName);
    if (!kb) {
      return NextResponse.json(
        { success: false, error: 'No company knowledge base found' },
        { status: 404 }
      );
    }

    const docIndex = kb.documents.findIndex(d => d.id === docId);
    if (docIndex === -1) {
      return NextResponse.json(
        { success: false, error: 'Document not found' },
        { status: 404 }
      );
    }

    // Update document metadata
    kb.documents[docIndex] = {
      ...kb.documents[docIndex],
      name: body.name || kb.documents[docIndex].name,
      type: body.type || kb.documents[docIndex].type,
    };
    kb.updatedAt = new Date().toISOString();

    saveCompanyKnowledgeBase(kb);

    return NextResponse.json({
      success: true,
      data: kb.documents[docIndex],
    });
  } catch (error) {
    console.error('[CompanyKB Documents API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update document' },
      { status: 500 }
    );
  }
}
