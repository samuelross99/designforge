/**
 * DesignForge Review CLI Entry Point
 */

import * as dotenv from 'dotenv';
import * as path from 'path';

// Load environment variables from .env.local
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

import { main } from '../lib/commands/design-review';

main().catch(console.error);
